#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
BIB · Cinema Local Server (Zero-OBS All-in-One Screening System)
Python 3.8+ standard library only — no pip packages required.

Endpoints:
  GET  /screen            -> Adaptive Fullscreen Projector Viewer (all scenes + film + subs + +24dB audio)
  GET  /                  -> Mobile Phone Remote (?k=<PIN>)
  GET  /api/events        -> Server-Sent Events (real-time push to /screen and phones)
  GET  /api/state         -> Full live state JSON
  POST /api/action        -> waiting | start_or_resume | start | pause | finish | seek | offset | toggle_play | rewind | fullscreen
  POST /api/settings      -> Live update of subtitles, +24dB sound boost, music, screening info
  POST /api/popup         -> Trigger / hide overlay pop-up over the film
  POST /screen/heartbeat  -> Cursor/playing/audio/fullscreen telemetry from /screen
  POST /ev/<name>         -> Scene transition callback (countdown-done, back-done)
  GET  /gift/now          -> Event gift (site "Gifts" page): current 2-digit code, seconds left, QR, items (never the key).
                             Projector PC (127.0.0.1) or a remote with the PIN only.
  GET  /media/film        -> HTTP 206 Partial Content byte-range streamer for active local video
  GET  /subs/cues         -> Parsed subtitle cues [[start_ms, end_ms, html], ...]
"""
import argparse
import base64
import bisect
import glob
import hashlib
import hmac
import html as H
import json
import mimetypes
import os
import queue
import random
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS_DIR = os.path.join(HERE, 'assets')
SCREENS_DIR = os.path.join(HERE, 'screens')
MEDIA_DIR = os.path.join(HERE, 'media')
CFG_FILE = os.path.join(HERE, 'cinema_config.json')
WIN = sys.platform.startswith('win')

VIDEO_EXTS = ('.mp4', '.webm', '.mov', '.mkv', '.m4v')
SUB_EXTS = ('.srt', '.vtt')

DEFAULT_CFG = {
    'access_code': '',
    'pin_required': True,
    'video_file': '',
    'sub_file': '',
    # Screening info shown on Waiting / Countdown / Outro
    'film_title_1': 'LES BRONZÉS',
    'film_title_2': 'FONT DU SKI.',
    'film_when': 'WEDNESDAY · 5:00 PM (17H)',
    'film_where': 'AMPHI MARCONI · FREE ENTRY',
    'screening_no': 'WES WARM-UP · MOVIE NIGHT',
    'film_pre': 'FRENCH COMEDY CLASSIC · ENGLISH SUBTITLES',
    'film_collab': 'BDE × BDS',
    # Show automation
    'countdown_seconds': 10,
    'resume_anim': True,
    'resume_rewind_s': 2,
    'alien3d': True,
    'outro_keep_film_audio': False,
    'auto_end_on': True,
    'pip_start_sec': 5042,   # 1:24:02 -> minimize film to top-right PiP over Ending #1
    'full_end_sec': 5103,    # 1:25:03 -> fade out film + audio, switch to Full Ending #2 + music
    'video_fit': 'contain',
    'hold_confirm': True,
    # English Subtitles over French Film
    'sub_on': True,
    'sub_size': 40,
    'sub_pos': 7.0,
    'sub_bg': 0.25,
    'sub_offset': 0,
    'sub_color': '#ffffff',
    'sub_outline': True,
    # Audio & dB Augmentation
    'vol_film': 100,
    'boost_db': 0.0,
    'voice_boost': False,
    'limiter_on': True,
    'mute_film': False,
    'vol_music': 100,
    'mute_music': False,
    'vol_fx': 100,
    'mute_fx': False,
    'music_files': {'abyss': 'bib_abyss_waiting.mp3', 'horizon': 'bib_deep_outro.mp3', 'song': 'bib_song.mp3', 'theme': 'bib_theme.mp3'},
    'music_track': {'waiting': 'abyss', 'pause': 'theme', 'outro': 'horizon'},
    'music_on': {'waiting': True, 'pause': True, 'outro': True},
    # Pop-ups
    'popup_size': 0.85,
    'popup_dur': 10,
    'next_title': 'SHARED LUNCH',
    'next_sub': 'Coming soon · EURECOM',
    # v2: optional lines for agent K-9's speech bubble on the Waiting screen (empty = built-in French lines).
    # Only kept here so the server does not drop the key when it rewrites cinema_config.json.
    'k9_lines': [],
    # Event gifts (site › Gifts › Cinema key): the key holds the gift id + its secret; this server computes the same rotating
    # code as the site, offline. gift_loop = QR card in the waiting-screen loop; gift_offset_s = correction if this PC's clock is off.
    'gift_key': '',
    'gift_loop': True,
    'gift_offset_s': 0,
}

LOCK = threading.RLock()


def no_quick_edit():
    if not WIN:
        return
    try:
        import ctypes
        k = ctypes.windll.kernel32
        h = k.GetStdHandle(-10)
        m = ctypes.c_uint32()
        if k.GetConsoleMode(h, ctypes.byref(m)):
            k.SetConsoleMode(h, (m.value & ~0x0040) | 0x0080)
    except Exception:
        pass


def load_cfg():
    c = json.loads(json.dumps(DEFAULT_CFG))
    try:
        with open(CFG_FILE, 'r', encoding='utf-8') as f:
            u = json.load(f)
        for k, v in u.items():
            if k in ('music_files', 'music_track', 'music_on') and isinstance(v, dict):
                c[k].update(v)
            elif k in c:
                c[k] = v
    except Exception:
        pass
    if not re.fullmatch(r'\d{6}', str(c.get('access_code') or '')):
        c['access_code'] = ''.join(random.choice('0123456789') for _ in range(6))
    return c


CFG = load_cfg()
TOKEN = str(CFG['access_code'])


def save_cfg():
    try:
        with open(CFG_FILE, 'w', encoding='utf-8') as f:
            json.dump(CFG, f, indent=2, ensure_ascii=False)
    except Exception as e:
        log('Warning: could not save config: %s' % e)


save_cfg()

# ---------------------------------------------------------------- Event gifts (offline rotating code)
GIFT_STEP = 20  # seconds; same as the site (Drops.gs / js/gifts.js)


def gift_parse(key):
    """'BIBGIFT1:<base64url json>' -> dict(id, k, t, u, items) or None"""
    key = str(key or '').strip()
    if not key.startswith('BIBGIFT1:'):
        return None
    try:
        raw = key[9:]
        raw += '=' * (-len(raw) % 4)
        d = json.loads(base64.urlsafe_b64decode(raw.encode('ascii')).decode('utf-8'))
        if not (isinstance(d, dict) and re.fullmatch(r'[a-z0-9][a-z0-9-]{3,39}', str(d.get('id') or '')) and re.fullmatch(r'[a-f0-9]{32,128}', str(d.get('k') or ''))):
            return None
        u = str(d.get('u') or '')
        if not re.fullmatch(r'(https://[\w.-]+|http://(127\.0\.0\.1|localhost)(:\d+)?)(/[\w./-]*)?\?gift=[a-z0-9-]{4,40}', u):   # https only (http: local tests)
            return None
        items = [x for x in (d.get('items') or []) if isinstance(x, dict) and re.fullmatch(r'[\w-]{1,40}', str(x.get('id') or ''))][:8]
        return {'id': d['id'], 'k': d['k'], 't': str(d.get('t') or '')[:80], 'u': u, 'items': items}
    except Exception:
        return None


def gift_code(secret, gid, step):
    """HMAC-SHA256(secret, 'BIB-GIFT:<id>:<step>'), first 4 bytes big-endian, mod 100 -> '07' (identical to the site)"""
    d = hmac.new(str(secret).encode('utf-8'), ('BIB-GIFT:%s:%d' % (gid, step)).encode('utf-8'), hashlib.sha256).digest()
    return '%02d' % (int.from_bytes(d[:4], 'big') % 100)


GIFT = gift_parse(CFG.get('gift_key'))
_GIFT_QR = {}


def gift_now():
    if not GIFT:
        return {'on': False}
    now = time.time() + int(CFG.get('gift_offset_s') or 0)
    step = int(now // GIFT_STEP)
    if GIFT['u'] not in _GIFT_QR:
        _GIFT_QR.clear()
        _GIFT_QR[GIFT['u']] = qr_svg(GIFT['u'])
    return {
        'on': True, 'id': GIFT['id'], 'title': GIFT['t'], 'url': GIFT['u'], 'items': GIFT['items'],
        'code': gift_code(GIFT['k'], GIFT['id'], step), 'step': step,
        'left_ms': int((GIFT_STEP - (now % GIFT_STEP)) * 1000), 'step_ms': GIFT_STEP * 1000,
        'loop': bool(CFG.get('gift_loop', True)), 'qr': _GIFT_QR[GIFT['u']],
    }

LOG = []


def log(msg):
    line = time.strftime('%H:%M:%S ') + msg
    try:
        print('  ' + line, flush=True)
    except Exception:
        pass
    with LOCK:
        LOG.append(line)
        del LOG[:-40]


# ---------------------------------------------------------------- Media & Subtitle Discovery + Parsing
SUB = {'cues': [], 'file': None, 'mtime': None, 'err': '', 'ver': 0, 'demo_until': 0.0}


def list_media_files(exts):
    roots = [HERE]
    if os.path.isdir(MEDIA_DIR):
        roots.append(MEDIA_DIR)
    found = []
    for base in roots:
        try:
            for name in sorted(os.listdir(base)):
                if name.lower().endswith(exts):
                    p = os.path.join(base, name)
                    if os.path.isfile(p):
                        rel = os.path.relpath(p, HERE).replace('\\', '/')
                        found.append({'name': name, 'rel': rel, 'path': p, 'size': os.path.getsize(p)})
        except Exception:
            pass
    return found


def active_video_info():
    files = list_media_files(VIDEO_EXTS)
    if not files:
        return None, []
    want = (CFG.get('video_file') or '').strip()
    if want:
        for f in files:
            if f['rel'] == want or f['name'] == want:
                return f, files
    for pref in ('film.mp4', 'film.webm', 'film.mkv', 'film.mov', 'film.m4v'):
        for f in files:
            if f['name'].lower() == pref:
                return f, files
    # Otherwise pick the largest video file (ignores tiny sample clips if a full film exists)
    best = max(files, key=lambda x: x['size'])
    return best, files


def active_sub_info():
    files = list_media_files(SUB_EXTS)
    if not files:
        return None, []
    want = (CFG.get('sub_file') or '').strip()
    if want:
        for f in files:
            if f['rel'] == want or f['name'] == want:
                return f, files
    for pref in ('subtitles.srt', 'subtitles.vtt', 'sub_eng.srt', 'sub_en.srt'):
        for f in files:
            if f['name'].lower() == pref:
                return f, files
    real = [f for f in files if 'example' not in f['name'].lower()]
    return (real[0] if real else files[0]), files


BUILTIN_TRACKS = [
    {'id': 'abyss', 'label': 'Abyss 🌊', 'file': 'bib_abyss_waiting.mp3'},
    {'id': 'horizon', 'label': 'Horizon ✨', 'file': 'bib_deep_outro.mp3'},
    {'id': 'song', 'label': 'BIB Song', 'file': 'bib_song.mp3'},
    {'id': 'theme', 'label': 'BIB Theme', 'file': 'bib_theme.mp3'},
]


def available_music_tracks():
    out = []
    seen_files = set()
    for tr in BUILTIN_TRACKS:
        if os.path.isfile(os.path.join(ASSETS_DIR, tr['file'])):
            out.append(dict(tr))
            seen_files.add(tr['file'].lower())
    if os.path.isdir(ASSETS_DIR):
        for fn in sorted(os.listdir(ASSETS_DIR)):
            low = fn.lower()
            if low.endswith(('.mp3', '.wav', '.m4a', '.ogg')) and low not in seen_files:
                label = os.path.splitext(fn)[0].replace('_', ' ').replace('-', ' ')[:22]
                out.append({'id': fn, 'label': label, 'file': fn})
                seen_files.add(low)
    return out


def _sub_time_ms(t):
    t = t.strip().split(' ')[0].replace(',', '.')
    parts = t.split(':')
    if len(parts) == 2:
        h, m, s_ms = 0, int(parts[0]), parts[1]
    elif len(parts) == 3:
        h, m, s_ms = int(parts[0]), int(parts[1]), parts[2]
    else:
        raise ValueError('bad time: ' + t)
    sec, ms = (s_ms.split('.') + ['0'])[:2]
    return ((h * 60 + m) * 60 + int(sec)) * 1000 + int((ms + '000')[:3])


def parse_srt_or_vtt(raw_bytes):
    txt = None
    for enc in ('utf-8-sig', 'utf-16', 'cp1252', 'latin-1'):
        try:
            txt = raw_bytes.decode(enc)
            break
        except Exception:
            continue
    if txt is None:
        txt = raw_bytes.decode('utf-8', errors='replace')
    txt = txt.replace('\r\n', '\n').replace('\r', '\n')
    cues = []
    for block in re.split(r'\n\s*\n', txt):
        lines = [l for l in block.strip('\n').split('\n') if l.strip()]
        k = next((i for i, l in enumerate(lines) if '-->' in l), None)
        if k is None:
            continue
        try:
            left, right = lines[k].split('-->', 1)
            t0 = _sub_time_ms(left)
            t1 = _sub_time_ms(right)
            if t1 <= t0:
                t1 = t0 + 1800
        except Exception:
            continue
        text = '\n'.join(lines[k + 1:]).strip()
        text = re.sub(r'\{\\[^}]*\}', '', text)  # strip ASS positioning tags
        text = H.escape(H.unescape(re.sub(r'<(?!/?[ibu](?:\s|>))[^>]*>', '', text)))
        text = re.sub(r'&lt;(/?[ibu])&gt;', r'<\1>', text).replace('\n', '<br>')
        if text:
            cues.append([t0, t1, text])
    cues.sort(key=lambda c: c[0])
    return cues


def subs_load(force=False):
    info, _ = active_sub_info()
    if not info:
        msg = 'Drop subtitles.srt inside BIB-Cinema/ (or pick a file in Settings)'
        with LOCK:
            if SUB['file'] or SUB['err'] != msg:
                SUB.update(cues=[], file=None, mtime=None, err=msg)
                SUB['ver'] += 1
        return
    p = info['path']
    try:
        mt = os.path.getmtime(p)
    except Exception:
        return
    with LOCK:
        if not force and p == SUB['file'] and mt == SUB['mtime']:
            return
    try:
        with open(p, 'rb') as fh:
            cues = parse_srt_or_vtt(fh.read())
        with LOCK:
            SUB.update(cues=cues, file=p, mtime=mt, err='' if cues else 'File read but 0 subtitle lines found')
            SUB['ver'] += 1
        log('Subtitles loaded: %s (%d lines)' % (info['rel'], len(cues)))
    except Exception as e:
        with LOCK:
            SUB.update(err='Subtitle read error: %s' % e)


def subs_now(ms):
    if ms is None:
        return ''
    with LOCK:
        c = SUB['cues']
        if not c:
            return ''
        starts = [x[0] for x in c]
        i = bisect.bisect_right(starts, ms) - 1
        return c[i][2] if i >= 0 and c[i][0] <= ms < c[i][1] else ''


# ---------------------------------------------------------------- Live Screening State & SSE Push
STATE = {
    'mode': 'waiting',       # waiting | countdown | film | pause | back | outro
    'seq': 1,                # increments on mode or command changes
    'mode_at': time.time(),
    'started_once': False,
    'cmd': None,             # {'seq': n, 'act': 'play'|'pause'|'seek'|'restart'|'fullscreen', 'ms': int}
    'cmd_seq': 0,
    'popup': None,
    'popup_id': 0,
    'popup_at': 0.0,
}

SCREEN = {
    'seen_at': 0.0,
    'cursor_ms': 0,
    'duration_ms': 0,
    'playing': False,
    'ended': False,
    'fullscreen': False,
    'audio_armed': False,
    'boost_gain': 1.0,
}

SSE_CLIENTS = set()
SSE_LOCK = threading.Lock()
_AUTO_TIMER = None


def cancel_auto_timer():
    global _AUTO_TIMER
    if _AUTO_TIMER is not None:
        try:
            _AUTO_TIMER.cancel()
        except Exception:
            pass
        _AUTO_TIMER = None


def issue_cmd(act, ms=0):
    STATE['cmd_seq'] += 1
    STATE['cmd'] = {'seq': STATE['cmd_seq'], 'act': act, 'ms': int(ms)}


def public_state(include_files=False):
    vid, vid_list = active_video_info()
    sub_info, sub_list = active_sub_info()
    with LOCK:
        cursor = SCREEN['cursor_ms']
        sub_ms = cursor + int(CFG.get('sub_offset') or 0)
        d = {
            'mode': STATE['mode'],
            'seq': STATE['seq'],
            'started_once': STATE['started_once'],
            'cmd': STATE['cmd'],
            'popup': STATE['popup'],
            'popup_id': STATE['popup_id'],
            'popup_age': round(time.time() - STATE['popup_at'], 2) if STATE['popup'] else 999,
            'screen': {
                'online': (time.time() - SCREEN['seen_at']) < 3.5,
                'cursor_ms': cursor,
                'duration_ms': SCREEN['duration_ms'],
                'playing': SCREEN['playing'],
                'ended': SCREEN['ended'],
                'fullscreen': SCREEN['fullscreen'],
                'audio_armed': SCREEN['audio_armed'],
                'boost_gain': SCREEN['boost_gain'],
            },
            'video': {'rel': vid['rel'], 'name': vid['name'], 'size': vid['size']} if vid else None,
            'subs': {
                'rel': sub_info['rel'] if sub_info else None,
                'name': sub_info['name'] if sub_info else None,
                'count': len(SUB['cues']),
                'ver': SUB['ver'],
                'err': SUB['err'],
                'now': subs_now(sub_ms),
                'demo': SUB['demo_until'] > time.time(),
            },
            'cfg': {k: v for k, v in CFG.items() if k not in ('access_code', 'gift_key')},
            'gift': ({'on': True, 'id': GIFT['id'], 'title': GIFT['t'], 'n': len(GIFT['items'])} if GIFT else {'on': False}),
            'music_options': available_music_tracks(),
            'log': LOG[-10:],
        }
        if include_files:
            d['files'] = {
                'videos': [{'name': f['name'], 'rel': f['rel'], 'size': f['size']} for f in vid_list],
                'subs': [{'name': f['name'], 'rel': f['rel'], 'size': f['size']} for f in sub_list],
            }
            d['urls'] = phone_urls()
        return d


def broadcast():
    payload = 'data: ' + json.dumps(public_state(), ensure_ascii=False) + '\n\n'
    raw = payload.encode('utf-8')
    with SSE_LOCK:
        dead = []
        for q in list(SSE_CLIENTS):
            try:
                q.put_nowait(raw)
            except Exception:
                dead.append(q)
        for q in dead:
            SSE_CLIENTS.discard(q)


def enter_film(rewind_ms=0):
    with LOCK:
        cancel_auto_timer()
        STATE['mode'] = 'film'
        STATE['mode_at'] = time.time()
        STATE['started_once'] = True
        STATE['seq'] += 1
        if rewind_ms > 0:
            target = max(0, int(SCREEN['cursor_ms']) - int(rewind_ms))
            SCREEN['cursor_ms'] = target
            issue_cmd('seek_play', target)
        else:
            issue_cmd('play')
    log('Film playing from %s' % fmt_ms(SCREEN['cursor_ms']))
    broadcast()


def schedule_fallback(mode_expected, delay_s, fn):
    global _AUTO_TIMER
    cancel_auto_timer()

    def _run():
        with LOCK:
            if STATE['mode'] != mode_expected:
                return
        fn()

    _AUTO_TIMER = threading.Timer(delay_s, _run)
    _AUTO_TIMER.daemon = True
    _AUTO_TIMER.start()


def handle_action(body):
    a = str(body.get('a') or '')
    with LOCK:
        if a == 'waiting':
            cancel_auto_timer()
            STATE['mode'] = 'waiting'
            STATE['mode_at'] = time.time()
            STATE['seq'] += 1
            issue_cmd('pause')
            log('Screen -> WAITING')

        elif a in ('start', 'resume', 'start_or_resume'):
            cancel_auto_timer()
            if a == 'resume' and STATE['mode'] == 'outro_pip':
                enter_film(0)
                return {'ok': True}
            instant = bool(body.get('instant'))
            fresh = (not STATE['started_once']) and SCREEN['cursor_ms'] < 1500
            if a == 'start' or (a == 'start_or_resume' and fresh):
                cd = int(CFG.get('countdown_seconds') or 0)
                if cd > 0 and not instant:
                    STATE['mode'] = 'countdown'
                    STATE['mode_at'] = time.time()
                    STATE['seq'] += 1
                    issue_cmd('pause')
                    schedule_fallback('countdown', cd + 8.0, lambda: enter_film(0))
                    log('Screen -> COUNTDOWN (%d s)' % cd)
                else:
                    enter_film(0)
                    return {'ok': True}
            else:
                if bool(CFG.get('resume_anim')) and not instant and STATE['mode'] not in ('film', 'outro_pip'):
                    STATE['mode'] = 'back'
                    STATE['mode_at'] = time.time()
                    STATE['seq'] += 1
                    rw = max(0, int(CFG.get('resume_rewind_s') or 0) * 1000)
                    schedule_fallback('back', 12.0, lambda: enter_film(rw))
                    log('Screen -> WE ARE BACK')
                else:
                    enter_film(0)
                    return {'ok': True}

        elif a == 'pause':
            cancel_auto_timer()
            STATE['mode'] = 'pause'
            STATE['mode_at'] = time.time()
            STATE['seq'] += 1
            issue_cmd('pause')
            log('Screen -> PAUSED at %s' % fmt_ms(SCREEN['cursor_ms']))

        elif a == 'outro_pip':
            cancel_auto_timer()
            STATE['mode'] = 'outro_pip'
            STATE['mode_at'] = time.time()
            STATE['started_once'] = True
            STATE['seq'] += 1
            if not SCREEN['playing']:
                issue_cmd('play')
            log('Screen -> PIP ENDING #1 (Film top-right)')

        elif a == 'finish':
            cancel_auto_timer()
            STATE['mode'] = 'outro'
            STATE['mode_at'] = time.time()
            STATE['seq'] += 1
            if not CFG.get('outro_keep_film_audio'):
                issue_cmd('fade_stop')
            log('Screen -> OUTRO #2 (Full Ending)')

        elif a == 'seek':
            ms = max(0, int(body.get('ms') or 0))
            SCREEN['cursor_ms'] = ms
            issue_cmd('seek', ms)
            log('Film seek -> %s' % fmt_ms(ms))

        elif a == 'offset':
            delta = int(body.get('ms') or 0)
            ms = max(0, int(SCREEN['cursor_ms']) + delta)
            SCREEN['cursor_ms'] = ms
            issue_cmd('seek', ms)
            log('Film jump %+d s -> %s' % (delta // 1000, fmt_ms(ms)))

        elif a == 'toggle_play':
            issue_cmd('toggle')

        elif a == 'rewind':
            cancel_auto_timer()
            STATE['started_once'] = False
            SCREEN['cursor_ms'] = 0
            issue_cmd('restart_pause', 0)
            log('Film reset to 0:00')

        elif a == 'restart_countdown':
            cancel_auto_timer()
            STATE['started_once'] = False
            SCREEN['cursor_ms'] = 0
            cd = int(CFG.get('countdown_seconds') or 0)
            if cd > 0:
                STATE['mode'] = 'countdown'
                STATE['mode_at'] = time.time()
                STATE['seq'] += 1
                issue_cmd('restart_pause', 0)
                schedule_fallback('countdown', cd + 8.0, lambda: enter_film(0))
                log('Screen -> RESTART FROM COUNTDOWN (%d s)' % cd)
            else:
                STATE['mode'] = 'film'
                STATE['mode_at'] = time.time()
                STATE['started_once'] = True
                STATE['seq'] += 1
                issue_cmd('seek_play', 0)
                log('Screen -> RESTART FILM FROM 0:00')

        elif a == 'fullscreen':
            issue_cmd('fullscreen')

        elif a == 'gift':
            # Event gift: QR + rotating code + the items, full screen (back with the 'waiting' action). The film is paused.
            if not GIFT:
                return {'ok': False, 'msg': 'No gift key: paste the cinema key first (Settings > Gift).'}
            cancel_auto_timer()
            STATE['mode'] = 'gift'
            STATE['mode_at'] = time.time()
            STATE['seq'] += 1
            issue_cmd('pause')
            log('Screen -> GIFT QR (%s)' % GIFT['id'])

        else:
            return {'ok': False, 'msg': 'Unknown action: ' + a}

    broadcast()
    return {'ok': True}


def handle_settings(body):
    global GIFT
    reload_sub = False
    vid_changed = False
    with LOCK:
        for k, v in body.items():
            if k == 'sub_on':
                CFG['sub_on'] = bool(v)
            elif k == 'sub_size':
                CFG['sub_size'] = max(20, min(140, int(v)))
            elif k == 'sub_pos':
                CFG['sub_pos'] = max(1.0, min(55.0, float(v)))
            elif k == 'sub_bg':
                CFG['sub_bg'] = max(0.0, min(1.0, float(v)))
            elif k == 'sub_offset':
                CFG['sub_offset'] = max(-120000, min(120000, int(v)))
            elif k == 'sub_color' and str(v) in ('#ffffff', '#ffd85e'):
                CFG['sub_color'] = str(v)
            elif k == 'sub_outline':
                CFG['sub_outline'] = bool(v)
            elif k == 'sub_file':
                CFG['sub_file'] = str(v)[:120]
                reload_sub = True
            elif k == 'sub_reload' and v:
                reload_sub = True
            elif k == 'sub_demo':
                SUB['demo_until'] = time.time() + 6.0 if v else 0.0
            elif k == 'vol_film':
                CFG['vol_film'] = max(0, min(100, int(v)))
            elif k == 'boost_db':
                CFG['boost_db'] = max(0.0, min(24.0, round(float(v) * 2) / 2))
            elif k == 'voice_boost':
                CFG['voice_boost'] = bool(v)
            elif k == 'limiter_on':
                CFG['limiter_on'] = bool(v)
            elif k == 'mute_film':
                CFG['mute_film'] = bool(v)
            elif k == 'vol_music':
                CFG['vol_music'] = max(0, min(150, int(v)))
            elif k == 'mute_music':
                CFG['mute_music'] = bool(v)
            elif k == 'vol_fx':
                CFG['vol_fx'] = max(0, min(150, int(v)))
            elif k == 'mute_fx':
                CFG['mute_fx'] = bool(v)
            elif k == 'music_on' and isinstance(v, dict):
                CFG['music_on'] = {g: bool(v.get(g, CFG['music_on'][g])) for g in ('waiting', 'pause', 'outro')}
            elif k == 'music_track' and isinstance(v, dict):
                valid_ids = {t['id'] for t in available_music_tracks()} | {'abyss', 'horizon', 'song', 'theme'}
                cur_trk = CFG.get('music_track') or {}
                CFG['music_track'] = {
                    g: (v.get(g) if v.get(g) in valid_ids else cur_trk.get(g, 'abyss'))
                    for g in ('waiting', 'pause', 'outro')
                }
            elif k in ('film_title_1', 'film_title_2', 'film_when', 'film_where', 'screening_no', 'film_pre', 'film_collab', 'next_title', 'next_sub'):
                CFG[k] = str(v)[:80]
            elif k == 'countdown_seconds':
                CFG['countdown_seconds'] = max(0, min(600, int(v)))
            elif k == 'resume_rewind_s':
                CFG['resume_rewind_s'] = max(0, min(30, int(v)))
            elif k in ('resume_anim', 'alien3d', 'outro_keep_film_audio', 'auto_end_on', 'hold_confirm', 'pin_required'):
                CFG[k] = bool(v)
            elif k in ('pip_start_sec', 'full_end_sec'):
                try:
                    if isinstance(v, (int, float)):
                        sec = max(0, min(36000, int(v)))
                    else:
                        parts = [int(p) for p in str(v).strip().split(':')]
                        if len(parts) == 3:
                            sec = parts[0] * 3600 + parts[1] * 60 + parts[2]
                        elif len(parts) == 2:
                            sec = parts[0] * 60 + parts[1]
                        else:
                            sec = int(parts[0])
                        sec = max(0, min(36000, sec))
                    CFG[k] = sec
                except Exception:
                    pass
            elif k == 'video_fit' and v in ('contain', 'cover'):
                CFG['video_fit'] = v
            elif k == 'video_file':
                if str(v) != CFG.get('video_file'):
                    CFG['video_file'] = str(v)[:160]
                    vid_changed = True
            elif k == 'popup_size':
                CFG['popup_size'] = max(0.4, min(1.4, float(v)))
            elif k == 'popup_dur':
                CFG['popup_dur'] = max(3, min(60, int(v)))
            elif k == 'gift_key':
                g = gift_parse(v)
                if str(v or '').strip() and not g:
                    return {'ok': False, 'msg': 'Invalid cinema key'}
                CFG['gift_key'] = str(v or '').strip() if g else ''
                GIFT = g
                log('Gift key %s' % (('set: ' + g['id']) if g else 'removed'))
                if not g and STATE['mode'] == 'gift':
                    STATE['mode'] = 'waiting'
                    STATE['seq'] += 1
            elif k == 'gift_loop':
                CFG['gift_loop'] = bool(v)
            elif k == 'gift_offset_s':
                CFG['gift_offset_s'] = max(-600, min(600, int(v)))
        if int(CFG.get('full_end_sec') or 0) <= int(CFG.get('pip_start_sec') or 0):
            CFG['full_end_sec'] = int(CFG.get('pip_start_sec') or 0) + 5
        save_cfg()
    if reload_sub:
        subs_load(force=True)
    if vid_changed:
        with LOCK:
            STATE['started_once'] = False
            SCREEN['cursor_ms'] = 0
            issue_cmd('reload_video', 0)
    broadcast()
    return {'ok': True}


def fmt_ms(ms):
    if ms is None:
        return '0:00'
    s = max(0, int(ms // 1000))
    h, m, s = s // 3600, (s // 60) % 60, s % 60
    return ('%d:%02d:%02d' % (h, m, s)) if h else ('%d:%02d' % (m, s))


# ---------------------------------------------------------------- Zero-Dep QR Code SVG (Byte mode, ECC-L, Version 1-6)
_GF_EXP = [0] * 512
_GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    _GF_EXP[_i] = _x
    _GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11d
for _i in range(255, 512):
    _GF_EXP[_i] = _GF_EXP[_i - 255]


def _gf_mul(a, b):
    return 0 if (a == 0 or b == 0) else _GF_EXP[_GF_LOG[a] + _GF_LOG[b]]


def _rs_encode(data, ecc_len):
    gen = [1]
    for i in range(ecc_len):
        g2 = [1, _GF_EXP[i]]
        res = [0] * (len(gen) + len(g2) - 1)
        for idx_a, va in enumerate(gen):
            for idx_b, vb in enumerate(g2):
                res[idx_a + idx_b] ^= _gf_mul(va, vb)
        gen = res
    buf = list(data) + [0] * ecc_len
    for i in range(len(data)):
        coef = buf[i]
        if coef != 0:
            for j in range(len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], coef)
    return buf[len(data):]


# QR specs (ver, total_data_cw, ecc_per_block, blocks, alignment_centers) for ECC-L
_QR_SPEC = [
    (1, 19, 7, 1, []),
    (2, 34, 10, 1, [6, 18]),
    (3, 55, 15, 1, [6, 22]),
    (4, 80, 20, 1, [6, 26]),
    (5, 108, 26, 1, [6, 30]),
    (6, 136, 18, 2, [6, 34]),
]


def qr_matrix(text):
    raw = text.encode('utf-8')
    spec = None
    for s in _QR_SPEC:
        if len(raw) + 2 <= s[1]:
            spec = s
            break
    if not spec:
        return None
    ver, cap, ecc_len, blocks, align = spec
    bits = [0, 1, 0, 0] + [((len(raw) >> (7 - i)) & 1) for i in range(8)]
    for b in raw:
        for i in range(8):
            bits.append((b >> (7 - i)) & 1)
    bits += [0] * min(4, cap * 8 - len(bits))
    while len(bits) % 8:
        bits.append(0)
    cw = []
    for i in range(0, len(bits), 8):
        v = 0
        for b in bits[i:i + 8]:
            v = (v << 1) | b
        cw.append(v)
    pad = [0xec, 0x11]
    pi = 0
    while len(cw) < cap:
        cw.append(pad[pi % 2])
        pi += 1
    blk_sz = cap // blocks
    data_blocks = [cw[i * blk_sz:(i + 1) * blk_sz] for i in range(blocks)]
    ecc_blocks = [_rs_encode(b, ecc_len) for b in data_blocks]
    stream = []
    for j in range(blk_sz):
        for b in data_blocks:
            stream.append(b[j])
    for j in range(ecc_len):
        for b in ecc_blocks:
            stream.append(b[j])
    size = ver * 4 + 17
    mat = [[None] * size for _ in range(size)]
    func = [[False] * size for _ in range(size)]

    def put(r, c, val, is_f=True):
        if 0 <= r < size and 0 <= c < size:
            mat[r][c] = 1 if val else 0
            if is_f:
                func[r][c] = True

    def finder(r0, c0):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if not (0 <= r < size and 0 <= c < size):
                    continue
                if dr in (-1, 7) or dc in (-1, 7):
                    put(r, c, 0)
                elif dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4):
                    put(r, c, 1)
                else:
                    put(r, c, 0)

    finder(0, 0)
    finder(0, size - 7)
    finder(size - 7, 0)
    for r0 in align:
        for c0 in align:
            if (r0 == 6 and c0 == 6) or (r0 == 6 and c0 > size - 10) or (r0 > size - 10 and c0 == 6):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    put(r0 + dr, c0 + dc, max(abs(dr), abs(dc)) != 1)
    for i in range(8, size - 8):
        put(6, i, i % 2 == 0)
        put(i, 6, i % 2 == 0)
    put(size - 8, 8, 1)
    for i in range(9):
        if i != 6:
            func[8][i] = True
            func[i][8] = True
    for i in range(8):
        func[8][size - 1 - i] = True
        func[size - 1 - i][8] = True

    # Place bits (mask 0: (r + c) % 2 == 0)
    sbits = [(b >> (7 - k)) & 1 for b in stream for k in range(8)]
    bi = 0
    up = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not func[r][c]:
                    v = sbits[bi] if bi < len(sbits) else 0
                    bi += 1
                    if (r + c) % 2 == 0:
                        v ^= 1
                    mat[r][c] = v
        up = not up
        col -= 2

    # Format bits: ECC-L (01), mask 0 (000) -> 5-bit data 01000 = 8 -> BCH + mask 0x5412 -> 0x77c4 (111011111000100)
    fmt = 0x77c4
    for i in range(15):
        bit = (fmt >> i) & 1
        if i < 6:
            mat[i][8] = bit
        elif i < 8:
            mat[i + 1][8] = bit
        else:
            mat[size - 15 + i][8] = bit
        if i < 8:
            mat[8][size - 1 - i] = bit
        elif i < 9:
            mat[8][7] = bit
        else:
            mat[8][14 - i] = bit
    return mat


def qr_svg(text):
    m = qr_matrix(text)
    if not m:
        return ''
    n = len(m)
    pad = 2
    tot = n + pad * 2
    rects = []
    for r in range(n):
        for c in range(n):
            if m[r][c]:
                rects.append('M%d,%dh1v1h-1z' % (c + pad, r + pad))
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" shape-rendering="crispEdges"><rect width="%d" height="%d" fill="#ffffff"/><path d="%s" fill="#050608"/></svg>' % (tot, tot, tot, tot, ''.join(rects))


# ---------------------------------------------------------------- Network & Browser Launch
PORT = 8090


def lan_ips():
    ips = set()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))
        ips.add(s.getsockname()[0])
        s.close()
    except Exception:
        pass
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            if not ip.startswith('127.'):
                ips.add(ip)
    except Exception:
        pass
    return sorted(ips, key=lambda ip: (0 if ip.startswith('192.168.') else 1, ip))


def phone_urls():
    pin_q = ('?k=' + TOKEN) if CFG.get('pin_required', True) else ''
    return ['http://%s:%d/%s' % (ip, PORT, pin_q) for ip in lan_ips()]


def read_text(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def _out(self, code, body, ctype='application/json'):
        b = body if isinstance(body, bytes) else body.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', ctype + ('; charset=utf-8' if ctype.startswith(('text/', 'application/json', 'application/javascript')) else ''))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        try:
            self.wfile.write(b)
        except (ConnectionError, BrokenPipeError, OSError):
            pass

    def _file(self, path, chunk_sz=524288):
        if not path or not os.path.isfile(path):
            self._out(404, '{}')
            return
        size = os.path.getsize(path)
        ext = os.path.splitext(path)[1].lower()
        ctype = {
            '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm',
            '.mov': 'video/quicktime', '.mkv': 'video/x-matroska',
            '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
            '.js': 'application/javascript', '.html': 'text/html',
            '.json': 'application/json', '.srt': 'text/plain', '.vtt': 'text/vtt',
            '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png',
            '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        }.get(ext) or mimetypes.guess_type(path)[0] or 'application/octet-stream'

        a, b, code = 0, max(0, size - 1), 200
        rng = self.headers.get('Range') or ''
        if size > 0 and rng.startswith('bytes='):
            try:
                x, y = rng[6:].split(',')[0].split('-')
                if x:
                    a = int(x)
                    b = int(y) if y else size - 1
                else:
                    a = max(0, size - int(y))
                b = min(b, size - 1)
                if a > b or a >= size:
                    self.send_response(416)
                    self.send_header('Content-Range', 'bytes */%d' % size)
                    self.send_header('Content-Length', '0')
                    self.end_headers()
                    return
                code = 206
            except Exception:
                a, b, code = 0, size - 1, 200

        length = (b - a + 1) if size > 0 else 0
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(length))
        self.send_header('Cache-Control', 'no-cache')
        if code == 206:
            self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, b, size))
        self.end_headers()
        if length <= 0:
            return
        try:
            with open(path, 'rb') as fh:
                fh.seek(a)
                left = length
                while left > 0:
                    chunk = fh.read(min(chunk_sz, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (ConnectionError, BrokenPipeError, OSError):
            pass

    def _auth(self, q):
        if not CFG.get('pin_required', True):
            return True
        if self.client_address[0] in ('127.0.0.1', '::1', '::ffff:127.0.0.1') and q.get('local', [''])[0] == '1':
            return True
        k = (q.get('k', [''])[0] or self.headers.get('X-BIB-Key') or '').strip()
        return k == TOKEN

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        path = u.path

        # Projector links (open without PIN)
        if path in ('/screen', '/screen.html'):
            return self._out(200, read_text(os.path.join(HERE, 'screen.html')), 'text/html')
        if path == '/qr.svg':
            urls = phone_urls()
            target = q.get('u', [''])[0] or (urls[0] if urls else 'http://127.0.0.1:%d/?k=%s' % (PORT, TOKEN))
            return self._out(200, qr_svg(target), 'image/svg+xml')
        if path.startswith('/screens/'):
            fn = os.path.basename(path)
            p = os.path.join(SCREENS_DIR, fn)
            return self._file(p)
        if path.startswith('/assets/'):
            fn = os.path.basename(path)
            p = os.path.join(ASSETS_DIR, fn)
            return self._file(p)
        if path == '/media/film':
            vid, _ = active_video_info()
            if not vid:
                return self._out(404, '{"err":"no-video"}')
            return self._file(vid['path'])
        if path == '/subs/cues':
            subs_load(False)
            with LOCK:
                return self._out(200, json.dumps({'ver': SUB['ver'], 'cues': SUB['cues']}, ensure_ascii=False))
        if path == '/gift/now':
            # the projector (same PC) or a remote with the PIN only: someone elsewhere on the network must not read the code
            if self.client_address[0] not in ('127.0.0.1', '::1', '::ffff:127.0.0.1') and not self._auth(q):
                return self._out(403, '{"error":"code"}')
            return self._out(200, json.dumps(gift_now(), ensure_ascii=False))
        if path == '/screen/state':
            return self._out(200, json.dumps(public_state(include_files=True), ensure_ascii=False))
        if path == '/api/events':
            # Allow SSE from /screen (no PIN) or authorized phone remote
            is_local = self.client_address[0] in ('127.0.0.1', '::1', '::ffff:127.0.0.1')
            if not is_local and not self._auth(q):
                return self._out(403, '{"error":"code"}')
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
            self.send_header('Cache-Control', 'no-cache')
            self.send_header('Connection', 'keep-alive')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            evq = queue.Queue(maxsize=64)
            with SSE_LOCK:
                SSE_CLIENTS.add(evq)
            try:
                init = ('data: ' + json.dumps(public_state(), ensure_ascii=False) + '\n\n').encode('utf-8')
                self.wfile.write(init)
                self.wfile.flush()
                while True:
                    try:
                        msg = evq.get(timeout=15.0)
                    except queue.Empty:
                        msg = b': ping\n\n'
                    self.wfile.write(msg)
                    self.wfile.flush()
            except (ConnectionError, BrokenPipeError, OSError):
                pass
            finally:
                with SSE_LOCK:
                    SSE_CLIENTS.discard(evq)
            return

        # Phone Remote UI
        if path in ('/', '/index.html', '/remote', '/remote.html'):
            return self._out(200, read_text(os.path.join(HERE, 'remote.html')), 'text/html')

        if not self._auth(q):
            return self._out(403, '{"error":"code"}')

        if path == '/api/state':
            subs_load(False)
            return self._out(200, json.dumps(public_state(include_files=True), ensure_ascii=False))

        self._out(404, '{}')

    def do_POST(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        path = u.path
        n = int(self.headers.get('Content-Length') or 0)
        try:
            body = json.loads(self.rfile.read(n).decode('utf-8')) if n else {}
        except Exception:
            body = {}

        if path == '/screen/heartbeat':
            with LOCK:
                SCREEN['seen_at'] = time.time()
                if 'cursor_ms' in body and body['cursor_ms'] is not None:
                    SCREEN['cursor_ms'] = max(0, int(body['cursor_ms']))
                if 'duration_ms' in body and body['duration_ms'] is not None:
                    SCREEN['duration_ms'] = max(0, int(body['duration_ms']))
                if 'playing' in body:
                    SCREEN['playing'] = bool(body['playing'])
                    if SCREEN['playing'] and STATE['mode'] in ('film', 'outro_pip'):
                        STATE['started_once'] = True
                if 'ended' in body:
                    SCREEN['ended'] = bool(body['ended'])
                if 'fullscreen' in body:
                    SCREEN['fullscreen'] = bool(body['fullscreen'])
                if 'audio_armed' in body:
                    SCREEN['audio_armed'] = bool(body['audio_armed'])
                if 'boost_gain' in body:
                    SCREEN['boost_gain'] = float(body['boost_gain'])
            return self._out(200, '{"ok":true}')

        if path.startswith('/ev/'):
            ev_name = path[4:]
            if ev_name == 'countdown-done' and STATE['mode'] == 'countdown':
                enter_film(0)
            elif ev_name == 'back-done' and STATE['mode'] == 'back':
                enter_film(max(0, int(CFG.get('resume_rewind_s') or 0) * 1000))
            elif ev_name == 'pip-start':
                with LOCK:
                    if STATE['mode'] == 'film':
                        STATE['mode'] = 'outro_pip'
                        STATE['mode_at'] = time.time()
                        STATE['seq'] += 1
                        log('Auto -> PIP ENDING #1 (%s)' % fmt_ms(int(CFG.get('pip_start_sec') or 0) * 1000))
                        broadcast()
            elif ev_name == 'full-end':
                with LOCK:
                    if STATE['mode'] in ('film', 'outro_pip'):
                        STATE['mode'] = 'outro'
                        STATE['mode_at'] = time.time()
                        STATE['seq'] += 1
                        issue_cmd('fade_stop')
                        log('Auto -> FULL ENDING #2 + OUTRO MUSIC (%s)' % fmt_ms(int(CFG.get('full_end_sec') or 0) * 1000))
                        broadcast()
            return self._out(200, '{"ok":true}')

        if not self._auth(q):
            return self._out(403, '{"error":"code"}')

        if path == '/api/action':
            return self._out(200, json.dumps(handle_action(body), ensure_ascii=False))

        if path == '/api/settings':
            return self._out(200, json.dumps(handle_settings(body), ensure_ascii=False))

        if path == '/api/popup':
            show = body.get('show')
            with LOCK:
                STATE['popup_id'] += 1
                STATE['popup'] = show if isinstance(show, dict) else None
                STATE['popup_at'] = time.time()
            broadcast()
            log('Pop-up: %s' % ((show or {}).get('title') or 'hidden'))
            return self._out(200, '{"ok":true}')

        self._out(404, '{}')


class Server(ThreadingHTTPServer):
    allow_reuse_address = not WIN
    daemon_threads = True

    def handle_error(self, request, client_address):
        # Chrome/Edge routinely abort HTTP/1.1 range & keep-alive sockets on seek/close; keep terminal clean.
        _, exc, _ = sys.exc_info()
        if isinstance(exc, (ConnectionAbortedError, ConnectionResetError, BrokenPipeError, TimeoutError)):
            return
        if isinstance(exc, OSError) and getattr(exc, 'winerror', None) in (10053, 10054, 10058):
            return
        super().handle_error(request, client_address)

    def server_bind(self):
        if WIN and hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            try:
                self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            except Exception:
                pass
        super().server_bind()


def find_browser():
    cands = [
        r'C:\Program Files\Google\Chrome\Application\chrome.exe',
        r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
        os.path.join(os.environ.get('LOCALAPPDATA', ''), r'Google\Chrome\Application\chrome.exe'),
        r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
        r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
    ]
    for c in cands:
        if c and os.path.isfile(c):
            return c
    return shutil.which('chrome') or shutil.which('msedge')


def launch_projector_browser(port):
    exe = find_browser()
    if not exe:
        log('Chrome/Edge not found automatically — open http://127.0.0.1:%d/screen manually.' % port)
        return
    prof = os.path.join(HERE, '.chrome-projector-profile')
    url = 'http://127.0.0.1:%d/screen' % port
    try:
        subprocess.Popen([
            exe,
            '--app=' + url,
            '--start-fullscreen',
            '--autoplay-policy=no-user-gesture-required',
            '--disable-features=PreloadMediaEngagementData,MediaEngagementBypassAutoplayPolicies',
            '--user-data-dir=' + prof,
            '--no-first-run',
            '--no-default-browser-check',
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        log('Opened fullscreen projector window (%s)' % os.path.basename(exe))
    except Exception as e:
        log('Could not auto-open browser: %s' % e)


def _sub_watcher():
    while True:
        try:
            subs_load(False)
        except Exception:
            pass
        time.sleep(2.5)


def main():
    global PORT
    ap = argparse.ArgumentParser(description='BIB Cinema All-in-One Server')
    ap.add_argument('--port', type=int, default=8090)
    ap.add_argument('--open-screen', action='store_true')
    ap.add_argument('--gift-selftest', action='store_true', help='check the gift code against the site (known vector) and exit')
    args = ap.parse_args()
    if args.gift_selftest:
        got = gift_code('0123456789abcdef', 'skisub-x1y2z3', 88651234)
        print('gift code self-test:', 'OK' if got == '29' else 'MISMATCH', got)
        if GIFT:
            g = gift_now()
            print('gift %s · code now %s · %d s left · %d items' % (GIFT['id'], g['code'], g['left_ms'] // 1000, len(GIFT['items'])))
        return
    PORT = args.port
    no_quick_edit()
    subs_load(True)

    try:
        srv = Server(('0.0.0.0', PORT), Handler)
    except OSError:
        print('\n  [!] Port %d is already in use (another BIB Cinema window may already be running).' % PORT)
        if WIN:
            input('  Press Enter to exit...')
        return

    threading.Thread(target=_sub_watcher, daemon=True).start()

    vid, _ = active_video_info()
    sub, _ = active_sub_info()
    print('\n  ============================================================')
    print('    BIB · CINEMA SERVER READY (Zero OBS · Single Projector Link)')
    print('  ============================================================')
    print('    Video file     : %s' % (vid['rel'] if vid else '(NONE YET — place film.mp4 in BIB-Cinema/)'))
    print('    Subtitles file : %s (%d lines)' % (sub['rel'] if sub else '(none)', len(SUB['cues'])))
    print('')
    print('    [PROJECTOR LINK -> open on PC / Projector Chrome]:')
    print('      http://127.0.0.1:%d/screen' % PORT)
    print('')
    print('    [PHONE REMOTE LINK -> open on your phone (same Wi-Fi)]:')
    for u in phone_urls():
        tag = '  (Windows Mobile Hotspot)' if '192.168.137.' in u else ''
        print('      %s%s' % (u, tag))
    print('    Access PIN     : %s' % TOKEN)
    print('    TIP (eduroam)  : If eduroam blocks phone->laptop, run Allow-Firewall-Once.bat')
    print('                     OR turn on Windows Mobile Hotspot and connect phone to it!')
    print('  ============================================================\n')

    if args.open_screen:
        threading.Timer(0.6, lambda: launch_projector_browser(PORT)).start()

    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\n  Server stopped.')


if __name__ == '__main__':
    main()
