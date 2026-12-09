/* BIB · Bed In Black — EcoFX: the art library of the economy (loaded by economy.js at start, before anything is drawn).
   Pure data → SVG/HTML strings. No network, no canvas, no external assets. CSS keyframes only (so the animation budget can pause them),
   and every animated element's resting pose is a good still frame (calm mode / off-screen / tiles show that pose).
   Sources: build/fx/*.js (concatenated by build/fx/make.sh). */
(() => {
  if (window.EcoFX) return;
  /* ---------- helpers ---------- */
  let N = 0;
  const U = () => 'x' + (++N).toString(36) + '_';                      // unique id prefix per render (several heroes can coexist)
  const col = (v, d) => typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d;
  const num = (v, a, b, d) => { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
  const f = n => Math.round(n * 10) / 10;                              // short numbers in the markup
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* inline animation: a(name, seconds, delay, timing, direction) */
  const a = (k, d, dl, tf, dir) => `animation:${k} ${f(d)}s ${tf || 'linear'} ${f(dl || 0)}s infinite${dir ? ' ' + dir : ''}`;
  const st = (vars, anim) => ` style="${vars ? vars + ';' : ''}${anim || ''}"`;
  const pick = (R, arr) => arr[Math.floor(R() * arr.length) % arr.length];
  const rr = (R, lo, hi) => lo + R() * (hi - lo);
  const stars = (R, n, w, h, o = {}) => { let s = ''; for (let i = 0; i < n; i++) { const x = rr(R, 0, w), y = rr(R, 0, h), r = rr(R, o.r0 || .25, o.r1 || .8), op = rr(R, .3, 1);
    s += o.tw && R() < o.tw ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 1.3)}" fill="${o.c || '#fff'}" opacity="${f(op)}"${st('--o:.1', a('xa-blink', rr(R, 1.6, 4), -rr(R, 0, 4), 'ease-in-out'))}/>` : `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${o.c || '#fff'}" opacity="${f(op)}"/>`; } return s; };
  /* a 4-point flare star */
  const flare = (x, y, s, c, anim) => `<g transform="translate(${f(x)} ${f(y)})"><path d="M0 ${-s}Q${f(s * .12)} ${f(-s * .12)} ${s} 0Q${f(s * .12)} ${f(s * .12)} 0 ${s}Q${f(-s * .12)} ${f(s * .12)} ${-s} 0Q${f(-s * .12)} ${f(-s * .12)} 0 ${-s}Z" fill="${c}"${anim ? st('--s1:.35;--s2:1', anim) : ''}/></g>`;
  /* the small saucer used in several scenes (centre 0,0, about 30×12) */
  const saucer = (id, c, lights) => `<ellipse cx="0" cy="3.6" rx="9" ry="2" fill="${c}" opacity=".35"/>
    <path d="M-5.6-1.2Q-5-7.4 0-7.6T5.6-1.2Z" fill="url(#${id}dm)" stroke="#cfefff" stroke-width=".4" stroke-opacity=".6"/>
    <ellipse cx="0" cy="0" rx="14" ry="3.6" fill="url(#${id}hl)" stroke="#0b0e12" stroke-width=".5"/>
    <ellipse cx="0" cy="-.8" rx="11" ry="1.3" fill="#fff" opacity=".18"/>
    ${lights ? [-10, -5, 0, 5, 10].map((x, i) => `<circle cx="${x}" cy="1.2" r="1" fill="${c}"${st('--o:.15', a('xa-blink', 1, -i * .2, 'steps(1)'))}/>`).join('') : ''}`;
  /* extension registry: kinds added by later files (11-season) without touching the big switch statements.
     frame[k](shape, c1, c2, I, r) / decor[k](r, I, c1, c2) → {s, defs}; effect[k](r, animate) → html; trail[k] = {def, emit, draw, tile};
     flip[k] = 1: a non-nose companion that turns around (mirrors) when it flies left. */
  const EXT = { frame: {}, decor: {}, effect: {}, trail: {}, flip: {} };
  const saucerDefs = id => `<linearGradient id="${id}hl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9eef5"/><stop offset=".45" stop-color="#8d98a8"/><stop offset="1" stop-color="#2b323c"/></linearGradient>
    <radialGradient id="${id}dm" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#e6fbff"/><stop offset=".5" stop-color="#7fd6e6" stop-opacity=".7"/><stop offset="1" stop-color="#1d4a5a" stop-opacity=".8"/></radialGradient>`;

  /* ---------- animation quality (batch E): full → lite → still, chosen by the device itself ----------
     Hints (cheap): prefers-reduced-data → lite; ≤ 4 cores AND ≤ 4 GB (both known) or ≤ 2 GB → lite from the start; one hint alone
     only makes the runtime test stricter. Runtime test: rAF frame times for 2 s after start and whenever a profile scrolls; a bad
     sample (median or mean frame time too long) drops ONE tier; never goes back up by itself, at most one step per 10 s, two bad
     samples out of the last three needed unless the sample is very bad (full: < ~42 fps). The automatic tier lives for the session (sessionStorage);
     a choice made in Settings (Auto / Full / Lite / Still) is kept on this device (localStorage 'bib-fxq').
     Effects: <html> gets .fx-lite / .fx-still (.fx-hid while the tab is hidden). Lite = the rAF loops (06 flight, 08 live banners,
     09 eyes / moods / splashes / trail) ask their next frame through Q.raf (~30 fps, nothing runs on the frames in between) and the
     looping SVG CSS animations of what still moves follow the same clock (re30 / drive below), one animated decoration on screen (the banner first, economy budget() reads Q.cap / Q.order), half the twinkles / particles,
     no blur on animated layers, lighter trail and eyes. Still = calm (calmNow() and body.calm also read it). Full = unchanged. */
  const Q = window.EcoQ || (() => {
    const T = ['full', 'lite', 'still'], KEY = 'bib-fxq', SK = 'bib-fxq-auto';
    const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { return ''; } };
    const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k) || ''; sessionStorage.setItem(k, v); } catch (e) { return ''; } };
    const nav = navigator, cores = +nav.hardwareConcurrency || 0, mem = +nav.deviceMemory || 0;
    let saver = false; try { saver = matchMedia('(prefers-reduced-data: reduce)').matches || !!(nav.connection && nav.connection.saveData); } catch (e) {}
    const weakCores = cores > 0 && cores <= 4, weakMem = mem > 0 && mem <= 4;
    const strict = weakCores || weakMem;                                        // one hint: the frame test is stricter
    let forced = T.includes(ls(KEY)) ? ls(KEY) : '';
    const saved = ss(SK).split('|');                                            // tier|why (this session)
    let auto = 'full', why = 'not measured yet';
    if (T.includes(saved[0])) { auto = saved[0]; why = saved[1] || ''; }
    else if (saver) { auto = 'lite'; why = 'data saver'; }
    else if ((weakCores && weakMem) || (mem > 0 && mem <= 2)) { auto = 'lite'; why = `hints: ${cores || '?'} cores, ${mem || '?'} GB`; }
    let stepAt = -1e9, hist = [], log = [], sampling = false, lastEnd = -1e9, last = null;
    const tier = () => forced || auto;
    const html = document.documentElement;
    function apply() {
      const t = tier(), was = html.classList.contains('fx-lite') ? 'lite' : html.classList.contains('fx-still') ? 'still' : 'full';
      html.classList.toggle('fx-lite', t === 'lite'); html.classList.toggle('fx-still', t === 'still');
      if (t === was) return;
      try { if (typeof applyCalm === 'function') applyCalm(); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('ecoq', { detail: t })); } catch (e) {}
    }
    /* frame skipping for the rAF loops: in lite a loop runs at most every ~30 ms (≈ 30 fps); a skipped frame keeps its dt for the next */
    const LT = {};
    const skip = (k, t) => { if (tier() !== 'lite') return false; if (t - (LT[k] || 0) < 29) return true; LT[k] = t; return false; };
    /* the next frame of a loop: in lite the request is made ~20 ms later, so the page has no work at all on the frames in between */
    const raf = cb => tier() === 'lite' ? setTimeout(() => requestAnimationFrame(cb), 20) : requestAnimationFrame(cb);
    /* the economy budget: how many decorations may animate at once, and who goes first (lite: banner, frame, companion, title, rest) */
    const cap = () => tier() === 'still' ? 0 : tier() === 'lite' ? 1 : 2;
    const RK = ['.eco-ban', '.eco-av', '.eco-comp', '.eco-ttl'];
    const rank = e => { const i = RK.findIndex(s => e.matches(s)); return i < 0 ? RK.length : i; };
    const order = list => tier() === 'lite' ? list.map((e, i) => [e, i]).sort((a, b) => (rank(a[0]) - rank(b[0])) || (a[1] - b[1])).map(x => x[0]) : list;
    /* the runtime test */
    function judge(ft) {
      const a = ft.filter(d => d > 0 && d < 250);                               // > 250 ms = a pause (tab switch, page build), not the animation rate
      if (a.length < 20 || forced) return;
      const s = a.slice().sort((p, q) => p - q), med = s[s.length >> 1], mean = a.reduce((p, q) => p + q, 0) / a.length;
      last = { med: Math.round(med * 10) / 10, fps: Math.round(10000 / mean) / 10, n: a.length, at: Math.round(performance.now()) }; log.push(last); if (log.length > 8) log.shift();
      const t = tier(); if (t === 'still') return;
      const lim = t === 'full' ? (strict ? 18.5 : 20) : 30;                     // full: below ~50 fps (54 with a weak hint) is bad · lite: below ~33 fps
      const bad = med > lim || mean > lim, awful = mean > lim + 4;              // awful: below ~42 fps (full) / ~29 fps (lite): one sample is enough
      hist = hist.concat(bad ? 1 : 0).slice(-3); if (!bad && t === 'full') why = `measured: ${last.fps} fps, fine`;
      const tm = performance.now();
      if (!bad || (!awful && hist.reduce((p, q) => p + q, 0) < 2) || tm - stepAt < 10000) return;   // hysteresis: 2 bad of the last 3, or 1 awful
      stepAt = tm; hist = []; auto = T[T.indexOf(t) + 1]; why = `measured: ${last.fps} fps`; ss(SK, auto + '|' + why); apply();
    }
    function sample(ms) {
      if (sampling || forced || tier() === 'still' || document.hidden) return; sampling = true;
      const ft = []; let t0 = 0, lt = 0;
      const f = t => { if (document.hidden) { sampling = false; lastEnd = performance.now(); return; }
        if (!t0) t0 = t; else ft.push(t - lt); lt = t;
        if (t - t0 < ms) requestAnimationFrame(f); else { sampling = false; lastEnd = performance.now(); judge(ft); } };
      requestAnimationFrame(f);
    }
    /* a profile (hero) on screen while the page or a sheet scrolls → measure again (cooldown 3 s, 1.2 s after a bad one; one rect read per try) */
    const heroOn = () => { const hs = document.querySelectorAll('.eco-hero'); for (const h of hs) { const r = h.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight && r.width) return true; }
      return !!document.querySelector('.ag-page, .page.me'); };
    let scT = 0;
    document.addEventListener('scroll', () => { if (sampling || forced || tier() === 'still') return; const n = performance.now(); if (n - lastEnd < (hist.includes(1) ? 1200 : 3000) || n - scT < 500) return; scT = n; if (heroOn()) sample(2000); }, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => html.classList.toggle('fx-hid', document.hidden));
    html.classList.toggle('fx-hid', !!document.hidden);
    const QCSS = `html.fx-hid .eco-anim,html.fx-hid .eco-anim *{animation-play-state:paused!important}
html.fx-lite :is(.eco-anim,.lv,.eco-sc) :is(circle,rect,path,g,use,i)[style*="xa-blink"]:nth-of-type(2n),html.fx-lite .eco-fx>i:nth-child(2n),html.fx-lite .eco-anim :is(.eco-fsv,.eco-ssv) *:nth-child(2n)[style*="animation"]{animation:none!important}
html.fx-lite :is(.bdsP,.eco-pic svg) *{animation:none!important}
html.fx-lite .eco-anim,html.fx-lite .eco-anim *,html.fx-lite .eco-comp,html.fx-lite .eco-comp *,html.fx-lite .pc-tcv{filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
html.fx-still .eco-anim,html.fx-still .eco-anim *,html.fx-still .eco-comp *{animation:none!important}`;
    (function () { if (document.getElementById('ecoq-css')) return; const s = document.createElement('style'); s.id = 'ecoq-css'; s.textContent = QCSS; (document.head || html).appendChild(s); })();
    /* lite: the CSS animations inside the SVG decorations that still move (the banner) follow the same 30 fps clock: each one is
       paused (Web Animations) and its time advanced on that tick while its host is on and on screen (easing / direction untouched).
       An SVG repaints whole on every change, and nothing else wakes the page on the frames in between. HTML animations (composited,
       cheap) keep their own clock. Leaving lite hands them back to CSS (restarted once). */
    const DRV = new Set(); let q30T = 0, drRaf = 0, drLast = 0;
    /* CSS may pause or drop one of them later (budget .eco-off, a live banner taking over, calm...): a class change inside a driven host
       re-reads the computed state of its animations (one style read, only then) so a paused one holds and a dropped one is never revived */
    const chk = an => { const el = an.effect && an.effect.target; if (!el || !el.isConnected || an.playState === 'idle') { an.__qx = 1; return; }
      an.__qp = getComputedStyle(el).animationPlayState.includes('paused'); };
    const MO = window.MutationObserver ? new MutationObserver(ms => { const hs = new Set(); ms.forEach(m => { const h = m.target.closest && m.target.closest('.eco-anim'); if (h) hs.add(h); });
      if (hs.size) DRV.forEach(an => { if (hs.has(an.__qd)) chk(an); }); }) : null;
    function re30() {
      if (tier() !== 'lite' || !document.getAnimations) return;
      DRV.forEach(chk);
      document.querySelectorAll('.eco-anim:not(.eco-off)').forEach(h => h.getAnimations({ subtree: true }).forEach(an => {
        const el = an.effect && an.effect.target;
        if (an.__qd || an.playState !== 'running' || !el || !(el instanceof SVGElement) || !(window.CSSAnimation && an instanceof CSSAnimation) || an.effect.getTiming().iterations !== Infinity) return;
        if (!h.__qm && MO) { h.__qm = 1; MO.observe(h, { attributes: true, attributeFilter: ['class'], subtree: true }); }
        an.__qd = h; an.pause(); an.__qt = +an.currentTime || 0; an.__qp = false; DRV.add(an); }));
      if (DRV.size && !drRaf) { drLast = performance.now(); drRaf = requestAnimationFrame(drive); }
    }
    function drive(t) {
      drRaf = 0; if (!DRV.size || tier() !== 'lite') return;
      const dt = Math.min(100, Math.max(0, t - drLast)); drLast = t;
      DRV.forEach(an => { const el = an.effect && an.effect.target;
        if (!el || !el.isConnected || an.__qx) { DRV.delete(an); return; }
        if (an.__qp) return;                                                                  // paused by CSS (budget, off-screen, a gesture): its time stands still
        an.currentTime = (an.__qt += dt); });                                                 // own clock: reading currentTime would flush styles
      if (DRV.size) drRaf = raf(drive);
    }
    function un30() { DRV.forEach(an => { const el = an.effect && an.effect.target; if (!el || !el.isConnected || an.__qx) return;
      const nm = el.style.animationName; el.style.animationName = 'none'; void getComputedStyle(el).animationName; el.style.animationName = nm; }); DRV.clear(); if (MO) MO.disconnect(); document.querySelectorAll('.eco-anim').forEach(h => { h.__qm = 0; }); }
    function loop30() { clearInterval(q30T); q30T = 0; if (tier() === 'lite') { q30T = setInterval(() => { if (!document.hidden) re30(); }, 1200); re30(); } else un30(); }
    window.addEventListener('ecoq', () => setTimeout(loop30, 0));
    const api = {
      tier, auto: () => auto, forced: () => forced, cap, order, skip, raf, sample,
      lite: () => tier() === 'lite', still: () => tier() === 'still',
      /* Settings: '' = automatic, or 'full' | 'lite' | 'still' (this device) */
      set(v) { forced = T.includes(v) ? v : ''; ls(KEY, forced); hist = []; apply(); },
      state: () => ({ tier: tier(), auto, forced, why: forced ? 'chosen in Settings' : why, last, log: log.slice(), hints: { cores, mem, saver, strict } })
    };
    window.EcoQ = api; apply(); loop30();
    setTimeout(() => sample(2000), 1500);                                       // the first measure, once the page has settled
    return api;
  })();

  /* ---------- scene library: banners ----------
     Each scene: { anim: has moving parts, f(p, R) → SVG body } drawn in a 400×100 box (slice), subject centre/right:
     the avatar covers the bottom-left corner of the hero banner. p = palette {a, b, c, g1, g2}; R = seeded random. */
  const SC = {};
  const P = (r, d) => { const g = Array.isArray(r.grad) ? r.grad : []; return { a: col(r.c1, d.a), b: col(r.c2, d.b), c: col(r.c3, d.c || d.a), g1: col(g[0], d.g1), g2: col(g[1], col(g[0], d.g2)) }; };
  const sky = (id, p, y2) => `<defs><linearGradient id="${id}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="${y2 || 1}" stop-color="${p.g2}"/></linearGradient></defs><rect width="400" height="100" fill="url(#${id}sk)"/>`;
  /* ===== PCB: a real board. CPU with heat spreader, QFP/SOIC chips with pin rows, through-hole resistors with colour bands,
     electrolytic + ceramic caps, diode, crystal, header, vias, silkscreen, hatched pour, LEDs, light pulses running on the bus ===== */
  SC.circuit = { anim: true, d: { a: '#7fe3c2', b: '#d9ad4f', g1: '#0d4431', g2: '#04211a' }, f(p, R, I) {
    const cu = p.b, silk = '#e9f3ee', pinC = '#cfd4db';
    const T = (pts, w) => `<polyline points="${pts}" fill="none" stroke="${cu}" stroke-width="${w || 1.3}" stroke-linejoin="round" stroke-linecap="round" opacity=".78"/>`;
    const V = (x, y) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${cu}"/><circle cx="${x}" cy="${y}" r=".75" fill="#03140e"/>`;
    const L = (x, y, t, an) => `<text x="${x}" y="${y}" font-size="4.3" font-family="monospace" font-weight="700" fill="${silk}" opacity=".72"${an ? ` text-anchor="${an}"` : ''}>${t}</text>`;
    const qfp = (cx, cy, sz, n, pitch, lbl) => { const h = sz / 2; let s = `<rect x="${cx - h - 3}" y="${cy - h - 3}" width="${sz + 6}" height="${sz + 6}" fill="none" stroke="${silk}" stroke-width=".45" opacity=".55"/>`;
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * pitch;
        s += `<rect x="${f(cx + o - .7)}" y="${cy - h - 3.6}" width="1.4" height="3.8" fill="${pinC}"/><rect x="${f(cx + o - .7)}" y="${cy + h - .2}" width="1.4" height="3.8" fill="${pinC}"/>`
          + `<rect x="${cx - h - 3.6}" y="${f(cy + o - .7)}" width="3.8" height="1.4" fill="${pinC}"/><rect x="${cx + h - .2}" y="${f(cy + o - .7)}" width="3.8" height="1.4" fill="${pinC}"/>`; }
      return s + `<rect x="${cx - h}" y="${cy - h}" width="${sz}" height="${sz}" rx="1.2" fill="url(#${I}ic)" stroke="#000" stroke-width=".4"/><circle cx="${cx - h + 3}" cy="${cy - h + 3}" r="1" fill="#3a414b"/>${lbl ? L(cx - h - 3, cy - h - 5, lbl) : ''}`; };
    const res = (x, y, bands, lbl) => `<rect x="${x - 1.6}" y="${y - 9.5}" width="3.2" height="3" rx=".6" fill="${pinC}"/><rect x="${x - 1.6}" y="${y + 6.5}" width="3.2" height="3" rx=".6" fill="${pinC}"/>
      <rect x="${x - .35}" y="${y - 7}" width=".7" height="14" fill="#aab1ba"/><rect x="${x - 2.4}" y="${y - 5.2}" width="4.8" height="10.4" rx="2.1" fill="#d8c08e" stroke="#8a6f43" stroke-width=".3"/>
      ${bands.map((c, i) => `<rect x="${x - 2.4}" y="${f(y - 3.6 + i * 2.1)}" width="4.8" height="1.05" fill="${c}"/>`).join('')}<ellipse cx="${x - .9}" cy="${y - 1}" rx=".5" ry="3.6" fill="#fff" opacity=".25"/>${lbl ? L(x, y - 11, lbl, 'middle') : ''}`;
    const elec = (x, y, r, lbl) => `<circle cx="${x}" cy="${y}" r="${r + 1.4}" fill="none" stroke="${silk}" stroke-width=".45" opacity=".55"/><circle cx="${x}" cy="${y}" r="${r}" fill="#24406e"/><path d="M${x} ${y - r}A${r} ${r} 0 0 1 ${x} ${y + r}" fill="none" stroke="#c9d6ea" stroke-width="${f(r * .5)}" opacity=".85" transform="rotate(30 ${x} ${y})"/>
      <circle cx="${x}" cy="${y}" r="${f(r * .72)}" fill="url(#${I}hs)"/><path d="M${f(x - r * .45)} ${y}h${f(r * .9)}M${x} ${f(y - r * .45)}v${f(r * .9)}" stroke="#6d7682" stroke-width=".7"/><text x="${f(x + r * .55)}" y="${f(y - r * .15)}" font-size="3" fill="#24406e" font-family="monospace">−</text>${lbl ? L(x + r + 2, y - r + 1, lbl) : ''}`;
    const mlcc = (x, y, v) => v ? `<rect x="${x - 1.4}" y="${y - 2.6}" width="2.8" height="5.2" rx=".4" fill="#c7a57a"/><rect x="${x - 1.4}" y="${y - 2.6}" width="2.8" height="1.3" fill="${pinC}"/><rect x="${x - 1.4}" y="${y + 1.3}" width="2.8" height="1.3" fill="${pinC}"/>`
      : `<rect x="${x - 2.6}" y="${y - 1.4}" width="5.2" height="2.8" rx=".4" fill="#c7a57a"/><rect x="${x - 2.6}" y="${y - 1.4}" width="1.3" height="2.8" fill="${pinC}"/><rect x="${x + 1.3}" y="${y - 1.4}" width="1.3" height="2.8" fill="${pinC}"/>`;
    let s = `<defs><linearGradient id="${I}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}ic" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#30363e"/><stop offset="1" stop-color="#111418"/></linearGradient>
      <linearGradient id="${I}hs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f3f6"/><stop offset=".5" stop-color="#97a0ab"/><stop offset="1" stop-color="#dde1e6"/></linearGradient>
      <radialGradient id="${I}gl"><stop offset="0" stop-color="${p.a}" stop-opacity=".9"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${I}gr"><stop offset="0" stop-color="#ff5a4d" stop-opacity=".9"/><stop offset="1" stop-color="#ff5a4d" stop-opacity="0"/></radialGradient>
      <pattern id="${I}h" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v3.4" stroke="${cu}" stroke-opacity=".22" stroke-width=".9"/></pattern>
      <pattern id="${I}n" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".35" fill="#fff" opacity=".07"/><circle cx="6.5" cy="7" r=".3" fill="#000" opacity=".25"/></pattern></defs>
      <rect width="400" height="100" fill="url(#${I}m)"/><rect width="400" height="100" fill="url(#${I}n)"/>
      <path d="M244 2h106l-12 12h-82zM6 44h40l8 8v44H6z" fill="url(#${I}h)" stroke="${cu}" stroke-opacity=".35" stroke-width=".6"/>
      <circle cx="390" cy="90" r="6.2" fill="${cu}" opacity=".85"/><circle cx="390" cy="90" r="3.6" fill="#020806"/><circle cx="12" cy="12" r="6.2" fill="${cu}" opacity=".85"/><circle cx="12" cy="12" r="3.6" fill="#020806"/>`;
    /* traces: right bus (6 lines to the connector at the edge), the rest hand routed with 45° bends */
    const pin = i => f(50 + (i - 4.5) * 3.6), busY = [34, 39.6, 45.2, 50.8, 56.4, 62], bus = [];
    busY.forEach((y, k) => { const py = +pin(k + 2), d = Math.abs(y - py); bus.push(`224,${py} 232,${py} ${f(232 + d)},${y} 400,${y}`); });
    s += bus.map(b => T(b, 1.2)).join('');
    [0, 1, 8, 9].forEach(i => { s += T(`224,${pin(i)} 229,${pin(i)}`); s += V(230.5, pin(i)); });
    const jy = [37, 44, 51, 58, 65, 72];
    [1, 2, 3, 4, 5, 6].forEach((i, k) => { const py = +pin(i), ty = jy[k], d = Math.abs(ty - py); s += T(`176,${py} 168,${py} ${f(168 - d)},${ty} 131,${ty}`); });
    s += T('183.8,26 183.8,18 179,13 152,13') + T('187.4,26 187.4,20 158,20 156,22') + T('191,26 191,8 72,8 72,17') + T('194.6,26 194.6,4') + V(194.6, 4)
      + T('209,26 209,18 213,14 286,14 289,17') + T('212.6,26 212.6,20 296,20') + T('216.2,26 216.2,23 220,19') + V(221, 18)
      + T('205.4,26 205.4,10 240,10') + V(241.5, 10) + T('243,10 300,10 304,14 304,17')
      + T('190,74 190,86 230,86') + T('194,74 194,82 226,82 230,78') + T('201,74 201,94 300,94 306,88') + T('208,74 208,80 212,84') + V(213, 85) + T('215,74 215,78 252,78 256,82')
      + T('318,56.4 318,58.5') + T('328,62 328,58.5') + V(318, 58.5) + V(328, 58.5) + T('338,58.5 346,50.8') + V(338, 58.5)
      + T('318,79.5 318,88 352,88 356,84') + T('328,79.5 328,84 344,84 348,80 358,80') + T('338,79.5 338,82') + T('372,74 380,74 384,70') + T('372,74 378,80 384,80')
      + T('368,29 368,34') + T('62,26 40,26 34,32 34,44') + T('62,29.2 4,29.2') + T('62,32.4 46,32.4 40,38 40,44') + T('70,34 70,40 76,46 128,46')
      + T('128,37 108,37 100,29 78,29') + T('131,30 131,26 120,22 78,22');
    [[168, 13], [156, 23], [72, 17], [289, 17], [296, 20], [230, 86], [256, 82], [306, 88], [358, 80], [356, 84], [131, 30], [100, 29], [34, 44], [40, 44], [128, 46]].forEach(([x, y]) => { s += V(x, y); });
    for (let i = 0; i < 26; i++) { const x = rr(R, 236, 396), y = rr(R, 66, 98); if (x > 306 && x < 350) continue; s += V(f(x), f(y)); }
    /* components */
    s += qfp(200, 50, 40, 10, 3.6, 'U1')
      + `<rect x="188.5" y="38.5" width="23" height="23" rx="1.5" fill="url(#${I}hs)" stroke="#5f6873" stroke-width=".5"/><rect x="191" y="41" width="18" height="18" rx="1" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".4"/>
         <text x="200" y="50.6" font-size="6" font-weight="900" font-family="monospace" text-anchor="middle" fill="#3b434d" letter-spacing=".6">BIB</text><text x="200" y="56.3" font-size="2.6" font-family="monospace" text-anchor="middle" fill="#4a535e">X-51 · 7G</text>`
      + qfp(70, 26, 16, 4, 3.2, 'U3')
      + `<g>${[0, 1, 2, 3].map(i => `<rect x="${f(292.6 + i * 4.6)}" y="15.4" width="1.5" height="3.6" fill="${pinC}"/><rect x="${f(292.6 + i * 4.6)}" y="29" width="1.5" height="3.6" fill="${pinC}"/>`).join('')}
         <rect x="289" y="18.5" width="22" height="11" rx="1" fill="url(#${I}ic)"/><circle cx="291.5" cy="27" r=".8" fill="#3a414b"/><text x="300" y="25.6" font-size="3.2" font-family="monospace" text-anchor="middle" fill="#8a929c">24C02</text>${L(312, 18, 'U2')}</g>`
      + elec(368, 20, 8.5, 'C1') + elec(150, 21, 6.5, 'C2')
      + mlcc(232, 25, 1) + mlcc(232, 75, 1) + mlcc(168, 25, 1) + mlcc(168, 75, 1) + mlcc(250, 70) + mlcc(276, 70) + mlcc(262, 4)
      + res(318, 73, ['#6b3d1e', '#111', '#c0392b', '#d4af37'], 'R1') + res(328, 73, ['#e5c100', '#7b2fbf', '#c0392b', '#d4af37'], 'R2') + res(338, 73, ['#6b3d1e', '#111', '#e07a00', '#d4af37'], 'R3')
      + `<rect x="226" y="80" width="18" height="8" rx="3.8" fill="url(#${I}hs)" stroke="#69727d" stroke-width=".4"/><text x="235" y="85.4" font-size="3.4" font-family="monospace" text-anchor="middle" fill="#4a535e">16.000</text>${L(226, 78.6, 'Y1')}`
      + `<rect x="356" y="71.8" width="12" height="4.4" rx=".8" fill="#17191c"/><rect x="365" y="71.8" width="1.6" height="4.4" fill="#cfd4db"/><rect x="353" y="73.2" width="3" height="1.6" fill="${pinC}"/><rect x="368" y="73.2" width="3" height="1.6" fill="${pinC}"/>${L(356, 69.6, 'D1')}`
      + `<g>${jy.map(y => `<rect x="125.5" y="${y - 2.5}" width="5" height="5" fill="${cu}" rx="${y === 37 ? 0 : 2.5}"/><rect x="127" y="${y - 1}" width="2" height="2" fill="#ffe7a3"/>`).join('')}<rect x="123" y="32" width="10" height="45" fill="none" stroke="${silk}" stroke-width=".45" opacity=".55"/>${L(122, 30.4, 'J1')}</g>`
      + `<rect x="381.5" y="68.5" width="5" height="3.2" rx=".6" fill="#d9ffe9"/><rect x="381.5" y="78.5" width="5" height="3.2" rx=".6" fill="#ffd7d2"/>${L(388, 72, 'LD1')}${L(388, 82, 'LD2')}`
      + L(246, 6.5, 'BIB-51 CTRL · REV 2.6') + L(140, 98, '© BIB · MADE ON EARTH (PROBABLY)') + L(396, 31, 'P2', 'end');
    /* life: LEDs, the bus pulses (a bright dash travelling along each bus trace), a heartbeat on two other traces */
    s += `<circle cx="384" cy="70" r="7" fill="url(#${I}gl)"${st('--o:.05', a('xa-blink', 1.3, 0, 'steps(1)'))}/><circle cx="384" cy="80" r="7" fill="url(#${I}gr)"${st('--o:.05', a('xa-blink', 2.1, -.7, 'steps(1)'))}/>`;
    bus.forEach((b, k) => { const d = 1.7 + (k % 3) * .55, dl = -k * .63; s += `<polyline points="${b}" fill="none" stroke="${p.a}" stroke-width="4" stroke-linecap="round" stroke-dasharray="6 220" stroke-dashoffset="${-40 - k * 22}" opacity=".25"${st('--do:-226', a('xa-dash', d, dl))}/><polyline points="${b}" fill="none" stroke="#eafff7" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="6 220" stroke-dashoffset="${-40 - k * 22}"${st('--do:-226', a('xa-dash', d, dl))}/>`; });
    ['205.4,26 205.4,10 300,10 304,14 304,17', '191,26 191,8 72,8 72,17'].forEach((b, k) => { s += `<polyline points="${b}" fill="none" stroke="${p.a}" stroke-width="1.4" stroke-linecap="round" stroke-dasharray="4 260" stroke-dashoffset="-30"${st('--do:-264', a('xa-dash', 2.6, -k * 1.3))}/>`; });
    return s;
  } };

  /* ===== night city: sky, moon, 3 parallax layers of real silhouettes (setbacks, spires, domes, water towers), lit windows,
     antennas with red lights, optional searchlights and a UFO ===== */
  const winPat = (id, R, w, h, cw, ch, lit, cols) => { let s = `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">`;
    for (let y = 0; y < h; y += ch) for (let x = 0; x < w; x += cw) { const on = R() < lit; s += `<rect x="${f(x + cw * .25)}" y="${f(y + ch * .25)}" width="${f(cw * .5)}" height="${f(ch * .5)}" fill="${on ? pick(R, cols) : '#fff'}" opacity="${on ? f(rr(R, .55, 1)) : .05}"/>`; }
    return s + '</pattern>'; };
  function cityStrip(R, I, L, o) {   // one 400-wide strip of buildings for layer L
    let s = '', x = 0; const blinks = [];
    while (x < 400) {
      const w = o.cw * Math.round(rr(R, o.w0, o.w1) / o.cw), h = Math.round(rr(R, o.h0, o.h1)), top = 100 - h, kind = R();
      let roof = '';
      if (kind < .16) { const iw = Math.round(w * .6), ih = Math.round(rr(R, 6, 14)); roof = `<rect x="${x + (w - iw) / 2}" y="${top - ih}" width="${iw}" height="${ih + 1}"/>`; if (R() < .5) roof += `<rect x="${x + w / 2 - 2}" y="${top - ih - 5}" width="4" height="6"/>`; }
      else if (kind < .28) { roof = `<path d="M${x} ${top + 1}L${x + w / 2} ${top - rr(R, 8, 16)}L${x + w} ${top + 1}Z"/>`; }
      else if (kind < .38) { roof = `<path d="M${x} ${top + 1}A${w / 2} ${w / 2.6} 0 0 1 ${x + w} ${top + 1}Z"/>`; }
      else if (kind < .48) { const ty = top - rr(R, 4, 10); roof = `<path d="M${x} ${top + 1}L${x} ${f(ty)}L${x + w} ${top + 1}Z"/>`; }
      else if (kind < .56 && o.tower) { const tx = x + w * .5; roof = `<path d="M${tx - 4} ${top}l1-6h6l1 6M${tx - 2.5} ${top - 6}v-1h5v1"/><rect x="${tx - 4.6}" y="${top - 13}" width="9.2" height="7" rx="1.5"/><path d="M${tx - 4.6} ${top - 13}q4.6-3 9.2 0z"/>`; }
      if (R() < o.ant) { const ax = x + Math.round(w * rr(R, .3, .7)), ah = rr(R, 6, 14), ay = (kind < .16 ? top - 8 : top) - ah; roof += `<rect x="${ax - .4}" y="${f(ay)}" width=".8" height="${f(ah + 2)}"/>`; blinks.push([ax, f(ay)]); }
      s += `<g fill="${o.fill}">${roof}<rect x="${x}" y="${top}" width="${w}" height="${h}"/></g>`;
      if (o.win) s += `<rect x="${x}" y="${top + 2}" width="${w}" height="${h - 2}" fill="url(#${I}${L})"/>`;
      x += w + (R() < o.gap ? o.cw : 0);
    }
    blinks.forEach(([bx, by], i) => { s += `<circle cx="${bx}" cy="${by}" r="${o.lr}" fill="#ff3b3b"${st('--o:.12', a('xa-blink', 2.2 + (i % 3) * .5, -i * .7, 'steps(1)'))}/><circle cx="${bx}" cy="${by}" r="${o.lr * 3}" fill="#ff3b3b" opacity=".18"${st('--o:0', a('xa-blink', 2.2 + (i % 3) * .5, -i * .7, 'steps(1)'))}/>`; });
    return s;
  }
  function city(p, R, I, opt) {
    const warm = ['#ffd98a', '#ffe8b0', '#ffc15e'], cool = ['#9fd6ff', '#c8ecff', '#7fe3c2'];
    const L = [
      { cw: 5, w0: 12, w1: 30, h0: 30, h1: 66, fill: p.c, win: 1, gap: .1, ant: .25, lr: .7, tower: 0, pan: 220, op: .9 },
      { cw: 6, w0: 14, w1: 36, h0: 22, h1: 54, fill: '#0f1c30', win: 1, gap: .2, ant: .3, lr: .9, tower: 1, pan: 140, op: 1 },
      { cw: 7, w0: 16, w1: 42, h0: 12, h1: 36, fill: '#04070d', win: 1, gap: .25, ant: .2, lr: 1, tower: 1, pan: 80, op: 1 }];
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset=".75" stop-color="${p.g2}"/><stop offset="1" stop-color="${p.b}" stop-opacity=".9"/></linearGradient>
      <radialGradient id="${I}mn"><stop offset="0" stop-color="#fff6dc" stop-opacity=".55"/><stop offset=".35" stop-color="#ffe9b0" stop-opacity=".18"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient>
      <radialGradient id="${I}mf" cx=".42" cy=".4" r=".7"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e9dcc0"/></radialGradient>
      <linearGradient id="${I}fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.b}" stop-opacity="0"/><stop offset="1" stop-color="${p.b}" stop-opacity=".55"/></linearGradient>
      <linearGradient id="${I}sl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${p.a}" stop-opacity=".55"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient>
      ${winPat(I + '0', R, 40, 60, 5, 5, .22, cool)}${winPat(I + '1', R, 48, 60, 6, 6, .3, warm.concat(cool))}${winPat(I + '2', R, 56, 63, 7, 7, .36, warm)}${saucerDefs(I)}</defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 70, 400, 55, { tw: .12 })}
      <circle cx="338" cy="22" r="30" fill="url(#${I}mn)"/><circle cx="338" cy="22" r="9.5" fill="url(#${I}mf)"/><circle cx="335" cy="19" r="2" fill="#d8c9a6" opacity=".5"/><circle cx="341" cy="25.5" r="1.4" fill="#d8c9a6" opacity=".45"/><circle cx="341.5" cy="18" r=".9" fill="#d8c9a6" opacity=".4"/>`;
    const layer = (k) => { const o = L[k], strip = cityStrip(R, I, k, o), mv = opt.pan ? st('--dx:-400px', a('xa-pan', o.pan, 0)) : '';
      return `<g opacity="${o.op}"${mv}><g>${strip}</g><g transform="translate(400 0)">${strip}</g></g>`; };
    s += layer(0) + `<rect y="40" width="400" height="60" fill="url(#${I}fog)" opacity=".7"/>` + layer(1);
    if (opt.lights) s += `<path d="M294 100l4 0 22-118-48 0z" fill="url(#${I}sl)"${st('--r1:-22deg;--r2:18deg;transform-origin:50% 100%', a('xa-sway', 5.5, 0, 'ease-in-out', 'alternate'))}/><path d="M236 100l4 0 18-118-40 0z" fill="url(#${I}sl)" opacity=".7"${st('--r1:16deg;--r2:-20deg;transform-origin:50% 100%', a('xa-sway', 7, -2, 'ease-in-out', 'alternate'))}/>`;
    s += `<rect y="62" width="400" height="38" fill="url(#${I}fog)" opacity=".45"/>` + layer(2);
    if (opt.ufo) s += `<g${st('--x0:-300px;--x1:180px', a('xa-cross', 16, -5, 'ease-in-out'))}><g transform="translate(262 22)"><g${st('--dy:-2px', a('xa-bob', 2.4, 0, 'ease-in-out'))}><path d="M-4 3L4 3L12 46L-12 46Z" fill="${p.a}" opacity=".13"/>${saucer(I, p.a, 1)}</g></g></g>`;
    return s;
  }
  SC.city = { anim: true, d: { a: '#7fe3c2', b: '#1d4f7a', c: '#1d3555', g1: '#050a16', g2: '#14305a' }, f: (p, R, I) => city(p, R, I, {}) };
  SC['city-lights'] = { anim: true, d: { a: '#bfe8ff', b: '#2a4f7e', c: '#1d3555', g1: '#03060e', g2: '#132a4d' }, f: (p, R, I) => city(p, R, I, { lights: 1, pan: 1 }) };
  SC['city-ufo'] = { anim: true, d: { a: '#7fe3c2', b: '#22507a', c: '#1b3152', g1: '#03060e', g2: '#112849' }, f: (p, R, I) => city(p, R, I, { lights: 1, ufo: 1, pan: 1 }) };

  /* ===== code rain in three depths: far = small, dim, slow; near = big, bright, fast; white lead glyph, fading trail ===== */
  SC.rain = { anim: true, d: { a: '#5dff9e', b: '#d9ffe8', g1: '#010a05', g2: '#03200f' }, f(p, R, I) {
    const G = '01ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ7Z:・."=*+-<>¦'.split('');
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>`;
    const depth = [{ n: 34, fs: 5, op: .35, sp: [7, 11], len: [8, 14] }, { n: 22, fs: 7.5, op: .65, sp: [4.5, 7], len: [7, 11] }, { n: 11, fs: 11, op: 1, sp: [2.6, 4.2], len: [5, 8] }];
    depth.forEach((d, li) => {
      for (let i = 0; i < d.n; i++) {
        const x = f(li === 2 ? 110 + rr(R, 0, 290) : rr(R, 0, 400)), n = Math.round(rr(R, d.len[0], d.len[1])), H = n * d.fs, dur = rr(R, d.sp[0], d.sp[1]);
        let t = ''; for (let k = 0; k < n; k++) { const last = k === n - 1; t += `<tspan x="${x}" y="${f(k * d.fs)}" fill="${last ? '#f2fff7' : p.a}" opacity="${last ? 1 : f(.15 + .85 * (k / n))}">${esc(pick(R, G))}</tspan>`; }
        const y0 = -H, y1 = 100 + d.fs, cur = rr(R, y0, y1);
        s += `<g transform="translate(0 ${f(cur)})"><g${st(`--dy:${f(y1 - cur)}px`, '')}><text font-family="monospace" font-size="${d.fs}" font-weight="700" opacity="${d.op}"${st(`--y1:${f(y0 - cur)}px;--y2:${f(y1 - cur)}px`, a('xa-ty', dur, -rr(R, 0, dur)))}>${t}</text></g></g>`;
      }
      if (li === 1) s += `<rect width="400" height="100" fill="${p.g1}" opacity=".25"/>`;
    });
    return s + `<rect width="400" height="100" fill="url(#${I}v)"/>`;
  } };
  /* ===== hyperspace: streaks flying out of a vanishing point, nebula glow, star dust ===== */
  SC.warp = { anim: true, d: { a: '#9fd6ff', b: '#b48cff', g1: '#02030a', g2: '#0d1236' }, f(p, R, I) {
    const cx = 262, cy = 48; let s = `<defs><radialGradient id="${I}bg" cx=".655" cy=".48" r=".75"><stop offset="0" stop-color="${p.g2}"/><stop offset="1" stop-color="${p.g1}"/></radialGradient>
      <radialGradient id="${I}nb"><stop offset="0" stop-color="${p.b}" stop-opacity=".55"/><stop offset="1" stop-color="${p.b}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${I}na"><stop offset="0" stop-color="${p.a}" stop-opacity=".4"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${I}co"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#e6f6ff" stop-opacity=".8"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="100" fill="url(#${I}bg)"/><ellipse cx="300" cy="30" rx="120" ry="44" fill="url(#${I}nb)"/><ellipse cx="200" cy="74" rx="110" ry="34" fill="url(#${I}na)"/>${stars(R, 60, 400, 100, { r1: .6 })}`;
    for (let i = 0; i < 64; i++) {
      const t = R() * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t), r0 = rr(R, 3, 16), L = 330, d = rr(R, 16, 60), dur = rr(R, .7, 1.8);
      const x1 = f(cx + c * r0), y1 = f(cy + sn * r0), x2 = f(cx + c * L), y2 = f(cy + sn * L), cur = f(-rr(R, 20, 240));
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pick(R, ['#ffffff', '#ffffff', p.a, p.b])}" stroke-width="${f(rr(R, .5, 1.5))}" stroke-linecap="round" stroke-dasharray="${f(d)} 420" stroke-dashoffset="${cur}"${st(`--d0:${f(d)};--do:${-L}`, a('xa-warp', dur, -rr(R, 0, dur), 'cubic-bezier(.55,0,1,1)'))}/>`;
    }
    return s + `<circle cx="${cx}" cy="${cy}" r="22" fill="url(#${I}co)"${st('--s1:.85;--s2:1.15', a('xa-sc', 1.6, 0, 'ease-in-out', 'alternate'))}/>`;
  } };

  /* ===== sonar: rings, ticks, a sweep that lights each blip as it passes, live readouts ===== */
  SC.radar = { anim: true, d: { a: '#7fe3c2', b: '#ffd36b', g1: '#020d0a', g2: '#06261d' }, f(p, R, I) {
    const cx = 304, cy = 50, r = 45, T = 4.2;
    let s = `<defs><radialGradient id="${I}bg" cx=".76" cy=".5" r=".6"><stop offset="0" stop-color="${p.g2}"/><stop offset="1" stop-color="${p.g1}"/></radialGradient>
      <pattern id="${I}g" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="${p.a}" stroke-opacity=".07" stroke-width=".6"/></pattern>
      <radialGradient id="${I}bl"><stop offset="0" stop-color="${p.b}"/><stop offset="1" stop-color="${p.b}" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="100" fill="url(#${I}bg)"/><rect width="400" height="100" fill="url(#${I}g)"/>
      <circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="#02110c" stroke="${p.a}" stroke-opacity=".5" stroke-width=".8"/>
      ${[15, 30].map(k => `<circle cx="${cx}" cy="${cy}" r="${k}" fill="none" stroke="${p.a}" stroke-opacity=".28" stroke-width=".6"/>`).join('')}
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.a}" stroke-opacity=".55" stroke-width="3" stroke-dasharray=".5 7.354"/>
      <path d="M${cx - r} ${cy}h${2 * r}M${cx} ${cy - r}v${2 * r}" stroke="${p.a}" stroke-opacity=".25" stroke-width=".5"/>`;
    let w = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none"/>`;
    for (let k = 0; k < 8; k++) { const a0 = -k * 6 * Math.PI / 180, a1 = -(k + 1) * 6 * Math.PI / 180; w += `<path d="M${cx} ${cy}L${f(cx + r * Math.cos(a0))} ${f(cy + r * Math.sin(a0))}A${r} ${r} 0 0 0 ${f(cx + r * Math.cos(a1))} ${f(cy + r * Math.sin(a1))}Z" fill="${p.a}" opacity="${f(.42 * (1 - k / 8))}"/>`; }
    w += `<line x1="${cx}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="#eafff6" stroke-width="1"/>`;
    s += `<g${st('', a('xa-spin', T, 0))}>${w}</g>`;
    [[30, 32], [118, 22], [205, 38], [262, 14], [320, 28], [76, 40]].forEach(([deg, d], i) => { const t = deg * Math.PI / 180, x = f(cx + d * Math.cos(t)), y = f(cy + d * Math.sin(t)); const dl = f(deg / 360 * T - T);
      s += `<g transform="translate(${x} ${y})"><circle r="5" fill="url(#${I}bl)" opacity=".6"${st('', a('xa-blip', T, dl, 'ease-out'))}/><circle r="1.5" fill="${i % 3 ? p.b : '#fff'}"${st('', a('xa-blip', T, dl, 'ease-out'))}/></g>`; });
    const tx = (x, y, t, sz, op) => `<text x="${x}" y="${y}" font-family="monospace" font-size="${sz || 4.6}" font-weight="700" fill="${p.a}" opacity="${op || .85}" letter-spacing=".5">${t}</text>`;
    s += `<g>${tx(150, 20, 'SONAR · SECTOR 7G', 5.4)}${tx(150, 29, 'LAT 43.62N  LON 7.05E', 4.2, .6)}${tx(150, 37, 'RANGE 4 NM · GAIN 72', 4.2, .6)}${tx(150, 50, 'CONTACTS', 4.2, .6)}<text x="150" y="62" font-family="monospace" font-size="11" font-weight="700" fill="${p.b}">06</text>
      <rect x="149" y="68" width="74" height="12" fill="none" stroke="${p.a}" stroke-opacity=".4" stroke-width=".5"/>
      ${Array.from({ length: 12 }, (_, i) => `<rect x="${151 + i * 6}" y="70" width="4" height="8" fill="${p.a}" opacity=".75"${st('--s1:.2;transform-origin:50% 100%', a('xa-sy', rr(R, .35, .9), -rr(R, 0, 1), 'ease-in-out', 'alternate'))}/>`).join('')}
      <circle cx="243" cy="18" r="2" fill="#ff4d6d"${st('--o:.15', a('xa-blink', 1.2, 0, 'steps(1)'))}/>${tx(232, 85, 'PING', 4.2, .55)}</g>`;
    return s;
  } };

  /* ===== abduction: hills, a farm, a saucer with chasing lights and a pulsing tractor beam lifting a crate ===== */
  SC.abduct = { anim: true, d: { a: '#9dffcf', b: '#2b3b6b', g1: '#04050d', g2: '#1a2450' }, f(p, R, I) {
    const ux = 290, uy = 24;
    let s = `<defs>${saucerDefs(I)}<linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.a}" stop-opacity=".75"/><stop offset="1" stop-color="${p.a}" stop-opacity=".12"/></linearGradient>
      <radialGradient id="${I}gg"><stop offset="0" stop-color="${p.a}" stop-opacity=".6"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 60, 400, 70, { tw: .1 })}
      <path d="M0 74Q60 60 120 70T250 66T400 70V100H0z" fill="${p.b}" opacity=".85"/>
      <ellipse cx="${ux}" cy="91" rx="46" ry="7" fill="url(#${I}gg)"/>
      <path d="M0 86Q80 76 170 84T330 82T400 86V100H0z" fill="#070a12"/>
      <g fill="#070a12"><path d="M352 84v-14l9-7 9 7v14z"/><path d="M362 84v-9h6v9z" fill="#ffd98a" opacity=".85"/><rect x="341" y="76" width="9" height="8"/><path d="M339 76l6-5 6 5z"/></g>
      ${Array.from({ length: 9 }, (_, i) => `<rect x="${200 + i * 9}" y="${f(83 - (i % 2) * .5)}" width="1.2" height="5" fill="#070a12"/>`).join('')}<path d="M200 84.5h80" stroke="#070a12" stroke-width=".8"/>
      <path d="M${ux - 7} ${uy + 4}L${ux + 7} ${uy + 4}L${ux + 30} 92L${ux - 30} 92Z" fill="url(#${I}bm)"${st('--o1:.45;--o2:1', a('xa-fade', 1.4, 0, 'ease-in-out', 'alternate'))}/>`;
    for (let k = 0; k < 3; k++) s += `<ellipse cx="${ux}" cy="${uy + 12}" rx="${12}" ry="2.2" fill="none" stroke="${p.a}" stroke-width=".8"${st('--dy:56px;--s:2.2', a('xa-beam', 2.4, -k * .8, 'ease-in'))}/>`;
    s += `<g transform="translate(${ux} 66)"><g${st('--y1:8px;--y2:-10px', a('xa-ty', 2.6, 0, 'ease-in-out', 'alternate'))}><g transform="rotate(-12)"><rect x="-5" y="-4.5" width="10" height="9" rx="1" fill="#6b5233" stroke="#2c2012" stroke-width=".6"/><path d="M-5-1.5h10M-5 1.5h10" stroke="#2c2012" stroke-width=".5"/><text x="0" y="1" font-size="3" font-weight="900" font-family="monospace" text-anchor="middle" fill="#ffd98a">BIB</text></g></g></g>
      <g transform="translate(${ux} ${uy})"><g${st('--dy:-2.5px', a('xa-bob', 3, 0, 'ease-in-out'))}>${saucer(I, p.a, 1)}</g></g>`;
    return s;
  } };

  /* ===== synthwave horizon: striped sun, wire mountains, a perspective grid rolling toward you ===== */
  SC.synth = { anim: true, d: { a: '#ff4fd8', b: '#ffd36b', c: '#4dd0ff', g1: '#0b0322', g2: '#4a0f5c' }, f(p, R, I) {
    const hz = 64, vx = 272;
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.b}"/><stop offset="1" stop-color="${p.a}"/></linearGradient>
      <radialGradient id="${I}gl"><stop offset="0" stop-color="${p.a}" stop-opacity=".55"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
      <mask id="${I}cut"><rect width="400" height="100" fill="#fff"/>${[0, 1, 2, 3, 4, 5].map(i => `<rect x="0" y="${f(44 + i * 3.4 + i * i * .25)}" width="400" height="${f(.6 + i * .45)}" fill="#000"/>`).join('')}</mask>
      <linearGradient id="${I}fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14031f"/><stop offset="1" stop-color="#05010a"/></linearGradient></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 40, 400, 40, { tw: .15 })}
      <circle cx="${vx}" cy="${hz - 4}" r="46" fill="url(#${I}gl)"/><circle cx="${vx}" cy="${hz - 6}" r="27" fill="url(#${I}sun)" mask="url(#${I}cut)"/>
      <path d="M120 ${hz}l26-16 14 8 20-18 24 18 12-6 18 14zM300 ${hz}l20-12 10 5 18-15 22 13 14-5 22 14z" fill="#12052a" stroke="${p.c}" stroke-width=".7" stroke-opacity=".85"/>
      <rect y="${hz}" width="400" height="${100 - hz}" fill="url(#${I}fl)"/>
      <g stroke="${p.a}" stroke-width=".7" opacity=".9">${Array.from({ length: 23 }, (_, i) => { const x = -260 + i * 38; return `<line x1="${vx}" y1="${hz}" x2="${f(x + (x - vx) * .2)}" y2="100"/>`; }).join('')}</g>`;
    for (let i = 0; i < 7; i++) { const ph = i / 7, cur = f(Math.pow(ph, 2.2) * (100 - hz));
      s += `<g transform="translate(0 ${hz})"><line x1="0" y1="0" x2="400" y2="0" stroke="${p.a}" stroke-width=".8"${st(`transform:translateY(${cur}px)`, a('xa-grid', 2.2, -ph * 2.2, 'cubic-bezier(.5,0,1,1)'))}/></g>`; }
    return s + `<line x1="0" y1="${hz}" x2="400" y2="${hz}" stroke="${p.b}" stroke-width="1.2"/><rect y="${hz - 1}" width="400" height="3" fill="${p.a}" opacity=".35"/>`;
  } };

  /* ===== aurora: curtains of soft vertical rays along wavy baselines (bright lower edge), mountains, a lake mirroring it ===== */
  SC.aurora = { anim: true, d: { a: '#3dffb0', b: '#7a7dff', c: '#ff5fd2', g1: '#020814', g2: '#0b2440' }, f(p, R, I) {
    const curtain = (k, c, y0, amp, h0, ph, op) => { let s = '', edge = '';
      for (let x = -20; x <= 420; x += 4) { const yb = y0 + Math.sin(x / 46 + ph) * amp + Math.sin(x / 17 + ph * 1.7) * amp * .25, h = h0 * (.55 + .45 * Math.sin(x / 29 + ph * 2.3) ** 2), fade = Math.min(1, (x + 20) / 80, (420 - x) / 80);
        s += `<rect x="${f(x - 2)}" y="${f(yb - h)}" width="5" height="${f(h)}" fill="url(#${I}r${k})" opacity="${f(op * fade * rr(R, .55, 1))}"/>`; edge += (x === -20 ? 'M' : 'L') + f(x) + ' ' + f(yb); }
      return `<g>${s}</g><path d="${edge}" fill="none" stroke="${c}" stroke-width="1.6" opacity="${f(op * .9)}"/><path d="${edge}" fill="none" stroke="${c}" stroke-width="5" opacity="${f(op * .18)}"/>`; };
    const grad = (k, c) => `<linearGradient id="${I}r${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset=".65" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity=".85"/></linearGradient>`;
    let s = `<defs>${grad(1, p.a)}${grad(2, p.b)}${grad(3, p.c)}<linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}lk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a2236"/><stop offset="1" stop-color="#02070d"/></linearGradient></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 80, 400, 70, { tw: .1 })}
      <g id="${I}au"><g${st('--x1:-12px;--x2:10px', a('xa-drift', 10, 0, 'ease-in-out', 'alternate'))}>${curtain(2, p.b, 30, 7, 26, 2, .8)}</g>
        <g${st('--x1:10px;--x2:-12px', a('xa-drift', 8, -2, 'ease-in-out', 'alternate'))}><g${st('--o1:.6;--o2:1', a('xa-fade', 3.4, 0, 'ease-in-out', 'alternate'))}>${curtain(1, p.a, 50, 10, 40, 0, 1)}</g></g>
        <g${st('--x1:-8px;--x2:12px', a('xa-drift', 12, -4, 'ease-in-out', 'alternate'))}>${curtain(3, p.c, 60, 5, 16, 4, .55)}</g></g>
      <path d="M0 76L30 64L48 70L80 54L104 66L126 59L150 72L176 57L204 70L232 51L262 68L290 55L316 70L346 58L372 70L400 61V82H0z" fill="#0a1626"/>
      <path d="M226 55.5l6-4.5 5 4zM286 58l4-3 4 3zM76 56l4-3 3 3zM171 60l5-3 4 3z" fill="#cfe3f5" opacity=".75"/>
      <path d="M0 80L40 71L70 77L110 67L150 76L200 70L240 78L290 69L340 77L400 71V83H0z" fill="#050b14"/>
      <rect y="82" width="400" height="18" fill="url(#${I}lk)"/>
      <g opacity=".3"><use href="#${I}au" transform="matrix(1 0 0 -.34 0 110)"/></g><path d="M0 82h400" stroke="#9fd6ff" stroke-opacity=".25" stroke-width=".5"/>`;
    return s;
  } };

  /* ===== lightning storm: lumpy cloud banks with lit edges drifting, bolts on a timer, sky flash, slanted rain, a city on the shore ===== */
  SC.storm = { anim: true, d: { a: '#cfe6ff', b: '#6d7fa8', g1: '#05070c', g2: '#1a2233' }, f(p, R, I) {
    const bank = (y, h, k) => { let cy = y, d = `M-10 ${y + h}V${y}`, x = -10; while (x < 400) { const r = rr(R, 8, 26), ny = Math.max(y - 8, Math.min(y + 8, cy + rr(R, -7, 7))), w = Math.min(r * 2, 410 - x); d += `a${f(r)} ${f(r * rr(R, .45, .75))} 0 0 1 ${f(w)} ${f(ny - cy)}`; cy = ny; x += w; } return d + `L410 ${y + h}Z`; };
    const band = (y, h, k, sp, op) => { const d = bank(y, h, k); return `<g opacity="${op}"${st('--dx:-400px', a('xa-pan', sp, 0))}><path d="${d}" fill="url(#${I}c${k})"/><path d="${d}" fill="url(#${I}c${k})" transform="translate(400 0)"/></g>`; };
    const bolt = (x, y, segs) => { let d = `M${x} ${y}`, cx = x, cy = y; for (let i = 0; i < segs; i++) { cx += rr(R, -8, 8); cy += rr(R, 6, 9); d += `L${f(cx)} ${f(cy)}`; } return d; };
    const b1 = bolt(286, 22, 8), b2 = bolt(214, 26, 6), b3 = bolt(352, 22, 7), br = `M${b1.split('L')[3]}` + `l7 6l-3 7l6 5`;
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      ${[['1', '#2a3448', '#0c1018'], ['2', '#36425a', '#121822'], ['3', '#4a5878', '#1a2130']].map(([k, t, b]) => `<linearGradient id="${I}c${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${b}" stop-opacity=".0"/></linearGradient>`).join('')}
      <radialGradient id="${I}fl" cx=".72" cy=".2" r=".6"><stop offset="0" stop-color="${p.a}" stop-opacity=".55"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
      <pattern id="${I}rn" width="12" height="36" patternUnits="userSpaceOnUse"><path d="M10 0l-4 14M4 18l-4 14" stroke="#b9c8e6" stroke-opacity=".3" stroke-width=".6"/></pattern></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>
      <rect width="400" height="100" fill="url(#${I}fl)" opacity=".5"${st('', a('xa-flash', 5, -1.2))}/>
      ${band(-4, 30, 1, 110, 1)}<ellipse cx="300" cy="22" rx="70" ry="16" fill="${p.a}" opacity=".08"${st('--o1:.02;--o2:.16', a('xa-fade', 2.2, 0, 'steps(3)', 'alternate'))}/>`;
    [[b1, 5, -1.2, 1], [b2, 7.4, -4.6, 0], [b3, 6.3, -2.8, 0]].forEach(([d, T, dl, on], i) => { s += `<g opacity="${on}"${st('', a('xa-flash', T, dl))}><path d="${d}" fill="none" stroke="${p.a}" stroke-width="4" opacity=".28" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>${i === 0 ? `<path d="${br}" fill="none" stroke="#fff" stroke-width=".7"/>` : ''}</g>`; });
    s += band(6, 26, 2, 70, .95) + band(18, 20, 3, 44, .55)
      + `<rect x="-40" y="-60" width="480" height="200" fill="url(#${I}rn)"${st('--dx:-12px;--dy:36px', a('xa-pan', .5, 0))}/>`
      + `<path d="M0 86V80h14v-6h8v6h10v-9h6v9h16v-4h10v4h20v-12h4v-3h3v15h18v-7h12v7h30v-5h10v5h40v-10h7v10h20v-6h12v6h24v-14h3v14h22v-8h10v8h36v-5h12v5h20V100H0z" fill="#03050a"/>`
      + Array.from({ length: 18 }, () => `<rect x="${f(rr(R, 6, 396))}" y="${f(rr(R, 82, 92))}" width="1.4" height="1.4" fill="#ffd98a" opacity=".7"/>`).join('')
      + `<rect y="92" width="400" height="8" fill="#02040a"/><path d="M0 92h400" stroke="${p.a}" stroke-opacity=".25" stroke-width=".6"/>`;
    return s;
  } };

  /* ===== underwater (the BDS sea): god rays, bubbles, kelp, a fish school, sand ===== */
  SC.deep = { anim: true, d: { a: '#9fe7ff', b: '#ffd36b', g1: '#0a3a6e', g2: '#031428' }, f(p, R, I) {
    const fish = (x, y, sc, c) => `<g transform="translate(${f(x)} ${f(y)}) scale(${sc})"><path d="M0 0q6-4 12 0q-6 4-12 0z" fill="${c}"/><path d="M12 0l4-3v6z" fill="${c}"/><circle cx="3" cy="-.6" r=".7" fill="#001"/></g>`;
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.a}" stop-opacity=".45"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient>
      <linearGradient id="${I}sd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a86a"/><stop offset="1" stop-color="#5a4524"/></linearGradient>
      <radialGradient id="${I}bb" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".6" stop-color="${p.a}" stop-opacity=".15"/><stop offset="1" stop-color="${p.a}" stop-opacity=".5"/></radialGradient></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>
      <path d="M0 4Q50 0 100 4T200 4T300 4T400 4V0H0z" fill="#bfefff" opacity=".18"/>`;
    [[190, 18, -10, 12], [250, 26, 8, 9], [320, 20, -6, 14], [370, 14, 10, 11], [140, 14, 6, 10]].forEach(([x, w, r1, d], i) => { s += `<path d="M${x - 4} 0h${8}l${w} 100h${-2 * w - 8}z" fill="url(#${I}ray)" opacity=".8"${st(`--r1:${r1}deg;--r2:${-r1 * .6}deg;transform-origin:50% 0%`, a('xa-sway', d, -i * 2, 'ease-in-out', 'alternate'))}/>`; });
    s += stars(R, 40, 400, 90, { c: '#cdefff', r1: .5 });
    const school = Array.from({ length: 9 }, (_, i) => fish(i * 9 + rr(R, -3, 3), (i % 3) * 5 + rr(R, -1.5, 1.5), .9, p.b)).join('');
    s += `<g${st('--x0:-260px;--x1:160px', a('xa-cross', 20, -8, 'linear'))}><g transform="translate(250 34)">${school}</g></g>`;
    s += `<g${st('--x0:200px;--x1:-260px', a('xa-cross', 26, -15, 'linear'))}><g transform="translate(180 60) scale(-1 1)">${fish(0, 0, 1.6, '#7fb8d8')}${fish(16, 4, 1.2, '#7fb8d8')}</g></g>`;
    for (let i = 0; i < 18; i++) { const x = f(rr(R, 120, 395)), r = f(rr(R, .8, 2.6)), y = f(rr(R, 10, 92)), dur = rr(R, 4, 9);
      s += `<g transform="translate(${x} ${y})"><circle r="${r}" fill="url(#${I}bb)" stroke="#dff6ff" stroke-width=".3"${st(`--y1:${f(100 - y + 6)}px;--y2:${f(-y - 6)}px`, a('xa-ty', dur, -rr(R, 0, dur)))}/></g>`; }
    s += `<path d="M0 90Q60 84 130 89T260 86T400 88V100H0z" fill="url(#${I}sd)"/>`;
    [[300, 32], [312, 44], [326, 30], [356, 40], [372, 26], [226, 24]].forEach(([x, h], i) => { s += `<path d="M${x} 92q-5 ${-h / 3} 0 ${-h * 2 / 3}t0 ${-h / 3}" fill="none" stroke="${i % 2 ? '#2f8a5a' : '#3faa6a'}" stroke-width="2.4" stroke-linecap="round"${st(`--r1:-7deg;--r2:7deg;transform-origin:50% 100%`, a('xa-sway', 3 + i * .4, -i, 'ease-in-out', 'alternate'))}/>`; });
    return s + `<path d="M336 92a5 3 0 0 1 10 0zM240 93a6 3 0 0 1 12 0z" fill="#e9c9a0"/><circle cx="262" cy="92" r="1.6" fill="#ff8a6a"/>`;
  } };

  /* ===== hologram room: a rotating wire globe on a projector, HUD brackets, flickering panels, scanlines ===== */
  SC.holo = { anim: true, d: { a: '#5ef2ff', b: '#7fe3c2', g1: '#010b10', g2: '#05262e' }, f(p, R, I) {
    const cx = 300, cy = 44, r = 30;
    let s = `<defs><radialGradient id="${I}bg" cx=".75" cy=".45" r=".7"><stop offset="0" stop-color="${p.g2}"/><stop offset="1" stop-color="${p.g1}"/></radialGradient>
      <linearGradient id="${I}cn" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${p.a}" stop-opacity=".5"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient>
      <pattern id="${I}sl" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="${p.a}" opacity=".07"/></pattern>
      <radialGradient id="${I}gb"><stop offset="0" stop-color="${p.a}" stop-opacity=".25"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="100" fill="url(#${I}bg)"/>
      <g stroke="${p.a}" stroke-opacity=".18" stroke-width=".5">${Array.from({ length: 13 }, (_, i) => `<line x1="${cx}" y1="78" x2="${-60 + i * 60}" y2="100"/>`).join('')}<line x1="0" y1="86" x2="400" y2="86"/><line x1="0" y1="93" x2="400" y2="93"/></g>
      <path d="M${cx - 9} 92L${cx + 9} 92L${cx + r} ${cy}L${cx - r} ${cy}Z" fill="url(#${I}cn)" opacity=".5"/><ellipse cx="${cx}" cy="92" rx="16" ry="3" fill="#0c2a33" stroke="${p.a}" stroke-width=".7"/>
      <circle cx="${cx}" cy="${cy}" r="${r + 12}" fill="url(#${I}gb)"/>
      <g fill="none" stroke="${p.a}" stroke-width=".7"><circle cx="${cx}" cy="${cy}" r="${r}" stroke-width="1"/>
      ${[-20, -10, 0, 10, 20].map(y => { const rx = Math.sqrt(r * r - y * y); return `<ellipse cx="${cx}" cy="${cy + y}" rx="${f(rx)}" ry="${f(rx * .18)}" opacity=".55"/>`; }).join('')}
      ${[0, 1, 2, 3].map(k => `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r}" opacity=".8"${st('--s1:1;--s2:-1', a('xa-sx', 4, -k, 'ease-in-out', 'alternate'))}/>`).join('')}</g>
      <circle cx="${cx}" cy="${cy}" r="${r + 7}" fill="none" stroke="${p.b}" stroke-width="1.2" stroke-dasharray="10 6 2 6" opacity=".7"${st('', a('xa-spin', 14, 0))}/>
      ${[[-14, -8], [10, 4], [-4, 16], [18, -14]].map(([x, y], i) => `<circle cx="${cx + x}" cy="${cy + y}" r="1.3" fill="#fff"${st('--o:.2', a('xa-blink', 1.4 + i * .3, -i * .4, 'steps(1)'))}/>`).join('')}
      <path d="M${cx - r - 14} ${cy - r - 2}v-5h6M${cx + r + 14} ${cy - r - 2}v-5h-6M${cx - r - 14} ${cy + r - 2}v5h6M${cx + r + 14} ${cy + r - 2}v5h-6" fill="none" stroke="${p.a}" stroke-width="1"/>`;
    const panel = (x, y, w, h, k) => `<g${st('--o:.35', a('xa-blink', rr(R, 2.4, 4.2), -k, 'steps(1)'))}><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.a}" fill-opacity=".06" stroke="${p.a}" stroke-opacity=".6" stroke-width=".5"/>
      ${Array.from({ length: Math.floor((h - 4) / 4) }, (_, i) => `<rect x="${x + 3}" y="${y + 3 + i * 4}" width="${f(rr(R, w * .3, w - 6))}" height="1.4" fill="${p.a}" opacity=".6"/>`).join('')}</g>`;
    s += panel(150, 14, 46, 22, 0) + panel(206, 58, 36, 18, 1) + panel(350, 64, 40, 16, 2) + panel(352, 10, 38, 26, 3);
    s += `<text x="150" y="48" font-family="monospace" font-size="5" font-weight="700" fill="${p.a}" opacity=".8" letter-spacing=".6">HOLO · LINK OK</text>`;
    return s + `<rect width="400" height="100" fill="url(#${I}sl)"/><rect y="-20" width="400" height="14" fill="${p.a}" opacity=".08"${st('--y1:0px;--y2:130px', a('xa-ty', 3.6, 0))}/>`;
  } };

  /* ===== formation: five saucers in a V crossing a moonlit cloud sea, light trails ===== */
  SC.fleet = { anim: true, d: { a: '#ffd36b', b: '#6d8fd6', g1: '#03040b', g2: '#16244a' }, f(p, R, I) {
    const cl = (y, c, op, sz) => { let s = ''; for (let i = 0; i < 16; i++) s += `<ellipse cx="${f(i * 25 + rr(R, -5, 5))}" cy="${f(y + rr(R, -3, 3))}" rx="${f(rr(R, sz, sz * 1.6))}" ry="${f(rr(R, sz * .4, sz * .7))}" fill="${c}"/>`; return `<g opacity="${op}"><g>${s}</g><g transform="translate(400 0)">${s}</g></g>`; };
    let s = `<defs>${saucerDefs(I)}<linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}tr" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="${p.a}" stop-opacity=".7"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient>
      <radialGradient id="${I}mn"><stop offset="0" stop-color="#fff8e6" stop-opacity=".6"/><stop offset="1" stop-color="#fff8e6" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 70, 400, 70, { tw: .12 })}
      <circle cx="350" cy="26" r="26" fill="url(#${I}mn)"/><circle cx="350" cy="26" r="11" fill="#f4ecd8"/><circle cx="346" cy="23" r="2.4" fill="#d9ccae" opacity=".6"/>`;
    s += `<g${st('--dx:-400px', a('xa-pan', 120, 0))}>${cl(84, '#1b2645', 1, 16)}</g>`;
    const V = [[0, 0], [-16, -7], [-16, 7], [-32, -14], [-32, 14]];
    let fl = ''; V.forEach(([x, y], i) => { fl += `<g transform="translate(${x} ${y}) scale(${i ? .78 : .95})"><rect x="-64" y="-1.2" width="56" height="2.4" fill="url(#${I}tr)"/><g${st('--dy:-1.5px', a('xa-bob', 1.6 + i * .2, -i * .3, 'ease-in-out'))}>${saucer(I, p.a, 1)}</g></g>`; });
    s += `<g${st('--x0:-330px;--x1:200px', a('xa-cross', 14, -6, 'linear'))}><g transform="translate(250 40)">${fl}</g></g>`;
    return s + `<g${st('--dx:-400px', a('xa-pan', 70, 0))}>${cl(94, '#0b1226', 1, 20)}</g>`;
  } };

  /* ===== specimen: a DNA double helix turning (two strands + rungs), lab grid ===== */
  SC.dna = { anim: true, d: { a: '#7fe3c2', b: '#ff6db5', g1: '#030812', g2: '#0c1f33' }, f(p, R, I) {
    let s = `${sky(I, p)}<pattern id="${I}hx" width="14" height="24" patternUnits="userSpaceOnUse"><path d="M7 0l7 4v8l-7 4-7-4V4z" fill="none" stroke="${p.a}" stroke-opacity=".07" stroke-width=".6"/></pattern><rect width="400" height="100" fill="url(#${I}hx)"/>`;
    const n = 30, T = 3.2;
    for (let i = 0; i < n; i++) { const x = f(118 + i * 9.6), dl = f(-i * .16);
      s += `<g transform="translate(${x} 50)"><line x1="0" y1="-26" x2="0" y2="26" stroke="url(#${I}sk)" stroke-width="1.4" opacity=".0"/>
        <g${st('--s1:1;--s2:-1', a('xa-sy2', T, dl, 'ease-in-out', 'alternate'))}><line x1="0" y1="-26" x2="0" y2="26" stroke="${p.a}" stroke-opacity=".35" stroke-width="1.2"/><circle cx="0" cy="-26" r="2.6" fill="${p.a}"/><circle cx="0" cy="26" r="2.6" fill="${p.b}"/></g></g>`; }
    return s + `<text x="128" y="12" font-family="monospace" font-size="5" font-weight="700" fill="${p.a}" opacity=".7" letter-spacing=".8">SPECIMEN 0-42 · SEQUENCING</text>`;
  } };

  /* ===== party bass: equalizer bars with a mirror floor and two sweeping stage lights ===== */
  SC.eq = { anim: true, d: { a: '#ff4fd8', b: '#4dd0ff', g1: '#05030c', g2: '#170a2a' }, f(p, R, I) {
    let bars = ''; const n = 34;
    for (let i = 0; i < n; i++) { const x = 112 + i * 8.4, h = rr(R, 14, 52); bars += `<rect x="${f(x)}" y="${f(76 - h)}" width="6" height="${f(h)}" rx="1" fill="url(#${I}eb)"${st('--s1:.12;transform-origin:50% 100%', a('xa-sy', rr(R, .32, .9), -rr(R, 0, 1), 'ease-in-out', 'alternate'))}/>`; }
    return `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}eb" x1="0" y1="24" x2="0" y2="76" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${p.b}"/><stop offset="1" stop-color="${p.a}"/></linearGradient>
      <linearGradient id="${I}bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>
      <path d="M176 -4l6 0 24 90-54 0z" fill="url(#${I}bm)"${st('--r1:-24deg;--r2:20deg;transform-origin:50% 0%', a('xa-sway', 3.4, 0, 'ease-in-out', 'alternate'))}/>
      <path d="M330 -4l6 0 24 90-54 0z" fill="url(#${I}bm)"${st('--r1:22deg;--r2:-26deg;transform-origin:50% 0%', a('xa-sway', 4.1, -1, 'ease-in-out', 'alternate'))}/>
      <g id="${I}bs">${bars}</g><use href="#${I}bs" transform="matrix(1 0 0 -.45 0 110.2)" opacity=".22"/>
      <path d="M100 76.6h300" stroke="#fff" stroke-opacity=".5" stroke-width=".6"/>
      ${stars(R, 24, 400, 40, { tw: .5, c: p.b })}`;
  } };

  /* ===== the vault: brushed steel, a round door with retracting bolts, a turning dial, a gear behind ===== */
  SC.vault = { anim: true, d: { a: '#ffd36b', b: '#9aa4b2', g1: '#1b2027', g2: '#0a0d11' }, f(p, R, I) {
    const cx = 300, cy = 50, r = 40;
    const gear = (x, y, ro, ri, n) => { let d = ''; for (let i = 0; i < n * 2; i++) { const t = i * Math.PI / n, rad = i % 2 ? ri : ro, t2 = (i + 1) * Math.PI / n; d += (i ? 'L' : 'M') + f(x + rad * Math.cos(t)) + ' ' + f(y + rad * Math.sin(t)) + 'L' + f(x + rad * Math.cos(t2)) + ' ' + f(y + rad * Math.sin(t2)); } return d + 'Z'; };
    let s = `<defs><linearGradient id="${I}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <pattern id="${I}br" width="400" height="2" patternUnits="userSpaceOnUse"><rect width="400" height="1" fill="#fff" opacity=".025"/></pattern>
      <radialGradient id="${I}d" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#d7dde5"/><stop offset=".55" stop-color="#7e8894"/><stop offset="1" stop-color="#3b434d"/></radialGradient>
      <linearGradient id="${I}rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef1f5"/><stop offset=".5" stop-color="#5d6672"/><stop offset="1" stop-color="#c7ced6"/></linearGradient>
      <radialGradient id="${I}dl" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#2a3038"/><stop offset="1" stop-color="#0c0f13"/></radialGradient></defs>
      <rect width="400" height="100" fill="url(#${I}w)"/><rect width="400" height="100" fill="url(#${I}br)"/>
      <g opacity=".5"><path d="${gear(372, 14, 22, 18, 14)}" fill="#2a3038" stroke="#4a535e" stroke-width=".8"${st('', a('xa-spin', 16, 0))}/></g><circle cx="372" cy="14" r="6" fill="#151a20"/>
      <path d="${gear(212, 92, 18, 15, 12)}" fill="#20262d" stroke="#3b434d" stroke-width=".8"${st('--r:-360deg', a('xa-spin', 13, 0))}/>
      <circle cx="${cx}" cy="${cy}" r="${r + 7}" fill="#0b0e12" stroke="#2b323b" stroke-width="2"/>`;
    for (let i = 0; i < 12; i++) { const t = i * 30; s += `<g transform="translate(${cx} ${cy}) rotate(${t})"><rect x="${r - 6}" y="-2.6" width="11" height="5.2" rx="1" fill="url(#${I}rim)"${st('--x1:0px;--x2:-6px', a('xa-drift', 6, 0, 'cubic-bezier(.7,0,.3,1)', 'alternate'))}/></g>`; }
    s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${I}rim)"/><circle cx="${cx}" cy="${cy}" r="${r - 4}" fill="url(#${I}d)"/>
      <circle cx="${cx}" cy="${cy}" r="${r - 10}" fill="none" stroke="#5d6672" stroke-width=".8"/>
      <g${st('--r1:-30deg;--r2:200deg', a('xa-sway', 7, 0, 'cubic-bezier(.6,0,.3,1)', 'alternate'))}><circle cx="${cx}" cy="${cy}" r="${r - 12}" fill="none"/>${[0, 120, 240].map(t => `<g transform="translate(${cx} ${cy}) rotate(${t})"><rect x="9" y="-1.8" width="${r - 22}" height="3.6" rx="1.8" fill="url(#${I}rim)"/><circle cx="${r - 12}" cy="0" r="3" fill="url(#${I}rim)"/></g>`).join('')}</g>
      <g${st('--r1:0deg;--r2:-280deg', a('xa-sway', 5, -1, 'cubic-bezier(.5,0,.5,1)', 'alternate'))}><circle cx="${cx}" cy="${cy}" r="11" fill="url(#${I}dl)" stroke="${p.a}" stroke-width=".8"/>${Array.from({ length: 24 }, (_, i) => `<line x1="${cx}" y1="${cy - 10}" x2="${cx}" y2="${cy - (i % 6 ? 8.6 : 7.4)}" stroke="#cfd4db" stroke-width=".5" transform="rotate(${i * 15} ${cx} ${cy})"/>`).join('')}</g>
      <path d="M${cx} ${cy - 14}l-1.6-3h3.2z" fill="${p.a}"/><circle cx="${cx}" cy="${cy}" r="3" fill="#cfd4db"/>
      <rect x="${cx - r - 14}" y="${cy - 12}" width="8" height="24" rx="2" fill="url(#${I}rim)"/>
      <circle cx="232" cy="18" r="2.4" fill="#ff4d6d"${st('--o:.15', a('xa-blink', 1.6, 0, 'steps(1)'))}/>
      <text x="150" y="40" font-family="monospace" font-size="12" font-weight="900" fill="#cfd4db" opacity=".18" letter-spacing="2">VAULT 7</text>
      <text x="150" y="52" font-family="monospace" font-size="4.6" font-weight="700" fill="${p.a}" opacity=".7" letter-spacing="1">TIME LOCK · ENGAGED</text>`;
    return s;
  } };

  /* ===== Area 51 hangar: arches in perspective, sweeping beams, a saucer under a tarp, hazard floor, warning lights ===== */
  SC.hangar = { anim: true, d: { a: '#ffb347', b: '#fff3d6', g1: '#0e0b07', g2: '#2b2014' }, f(p, R, I) {
    const vx = 270, vy = 44;
    let s = `${sky(I, p)}<defs><linearGradient id="${I}bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.b}" stop-opacity=".5"/><stop offset="1" stop-color="${p.b}" stop-opacity="0"/></linearGradient>
      <pattern id="${I}hz" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="#ffcf4a"/><rect x="5" width="5" height="10" fill="#151515"/></pattern>
      <linearGradient id="${I}tp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f5a4c"/><stop offset="1" stop-color="#2a2720"/></linearGradient></defs>`;
    for (let k = 0; k < 7; k++) { const t = Math.pow(.72, k), w = 230 * t, h = 92 * t, x = vx - w, y = vy + 56 * t;
      s += `<path d="M${f(vx - w)} ${f(vy + 56 * t)}Q${f(vx - w)} ${f(vy - h * .7)} ${vx} ${f(vy - h * .75)}Q${f(vx + w)} ${f(vy - h * .7)} ${f(vx + w)} ${f(vy + 56 * t)}" fill="none" stroke="#6b5a3e" stroke-opacity="${f(.85 - k * .1)}" stroke-width="${f(2.6 * t + .4)}"/>`; void x; void y; }
    s += `<text x="${vx}" y="${vy + 6}" font-family="monospace" font-size="20" font-weight="900" text-anchor="middle" fill="${p.a}" opacity=".16">51</text>
      <path d="M0 100L${vx - 20} ${vy + 10}L${vx + 20} ${vy + 10}L400 100Z" fill="#17130d"/>
      <path d="M40 100L${vx - 12} ${vy + 12}L${vx - 9} ${vy + 12}L70 100zM330 100L${vx + 9} ${vy + 12}L${vx + 12} ${vy + 12}L360 100z" fill="url(#${I}hz)" opacity=".75"/>
      <path d="M${vx - 34} 78Q${vx - 30} 58 ${vx} 56Q${vx + 30} 58 ${vx + 34} 78Q${vx} 84 ${vx - 34} 78Z" fill="url(#${I}tp)"/>
      <path d="M${vx - 20} 60Q${vx - 14} 70 ${vx - 18} 80M${vx + 6} 57Q${vx + 10} 68 ${vx + 4} 82M${vx + 22} 62Q${vx + 18} 70 ${vx + 24} 79" fill="none" stroke="#1c1a15" stroke-width="1"/>
      <path d="M${vx - 46} 79Q${vx} 86 ${vx + 46} 79" fill="none" stroke="#8c8370" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="${vx + 40}" y="70" width="14" height="12" fill="#3b3326" stroke="#1a160f"/><path d="M${vx + 40} 76h14" stroke="#1a160f" stroke-width=".6"/><text x="${vx + 47}" y="74.4" font-size="2.6" font-family="monospace" text-anchor="middle" fill="#ffcf4a">TOP SECRET</text>`;
    s += `<path d="M150 -6l6 0 30 110-66 0z" fill="url(#${I}bm)"${st('--r1:-26deg;--r2:14deg;transform-origin:50% 0%', a('xa-sway', 5, 0, 'ease-in-out', 'alternate'))}/><path d="M384 -6l6 0 30 110-66 0z" fill="url(#${I}bm)"${st('--r1:22deg;--r2:-18deg;transform-origin:50% 0%', a('xa-sway', 6.2, -2, 'ease-in-out', 'alternate'))}/>`;
    [[160, 30], [380, 30], [214, 48], [326, 48]].forEach(([x, y], i) => { s += `<circle cx="${x}" cy="${y}" r="5" fill="${p.a}" opacity=".25"${st('--o:0', a('xa-blink', 1.2, -i * .3, 'steps(1)'))}/><circle cx="${x}" cy="${y}" r="1.6" fill="${p.a}"${st('--o:.2', a('xa-blink', 1.2, -i * .3, 'steps(1)'))}/>`; });
    return s;
  } };

  /* ===== embers / fireflies over a treeline ===== */
  const trees = (R, y, c, n) => { let d = ''; for (let i = 0; i < n; i++) { const x = i * (420 / n) + rr(R, -4, 4), h = rr(R, 14, 30), w = h * .32; d += `M${f(x)} ${y}l${f(w)} 0l${f(-w * .4)} ${f(-h * .3)}l${f(w * .25)} 0l${f(-w * .45)} ${f(-h * .35)}l${f(w * .2)} 0L${f(x)} ${f(y - h)}l${f(-w * .4)} ${f(h * .35)}l${f(w * .2)} 0l${f(-w * .45)} ${f(h * .35)}l${f(w * .25)} 0z`; } return `<path d="${d}M0 ${y}h420v${100 - y}H0z" fill="${c}"/>`; };
  SC.embers = { anim: true, d: { a: '#ffb347', b: '#ff5a2a', g1: '#07050a', g2: '#2a1008' }, f(p, R, I) {
    let s = `${sky(I, p)}<defs><radialGradient id="${I}fr" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="${p.b}" stop-opacity=".6"/><stop offset="1" stop-color="${p.b}" stop-opacity="0"/></radialGradient></defs>
      ${stars(R, 30, 400, 40)}<ellipse cx="280" cy="100" rx="160" ry="44" fill="url(#${I}fr)"${st('--o1:.65;--o2:1', a('xa-fade', .9, 0, 'ease-in-out', 'alternate'))}/>${trees(R, 92, '#0c0705', 22)}`;
    for (let i = 0; i < 30; i++) { const x = f(rr(R, 150, 400)), y = f(rr(R, 20, 96)), dur = rr(R, 2.4, 5.5), c = pick(R, [p.a, p.a, p.b, '#ffe9a6']), dx = f(rr(R, -30, 30));
      s += `<g transform="translate(${x} ${y})"><circle r="${f(rr(R, .6, 1.5))}" fill="${c}"${st(`--dx:${dx}px;--dy:${f(-y - 6)}px`, a('xa-rise', dur, -rr(R, 0, dur), 'ease-out'))}/></g>`; }
    return s;
  } };
  SC.fireflies = { anim: true, d: { a: '#d8ff6a', b: '#7fe3c2', g1: '#020806', g2: '#0b2418' }, f(p, R, I) {
    let s = `${sky(I, p)}${stars(R, 50, 400, 55, { tw: .2 })}<circle cx="356" cy="18" r="7" fill="#f2f6e6" opacity=".85"/>${trees(R, 80, '#04110a', 18)}<rect y="88" width="400" height="12" fill="#020805"/>`;
    for (let i = 0; i < 26; i++) { const x = f(rr(R, 130, 396)), y = f(rr(R, 30, 92));
      s += `<g transform="translate(${x} ${y})"><g${st(`--x1:${f(rr(R, -10, 0))}px;--x2:${f(rr(R, 0, 10))}px`, a('xa-drift', rr(R, 3, 6), -rr(R, 0, 6), 'ease-in-out', 'alternate'))}><circle r="4" fill="${p.a}" opacity=".25"${st('--o:0', a('xa-blink', rr(R, 1.4, 3), -rr(R, 0, 3), 'ease-in-out'))}/><circle r="1.1" fill="#fbffe0"${st('--o:.1', a('xa-blink', rr(R, 1.4, 3), -rr(R, 0, 3), 'ease-in-out'))}/></g></g>`; }
    return s;
  } };

  /* ===== flashpoint: the neuralyzer fires — lens charge, white burst, flare streak with ghosts, three witnesses ===== */
  SC.flash = { anim: true, d: { a: '#bff3ff', b: '#7fe3c2', g1: '#020305', g2: '#0d1218' }, f(p, R, I) {
    const lx = 268, ly = 44, T = 3.6, dl = -3.1;
    const head = (x, s) => `<g transform="translate(${x} 100) scale(${s})" fill="#05070a"><path d="M-14 0v-10q0-9 10-10h8q10 1 10 10v10z"/><circle cx="0" cy="-28" r="8"/></g>`;
    return `${sky(I, p)}<defs><radialGradient id="${I}bu"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="${p.a}" stop-opacity=".75"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${I}rm" cx=".67" cy=".44" r=".55"><stop offset="0" stop-color="${p.a}" stop-opacity=".22"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${I}ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".45" stop-color="#8e99a6"/><stop offset=".55" stop-color="#5d6672"/><stop offset="1" stop-color="#c9d0d8"/></linearGradient>
      <linearGradient id="${I}st" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <rect width="400" height="100" fill="url(#${I}rm)"/>${stars(R, 24, 400, 100, { r1: .5 })}
      <rect width="400" height="100" fill="#fff" opacity="0"${st('--o:.85', a('xa-pop', T, dl, 'ease-out'))}/>
      <g transform="translate(${lx} ${ly})">
        <circle r="18" fill="url(#${I}bu)" opacity=".55"${st('--s1:.8;--s2:1.25', a('xa-sc', .45, 0, 'ease-in-out', 'alternate'))}/>
        <circle r="60" fill="url(#${I}bu)" opacity="0"${st('--s0:.1;--s:3.2;--o:1', a('xa-pop', T, dl, 'ease-out'))}/>
        <rect x="-190" y="-.9" width="380" height="1.8" fill="url(#${I}st)" opacity=".45"${st('', a('xa-flash', T, dl))}/><rect x="-.9" y="-60" width="1.8" height="120" fill="url(#${I}st)" opacity=".3" transform="rotate(90) scale(1 .5) rotate(-90)"${st('', a('xa-flash', T, dl))}/>
        ${[[-56, 4], [-104, 2.6], [-148, 6], [44, 3]].map(([x, r], i) => `<circle cx="${x}" cy="0" r="${r}" fill="none" stroke="${i % 2 ? p.b : p.a}" stroke-width=".9" opacity=".45"${st('', a('xa-flash', T, dl))}/>`).join('')}
      </g>
      <g transform="translate(${lx} ${ly}) scale(1.35)"><rect x="2" y="-5" width="70" height="10" rx="4" fill="url(#${I}ch)"/><rect x="2" y="-6.2" width="9" height="12.4" rx="2" fill="url(#${I}ch)" stroke="#3b434d" stroke-width=".4"/>
        <circle cx="2.5" cy="0" r="3.4" fill="#0a1a20" stroke="#cfe8ef" stroke-width=".6"/><circle cx="2" cy="-.8" r="1.2" fill="#fff"/>
        <rect x="26" y="-6.6" width="5" height="2.2" rx="1" fill="#e5484d"/><path d="M40-5v10M48-5v10" stroke="#3b434d" stroke-width=".6"/><rect x="58" y="-5" width="14" height="10" rx="4" fill="#20262d"/></g>
      ${head(150, .9)}${head(186, 1.05)}${head(222, .85)}
      <text x="150" y="16" font-family="monospace" font-size="5" font-weight="700" fill="${p.b}" opacity=".8" letter-spacing="1">LOOK HERE ·</text>`;
  } };

  /* ===== supernova: core, rotating rays, shockwaves, debris ===== */
  SC.nova = { anim: true, d: { a: '#ffd36b', b: '#ff5a3c', g1: '#0b0204', g2: '#3a0b10' }, f(p, R, I) {
    const cx = 292, cy = 50;
    let s = `<defs><radialGradient id="${I}bg" cx=".73" cy=".5" r=".75"><stop offset="0" stop-color="${p.g2}"/><stop offset="1" stop-color="${p.g1}"/></radialGradient>
      <radialGradient id="${I}co"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#fff4c9"/><stop offset=".55" stop-color="${p.a}" stop-opacity=".7"/><stop offset="1" stop-color="${p.b}" stop-opacity="0"/></radialGradient>
      <linearGradient id="${I}ry" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.a}" stop-opacity=".7"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient></defs>
      <rect width="400" height="100" fill="url(#${I}bg)"/>${stars(R, 60, 400, 100, { tw: .1 })}
      <ellipse cx="${cx - 30}" cy="${cy + 12}" rx="120" ry="30" fill="${p.b}" opacity=".12"/>`;
    let rays = `<circle cx="${cx}" cy="${cy}" r="140" fill="none"/>`; for (let i = 0; i < 18; i++) { const t = i * 20 + rr(R, -5, 5), L = rr(R, 60, 140), w = rr(R, 1.5, 4); rays += `<path d="M${cx} ${f(cy - w)}L${f(cx + L)} ${cy}L${cx} ${f(cy + w)}Z" fill="url(#${I}ry)" transform="rotate(${f(t)} ${cx} ${cy})" opacity="${f(rr(R, .3, .8))}"/>`; }
    s += `<g${st('', a('xa-spin', 60, 0))}>${rays}</g>`;
    for (let k = 0; k < 3; k++) s += `<g transform="translate(${cx} ${cy})"><circle r="18" fill="none" stroke="${k % 2 ? p.b : p.a}" stroke-width="1.4"${st('--s0:.3;--s:4.5;--o:.8', a('xa-burst', 3.6, -k * 1.2, 'ease-out'))}/></g>`;
    for (let i = 0; i < 24; i++) { const t = R() * Math.PI * 2, d = rr(R, 40, 130); s += `<g transform="translate(${cx} ${cy})"><circle r="${f(rr(R, .5, 1.4))}" fill="${pick(R, ['#fff', p.a, p.b])}"${st(`--dx:${f(Math.cos(t) * d)}px;--dy:${f(Math.sin(t) * d * .6)}px`, a('xa-rise', rr(R, 2, 4), -rr(R, 0, 4), 'ease-out'))}/></g>`; }
    return s + `<circle cx="${cx}" cy="${cy}" r="30" fill="url(#${I}co)"${st('--s1:.9;--s2:1.12', a('xa-sc', 1.1, 0, 'ease-in-out', 'alternate'))}/>`;
  } };

  /* ===== event horizon: accretion disk with orbiting hot spots, photon ring, lensed arc, stars falling in ===== */
  SC.hole = { anim: true, d: { a: '#ffb36b', b: '#b48cff', g1: '#000000', g2: '#140822' }, f(p, R, I) {
    const cx = 290, cy = 50, rh = 15;
    let s = `<defs><radialGradient id="${I}bg" cx=".72" cy=".5" r=".7"><stop offset="0" stop-color="${p.g2}"/><stop offset="1" stop-color="${p.g1}"/></radialGradient>
      <linearGradient id="${I}dk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.b}" stop-opacity="0"/><stop offset=".3" stop-color="${p.a}"/><stop offset=".5" stop-color="#fff6e0"/><stop offset=".7" stop-color="${p.a}"/><stop offset="1" stop-color="${p.b}" stop-opacity="0"/></linearGradient>
      <radialGradient id="${I}gl"><stop offset=".3" stop-color="${p.a}" stop-opacity=".35"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
      <clipPath id="${I}tp"><rect x="0" y="0" width="400" height="${cy}"/></clipPath><clipPath id="${I}bt"><rect x="0" y="${cy}" width="400" height="${100 - cy}"/></clipPath></defs>
      <rect width="400" height="100" fill="url(#${I}bg)"/>${stars(R, 80, 400, 100, { tw: .08 })}
      <circle cx="${cx}" cy="${cy}" r="52" fill="url(#${I}gl)"/>`;
    for (let i = 0; i < 10; i++) { const r0 = rr(R, 40, 80), t0 = rr(R, 0, 360); s += `<g transform="translate(${cx} ${cy}) rotate(${f(t0)})"><g${st('--r:-360deg', a('xa-spin', rr(R, 5, 10), -rr(R, 0, 10)))}><circle r="${f(r0)}" fill="none"/><circle cx="${f(r0)}" cy="0" r=".8" fill="#fff"${st('--s0:1;--s:.1;--o:1', a('xa-burst', rr(R, 3, 6), -rr(R, 0, 6), 'ease-in'))}/></g></g>`; }
    const disk = (clip) => `<g clip-path="url(#${I}${clip})"><ellipse cx="${cx}" cy="${cy}" rx="76" ry="13" fill="none" stroke="url(#${I}dk)" stroke-width="5"/><ellipse cx="${cx}" cy="${cy}" rx="76" ry="13" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="14 30 6 40" opacity=".7"${st('--do:-180', a('xa-dash', 3, 0))}/><ellipse cx="${cx}" cy="${cy}" rx="58" ry="9" fill="none" stroke="${p.a}" stroke-width="2" opacity=".55" stroke-dasharray="8 22"${st('--do:-150', a('xa-dash', 2.2, 0))}/></g>`;
    s += disk('tp') + `<path d="M${cx - 26} ${cy}A26 24 0 0 1 ${cx + 26} ${cy}" fill="none" stroke="${p.a}" stroke-width="3" opacity=".85"/><path d="M${cx - 26} ${cy}A26 24 0 0 1 ${cx + 26} ${cy}" fill="none" stroke="#fff" stroke-width=".8"/>`
      + `<circle cx="${cx}" cy="${cy}" r="${rh + 1.6}" fill="none" stroke="#fff3d6" stroke-width="1.2"/><circle cx="${cx}" cy="${cy}" r="${rh}" fill="#000"/>` + disk('bt')
      + `<path d="M${cx - 22} ${cy + 3}A22 8 0 0 0 ${cx + 22} ${cy + 3}" fill="none" stroke="${p.a}" stroke-width="1" opacity=".6"/>`;
    return s;
  } };

  /* ===== nebula: layered clouds drifting, parallax stars, flaring stars ===== */
  SC.nebula = { anim: true, d: { a: '#c77dff', b: '#4dd0ff', c: '#ff5fa2', g1: '#04020c', g2: '#170a35' }, f(p, R, I) {
    let s = `<defs>${[['a', p.a], ['b', p.b], ['c', p.c]].map(([k, c]) => `<radialGradient id="${I}${k}"><stop offset="0" stop-color="${c}" stop-opacity=".6"/><stop offset=".5" stop-color="${c}" stop-opacity=".18"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('')}
      <radialGradient id="${I}dk"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>${sky(I, p)}${stars(R, 110, 400, 100, { r1: .5 })}`;
    [['a', 270, 40, 110, 40, 14], ['b', 340, 66, 90, 34, 18], ['c', 210, 62, 80, 26, 11], ['a', 380, 20, 60, 30, 16], ['b', 160, 28, 70, 24, 20]].forEach(([k, x, y, rx, ry, d], i) => {
      s += `<g${st(`--x1:${-8 - i}px;--x2:${8 + i}px`, a('xa-drift', d, -i * 3, 'ease-in-out', 'alternate'))}><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${I}${k})" transform="rotate(${-12 + i * 7} ${x} ${y})"/></g>`; });
    s += `<ellipse cx="300" cy="52" rx="40" ry="8" fill="url(#${I}dk)" transform="rotate(-14 300 52)"/>`;
    s += `<g${st('--dx:-400px', a('xa-pan', 160, 0))}>${(() => { const t = stars(R, 26, 400, 100, { r0: .6, r1: 1.1, c: '#fff' }); return `<g>${t}</g><g transform="translate(400 0)">${t}</g>`; })()}</g>`;
    [[300, 36, 4.5], [236, 70, 3], [360, 74, 3.6], [180, 20, 2.6]].forEach(([x, y, z], i) => { s += flare(x, y, z, '#fff', a('xa-sc', 1.8 + i * .4, -i * .5, 'ease-in-out', 'alternate')) + `<circle cx="${x}" cy="${y}" r="${f(z * .35)}" fill="#fff"/>`; });
    return s;
  } };

  /* ===== control room: a wall of monitors (waveform, sweep, bars, map, terminal) and two agents at the desk ===== */
  SC.control = { anim: true, d: { a: '#5ef2ff', b: '#7fe3c2', g1: '#06121a', g2: '#0c2633' }, f(p, R, I) {
    const mon = (x, y, w, h, k) => { const id = `${I}c${k}`; let in_ = '';
      if (k % 6 === 0) { let d = 'M0 ' + h / 2; for (let i = 0; i <= w * 2; i += 2) d += `L${i} ${f(h / 2 + Math.sin(i / 3) * h * .3 * Math.sin(i / 17))}`; in_ = `<g${st(`--dx:-${w}px`, a('xa-pan', 2, 0))}><path d="${d}" fill="none" stroke="${p.a}" stroke-width=".8"/></g>`; }
      else if (k % 6 === 1) in_ = `<circle cx="${w / 2}" cy="${h / 2}" r="${h * .42}" fill="none" stroke="${p.b}" stroke-width=".5"/><g${st('', a('xa-spin', 3, -k))}><circle cx="${w / 2}" cy="${h / 2}" r="${h * .42}" fill="none"/><path d="M${w / 2} ${h / 2}l${h * .42} 0" stroke="${p.b}" stroke-width=".9"/></g>`;
      else if (k % 6 === 2) in_ = Array.from({ length: 6 }, (_, i) => `<rect x="${2 + i * (w - 4) / 6}" y="2" width="${f((w - 4) / 6 - 1.2)}" height="${h - 4}" fill="${p.a}" opacity=".8"${st('--s1:.2;transform-origin:50% 100%', a('xa-sy', rr(R, .5, 1.2), -rr(R, 0, 1), 'ease-in-out', 'alternate'))}/>`).join('');
      else if (k % 6 === 3) in_ = Array.from({ length: 14 }, () => `<circle cx="${f(rr(R, 2, w - 2))}" cy="${f(rr(R, 2, h - 2))}" r=".7" fill="${p.b}"/>`).join('') + `<circle cx="${f(w * .6)}" cy="${f(h * .4)}" r="1.4" fill="#ff4d6d"${st('--o:.1', a('xa-blink', .9, 0, 'steps(1)'))}/>`;
      else if (k % 6 === 4) in_ = Array.from({ length: Math.floor(h / 3.2) }, (_, i) => `<rect x="2" y="${2 + i * 3.2}" width="${f(rr(R, w * .3, w - 4))}" height="1.3" fill="${p.a}" opacity=".7"/>`).join('') + `<rect x="${w - 6}" y="${h - 4}" width="2.4" height="1.6" fill="#fff"${st('--o:0', a('xa-blink', 1, 0, 'steps(1)'))}/>`;
      else in_ = `<rect width="${w}" height="${h}" fill="${p.a}" opacity=".08"/><text x="${w / 2}" y="${h / 2 + 1.6}" font-size="4.4" font-family="monospace" font-weight="700" text-anchor="middle" fill="${p.a}"${st('--o:.2', a('xa-blink', 1.6, -k * .2, 'steps(1)'))}>LIVE</text>`;
      return `<clipPath id="${id}"><rect width="${w}" height="${h}"/></clipPath><g transform="translate(${x} ${y})"><rect x="-1.6" y="-1.6" width="${w + 3.2}" height="${h + 3.2}" rx="1" fill="#0a0f14" stroke="#2a3540" stroke-width=".6"/><rect width="${w}" height="${h}" fill="#031a20"/><g clip-path="url(#${id})">${in_}</g><rect width="${w}" height="${h * .45}" fill="#fff" opacity=".04"/></g>`; };
    let s = `${sky(I, p)}<rect y="74" width="400" height="26" fill="#05090d"/>`; let k = 0;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) s += mon(140 + c * 43, 8 + r * 31, 38, 26, (c + r * 3) % 6 + 6 * r), k++;
    s += `<rect x="120" y="72" width="290" height="5" fill="#141c24"/><rect x="120" y="72" width="290" height="1" fill="${p.a}" opacity=".35"/>
      <g fill="#020406"><path d="M222 100v-12q0-8 9-9h2q-5-3-5-8a7 7 0 0 1 14 0q0 5-5 8h2q9 1 9 9v12z"/><path d="M318 100v-12q0-8 9-9h2q-5-3-5-8a7 7 0 0 1 14 0q0 5-5 8h2q9 1 9 9v12z"/></g>
      <path d="M233 80l2 6 2-6M329 80l2 6 2-6" stroke="#e8eaee" stroke-width=".8" fill="none"/><path d="M234.2 80.4l.8 4 .8-4z" fill="#c0392b"/>`;
    return s;
  } };
  /* ===== redacted file: typed lines, black bars sliding in, a stamp slamming down ===== */
  SC.redacted = { anim: true, d: { a: '#ff4d6d', b: '#efe8d8', g1: '#050506', g2: '#151518' }, f(p, R, I) {
    let s = `${sky(I, p)}<defs><linearGradient id="${I}pp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.b}"/><stop offset="1" stop-color="#cfc6b2"/></linearGradient></defs>
      <g transform="rotate(-3 270 50)"><rect x="152" y="6" width="236" height="104" fill="#000" opacity=".5" transform="translate(3 3)"/><rect x="152" y="6" width="236" height="104" fill="url(#${I}pp)"/>
      <text x="164" y="19" font-family="monospace" font-size="6" font-weight="900" fill="#2a2620" letter-spacing="1">FILE 0-51 · EYES ONLY</text><rect x="164" y="22" width="212" height=".6" fill="#2a2620" opacity=".6"/>`;
    for (let i = 0; i < 9; i++) { const y = 30 + i * 7.4; let x = 164; while (x < 372) { const w = Math.min(rr(R, 8, 30), 376 - x); s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="2.2" fill="#5a5448" opacity=".7"/>`; if (R() < .28 && w > 12) s += `<rect x="${f(x - 1)}" y="${f(y - 1.4)}" width="${f(w + 2)}" height="5" fill="#0b0b0c"${st('--s1:0;transform-origin:0% 50%', a('xa-redact', 6, -rr(R, 0, 1.2) - i * .25, 'cubic-bezier(.7,0,.3,1)'))}/>`; x += w + rr(R, 3, 6); } }
    s += `<g transform="translate(320 66) rotate(-14)"><g${st('', a('xa-stamp', 6, -.2, 'cubic-bezier(.2,.9,.3,1.3)'))}><rect x="-38" y="-10" width="76" height="20" rx="2" fill="none" stroke="${p.a}" stroke-width="2.4" opacity=".9"/><text x="0" y="4.6" font-family="monospace" font-size="12" font-weight="900" text-anchor="middle" fill="${p.a}" letter-spacing="1.6" opacity=".9">CLASSIFIED</text></g></g>
      <path d="M362 2v18q0 5 4 5t4-5V5q0-3-2.5-3T365 5v14" fill="none" stroke="#c9ced6" stroke-width="1.4" stroke-linecap="round"/></g>`;
    return s;
  } };

  /* ===== kraft folder (static): tab, label, paper clip, a coffee ring, a stamp ===== */
  SC.kraft = { anim: false, d: { a: '#c0392b', b: '#2a1d10', g1: '#5c4630', g2: '#8a6a45' }, f(p, R, I) {
    let s = `${sky(I, p)}<defs><pattern id="${I}fb" width="40" height="40" patternUnits="userSpaceOnUse">${Array.from({ length: 22 }, () => `<path d="M${f(rr(R, 0, 40))} ${f(rr(R, 0, 40))}l${f(rr(R, -4, 4))} ${f(rr(R, -1, 1))}" stroke="${pick(R, ['#3a2a18', '#b08a5a'])}" stroke-width=".5" opacity=".5"/>`).join('')}</pattern></defs>
      <rect width="400" height="100" fill="url(#${I}fb)"/><path d="M0 14H250l8-10h120l8 10H400" fill="none" stroke="${p.b}" stroke-opacity=".35" stroke-width="1"/>
      <rect x="0" y="14" width="400" height="1" fill="#fff" opacity=".12"/>
      <rect x="276" y="22" width="92" height="22" rx="1" fill="#efe6d0" transform="rotate(-1.5 322 33)"/><text x="282" y="31" font-family="monospace" font-size="5.2" fill="#3a2a18" transform="rotate(-1.5 322 33)">CASE No. 0-51</text><text x="282" y="40" font-family="monospace" font-size="5.2" fill="#3a2a18" opacity=".75" transform="rotate(-1.5 322 33)">AGENT: ______</text>
      <g transform="translate(230 70) rotate(-8)" opacity=".8"><rect x="-44" y="-9" width="88" height="18" rx="2" fill="none" stroke="${p.a}" stroke-width="1.8"/><text x="0" y="4" font-family="monospace" font-size="9.5" font-weight="900" text-anchor="middle" fill="${p.a}" letter-spacing="1.2">CONFIDENTIAL</text></g>
      <circle cx="356" cy="72" r="15" fill="none" stroke="#3a2412" stroke-width="2.6" opacity=".35" stroke-dasharray="70 8 10 6"/><circle cx="356" cy="72" r="13.4" fill="none" stroke="#3a2412" stroke-width=".8" opacity=".25"/>
      <path d="M162 0v26q0 6 5 6t5-6V6q0-4-3-4t-3 4v18" fill="none" stroke="#c9ced6" stroke-width="1.6" stroke-linecap="round"/>`;
    return s;
  } };

  /* ===== fingerprint on black ink (static) ===== */
  SC.print = { anim: false, d: { a: '#9aa4b2', b: '#7fe3c2', g1: '#030406', g2: '#0e131a' }, f(p, R, I) {
    let s = sky(I, p), d = '';
    for (let k = 0; k < 14; k++) { const r0 = 2.4 + k * 2.3; let path = ''; const n = 60, gap = R() < .5 ? rr(R, .2, .9) : 0;
      for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2 * (1 - gap * .12) + 1.2 + k * .2, w = 1 + .1 * Math.sin(t * 3 + k) + .04 * Math.sin(t * 7), rx = r0 * 1.05 * w, ry = r0 * 1.22 * w;
        path += (i ? 'L' : 'M') + f(300 + rx * Math.cos(t)) + ' ' + f(50 + ry * Math.sin(t) - (k > 9 ? (k - 9) * 1.2 * Math.max(0, -Math.sin(t)) : 0)); }
      d += path; }
    s += `<path d="${d}" fill="none" stroke="${p.a}" stroke-width="1.05" opacity=".45" stroke-linecap="round"/>
      <path d="M250 50h18M334 50h22M300 6v8M300 88v10" stroke="${p.b}" stroke-width=".7" opacity=".7"/><circle cx="300" cy="52" r="46" fill="none" stroke="${p.b}" stroke-opacity=".35" stroke-width=".6" stroke-dasharray="2 3"/>
      <text x="150" y="30" font-family="monospace" font-size="5" font-weight="700" fill="${p.b}" opacity=".7" letter-spacing="1">SUBJECT 0-04</text><text x="150" y="39" font-family="monospace" font-size="4.4" fill="${p.a}" opacity=".6" letter-spacing=".8">NO MATCH · RECORD ERASED</text>`;
    return s;
  } };

  /* ===== concrete wall (static): texture, cracks, bolts, a sprayed stencil ===== */
  SC.concrete = { anim: false, d: { a: '#c9ced6', b: '#ffcf4a', g1: '#2a2f35', g2: '#454c55' }, f(p, R, I) {
    let s = `${sky(I, p)}<defs><pattern id="${I}tx" width="30" height="30" patternUnits="userSpaceOnUse">${Array.from({ length: 30 }, () => `<circle cx="${f(rr(R, 0, 30))}" cy="${f(rr(R, 0, 30))}" r="${f(rr(R, .2, .9))}" fill="${pick(R, ['#000', '#fff'])}" opacity="${f(rr(R, .05, .18))}"/>`).join('')}</pattern></defs><rect width="400" height="100" fill="url(#${I}tx)"/>
      <path d="M0 50H400M140 0V50M270 50V100" stroke="#000" stroke-opacity=".28" stroke-width="1.2"/><path d="M0 51H400" stroke="#fff" stroke-opacity=".06"/>`;
    const crack = (x, y) => { let d = `M${x} ${y}`; for (let i = 0; i < 7; i++) { x += rr(R, 3, 9); y += rr(R, -6, 6); d += `L${f(x)} ${f(y)}`; } return d; };
    s += `<path d="${crack(200, 18)}${crack(330, 70)}${crack(250, 40)}" fill="none" stroke="#0b0d10" stroke-width=".9" opacity=".7"/>`;
    [[146, 6], [264, 6], [146, 44], [264, 44], [276, 56], [394, 56], [276, 94], [394, 94]].forEach(([x, y]) => { s += `<circle cx="${x}" cy="${y}" r="2.2" fill="#6b737d"/><circle cx="${x - .6}" cy="${y - .6}" r=".8" fill="#c9ced6" opacity=".6"/>`; });
    s += `<text x="334" y="40" font-family="monospace" font-size="26" font-weight="900" text-anchor="middle" fill="${p.a}" opacity=".22" letter-spacing="3">B.I.B</text>
      <g transform="translate(206 74)"><rect x="-56" y="-8" width="112" height="16" fill="${p.b}" opacity=".18"/><text x="0" y="3.4" font-family="monospace" font-size="8" font-weight="900" text-anchor="middle" fill="${p.b}" opacity=".6" letter-spacing="2">LEVEL −4</text></g>`;
    return s;
  } };

  /* ===== cold coffee: a cup from above on a dark wood desk, rings, a slow steam curl ===== */
  SC.coffee = { anim: true, d: { a: '#d9b38c', b: '#3b2414', g1: '#1a120d', g2: '#2e2017' }, f(p, R, I) {
    let s = `${sky(I, p)}<defs><pattern id="${I}wd" width="400" height="9" patternUnits="userSpaceOnUse"><path d="M0 2Q100 0 200 3T400 2" stroke="#000" stroke-opacity=".22" fill="none"/><path d="M0 6Q120 8 240 5T400 7" stroke="#fff" stroke-opacity=".04" fill="none"/></pattern>
      <radialGradient id="${I}cf" cx=".45" cy=".42" r=".6"><stop offset="0" stop-color="#7a4a26"/><stop offset=".7" stop-color="#3b2010"/><stop offset="1" stop-color="#1c0e06"/></radialGradient>
      <radialGradient id="${I}cr" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fbf8f2"/><stop offset="1" stop-color="#bdb6aa"/></radialGradient></defs><rect width="400" height="100" fill="url(#${I}wd)"/>
      <circle cx="210" cy="30" r="13" fill="none" stroke="#5a3a20" stroke-width="2" opacity=".35" stroke-dasharray="50 10"/><circle cx="380" cy="86" r="16" fill="none" stroke="#5a3a20" stroke-width="2.4" opacity=".3"/>
      <ellipse cx="303" cy="54" rx="34" ry="34" fill="#000" opacity=".3"/><circle cx="300" cy="50" r="33" fill="url(#${I}cr)"/><circle cx="300" cy="50" r="27" fill="#e9e3d8"/><circle cx="300" cy="50" r="21" fill="#fff"/><circle cx="300" cy="50" r="18.5" fill="url(#${I}cf)"/>
      <path d="M290 46q6-5 12 0t-2 8q-6 3-9-2" fill="none" stroke="#c99a6a" stroke-width="1.2" opacity=".6"/><path d="M321 50h13q4 0 4 4t-4 4h-13" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="238" y="66" width="26" height="4" rx="2" fill="#b0b6be" transform="rotate(-24 250 68)"/>`;
    [0, 1].forEach(k => { s += `<path d="M${296 + k * 7} 40q-6-8 0-14t0-14" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".3"${st('--y1:4px;--y2:-6px', a('xa-steam', 3.2, -k * 1.6, 'ease-in-out'))}/>`; });
    return s;
  } };

  /* ===== night shift (static): crescent moon, rolling hills, a water tower, stars ===== */
  SC.night = { anim: false, d: { a: '#f2e7c9', b: '#16243a', g1: '#05080f', g2: '#16263c' }, f(p, R, I) {
    return `${sky(I, p)}${stars(R, 90, 400, 70)}<defs><mask id="${I}cm"><circle cx="330" cy="26" r="11" fill="#fff"/><circle cx="335" cy="22" r="10" fill="#000"/></mask></defs>
      <circle cx="330" cy="26" r="11" fill="${p.a}" mask="url(#${I}cm)"/><circle cx="330" cy="26" r="20" fill="${p.a}" opacity=".06"/>
      <path d="M0 80Q70 62 150 74T300 70T400 72V100H0z" fill="${p.b}"/><path d="M0 90Q90 78 190 86T400 84V100H0z" fill="#070b12"/>
      <g fill="#070b12"><path d="M262 76l2-10h8l2 10M264 72h8"/><rect x="259" y="58" width="18" height="9" rx="2"/><path d="M259 58q9-6 18 0z"/><rect x="266.5" y="52" width="1" height="6"/></g><circle cx="267" cy="51.5" r=".9" fill="#ff3b3b"/>`;
  } };

  /* ===== signal: an oscilloscope graticule with a live trace ===== */
  SC.scope = { anim: true, d: { a: '#7fe3c2', b: '#ffd36b', g1: '#03110c', g2: '#0a2a20' }, f(p, R, I) {
    let s = `${sky(I, p)}<defs><pattern id="${I}gr" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="${p.a}" stroke-opacity=".16" stroke-width=".6"/></pattern></defs><rect width="400" height="100" fill="url(#${I}gr)"/>
      <path d="M0 50H400M200 0V100" stroke="${p.a}" stroke-opacity=".3" stroke-width=".6"/><path d="M0 50H400" stroke="${p.a}" stroke-opacity=".35" stroke-width="2.4" stroke-dasharray=".5 3.5"/>`;
    let d = 'M0 50', q = 'M0 70'; for (let x = 0; x <= 800; x += 2) { d += `L${x} ${f(50 + Math.sin(x / 11) * 22 * (.6 + .4 * Math.sin(x / 63)))}`; }
    for (let x = 0; x <= 800; x += 40) q += `L${x} 70L${x} 62L${x + 20} 62L${x + 20} 70`;
    s += `<g${st('--dx:-400px', a('xa-pan', 5, 0))}><path d="${q}" fill="none" stroke="${p.b}" stroke-width=".8" opacity=".55"/><path d="${d}" fill="none" stroke="${p.a}" stroke-width="3.2" opacity=".25"/><path d="${d}" fill="none" stroke="#e8fff6" stroke-width="1"/></g>
      <text x="356" y="12" font-family="monospace" font-size="5" font-weight="700" fill="${p.a}" opacity=".8">CH1 2V</text><text x="356" y="94" font-family="monospace" font-size="5" font-weight="700" fill="${p.b}" opacity=".8">CH2 5V</text>`;
    return s;
  } };

  /* ===== flyby: a ringed planet, a moon, a saucer passing with a trail, shooting stars ===== */
  SC.planet = { anim: true, d: { a: '#7fe3c2', b: '#e9a86a', c: '#6b4aa8', g1: '#02030a', g2: '#0d1430' }, f(p, R, I) {
    return `${sky(I, p)}<defs>${saucerDefs(I)}<linearGradient id="${I}pl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.b}"/><stop offset=".6" stop-color="${p.c}"/><stop offset="1" stop-color="#140a26"/></linearGradient>
      <pattern id="${I}bd" width="120" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)"><rect width="120" height="3" fill="#fff" opacity=".1"/></pattern>
      <clipPath id="${I}fr"><rect x="0" y="70" width="400" height="40"/></clipPath><linearGradient id="${I}tr" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="${p.a}" stop-opacity=".8"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient></defs>
      ${stars(R, 90, 400, 100, { tw: .1 })}
      <ellipse cx="330" cy="74" rx="88" ry="14" fill="none" stroke="#f1d9b5" stroke-opacity=".5" stroke-width="4" transform="rotate(-18 330 74)"/>
      <circle cx="330" cy="74" r="46" fill="url(#${I}pl)"/><circle cx="330" cy="74" r="46" fill="url(#${I}bd)"/><path d="M296 44a46 46 0 0 1 66 -2" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>
      <g clip-path="url(#${I}fr)"><ellipse cx="330" cy="74" rx="88" ry="14" fill="none" stroke="#f1d9b5" stroke-opacity=".75" stroke-width="4" transform="rotate(-18 330 74)"/></g>
      <circle cx="236" cy="22" r="6" fill="#c9cfd8"/><circle cx="234" cy="20" r="1.4" fill="#9aa4b2"/>
      <g${st('--x0:-340px;--x1:200px', a('xa-cross', 9, -3.5, 'linear'))}><g transform="translate(220 46) rotate(-8)"><rect x="-70" y="-1" width="60" height="2" fill="url(#${I}tr)"/>${saucer(I, p.a, 1)}</g></g>
      <g${st('', a('xa-shoot', 5, -1))}><path d="M150 4l40 14" stroke="#fff" stroke-width=".9" stroke-linecap="round"/></g>`;
  } };

  /* ===== blueprint of a saucer (static technical drawing) ===== */
  SC.blueprint = { anim: false, d: { a: '#e8f4ff', b: '#9fd0ff', g1: '#0d3a73', g2: '#0a2c5a' }, f(p, R, I) {
    const ln = `stroke="${p.a}" fill="none" stroke-width=".8"`;
    return `${sky(I, p)}<defs><pattern id="${I}g1" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width=".4"/></pattern><pattern id="${I}g2" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width=".6"/></pattern></defs>
      <rect width="400" height="100" fill="url(#${I}g1)"/><rect width="400" height="100" fill="url(#${I}g2)"/>
      <g ${ln}><path d="M180 52h96M200 52q8-16 28-17q20 1 28 17" /><ellipse cx="228" cy="54" rx="48" ry="7"/><path d="M196 59l-6 10M260 59l6 10M228 61v10M184 69h12M260 69h12" /><path d="M210 44h36" stroke-dasharray="3 2"/>
        <path d="M180 82h96M180 79v6M276 79v6"/><path d="M180 82l5-2v4zM276 82l-5-2v4z" fill="${p.a}"/></g>
      <text x="228" y="80" font-family="monospace" font-size="5" text-anchor="middle" fill="${p.a}">Ø 12.4 m</text>
      <g ${ln}><circle cx="330" cy="46" r="26"/><circle cx="330" cy="46" r="11"/><circle cx="330" cy="46" r="20" stroke-dasharray="2 2"/><path d="M300 46h60M330 16v60" stroke-dasharray="6 2 1 2"/>${[0, 60, 120, 180, 240, 300].map(t => `<circle cx="${f(330 + 23 * Math.cos(t * Math.PI / 180))}" cy="${f(46 + 23 * Math.sin(t * Math.PI / 180))}" r="1.6"/>`).join('')}</g>
      <g transform="translate(300 80)"><rect width="96" height="17" ${ln}/><path d="M0 8h96M52 0v17" ${ln}/><text x="4" y="6" font-family="monospace" font-size="4.4" fill="${p.a}">BIB-UFO-01</text><text x="4" y="14.6" font-family="monospace" font-size="4.4" fill="${p.b}">SHEET 1/1</text><text x="56" y="6" font-family="monospace" font-size="4.4" fill="${p.b}">SCALE 1:200</text><text x="56" y="14.6" font-family="monospace" font-size="4.4" fill="${p.a}">TOP SECRET</text></g>
      <text x="150" y="14" font-family="monospace" font-size="5" fill="${p.b}" letter-spacing="1">SIDE ELEVATION</text><text x="306" y="14" font-family="monospace" font-size="5" fill="${p.b}" letter-spacing="1">PLAN</text>`;
  } };

  /* ===== topographic contours (static) ===== */
  SC.topo = { anim: false, d: { a: '#7fe3c2', b: '#ffd36b', g1: '#07120f', g2: '#10251f' }, f(p, R, I) {
    let s = sky(I, p); const peaks = [[300, 46, 1], [190, 70, .7], [380, 14, .6]];
    peaks.forEach(([cx, cy, k], j) => { for (let i = 1; i <= 11; i++) { const r0 = i * 6.5 * k; let d = ''; for (let n = 0; n <= 48; n++) { const t = n / 48 * Math.PI * 2, w = 1 + .16 * Math.sin(t * 3 + j + i * .3) + .08 * Math.sin(t * 5 + i); d += (n ? 'L' : 'M') + f(cx + r0 * 1.5 * w * Math.cos(t)) + ' ' + f(cy + r0 * w * Math.sin(t)); }
      s += `<path d="${d}Z" fill="none" stroke="${i % 5 === 0 ? p.b : p.a}" stroke-width="${i % 5 === 0 ? .9 : .5}" opacity="${i % 5 === 0 ? .55 : .35}"/>`; } });
    return s + `<path d="M296 42l4 6h-8z" fill="${p.b}"/><text x="304" y="40" font-family="monospace" font-size="4.6" fill="${p.b}" opacity=".8">1 247 m</text><text x="150" y="94" font-family="monospace" font-size="4.6" fill="${p.a}" opacity=".6" letter-spacing="1">GRID 31T · SURVEY</text>`;
  } };

  /* ===== do-not-cross tape (static) ===== */
  SC.tape = { anim: false, d: { a: '#ffcf4a', b: '#111111', g1: '#0b0c0e', g2: '#1b1d21' }, f(p, R, I) {
    const strip = (y, rot, txt) => `<g transform="rotate(${rot} 260 ${y})"><rect x="40" y="${y - 7}" width="460" height="14" fill="#000" opacity=".45" transform="translate(2 3)"/><rect x="40" y="${y - 7}" width="460" height="14" fill="${p.a}"/>
      <text x="44" y="${y + 3}" font-family="monospace" font-size="8" font-weight="900" fill="${p.b}" letter-spacing="1.4">${(txt + ' · ').repeat(8)}</text></g>`;
    return `${sky(I, p)}${strip(38, -9, 'DO NOT CROSS')}${strip(66, 7, 'BIB · CLASSIFIED AREA')}`;
  } };

  /* ===== dark side of the moon: craters, a blue planet rising ===== */
  SC.moon = { anim: true, d: { a: '#7fb4ff', b: '#9aa4b2', g1: '#000000', g2: '#070a14' }, f(p, R, I) {
    let s = `${sky(I, p)}<defs><radialGradient id="${I}e" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#bfe3ff"/><stop offset=".45" stop-color="${p.a}"/><stop offset="1" stop-color="#0b2346"/></radialGradient>
      <linearGradient id="${I}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.b}"/><stop offset="1" stop-color="#2a2f36"/></linearGradient></defs>${stars(R, 90, 400, 80, { tw: .05 })}
      <g${st('--y1:6px;--y2:-4px', a('xa-ty', 18, 0, 'ease-in-out', 'alternate'))}><circle cx="300" cy="50" r="24" fill="url(#${I}e)"/><path d="M286 40q8-4 14 2t12-2M284 54q10 4 18-2M300 64q6-2 12 2" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/><circle cx="300" cy="50" r="27" fill="none" stroke="${p.a}" stroke-opacity=".25" stroke-width="3"/></g>
      <path d="M0 74Q120 60 240 70T400 66V100H0z" fill="url(#${I}g)"/>`;
    for (let i = 0; i < 16; i++) { const x = rr(R, 110, 400), y = rr(R, 74, 98), r = rr(R, 1.5, 6); s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * .35)}" fill="#1c2026" opacity=".7"/><path d="M${f(x - r)} ${f(y)}a${f(r)} ${f(r * .35)} 0 0 0 ${f(2 * r)} 0" fill="none" stroke="#e6e9ee" stroke-opacity=".25" stroke-width=".6"/>`; }
    return s;
  } };

  /* ===== signal lost: colour bars, rolling noise, a blinking label ===== */
  SC.static = { anim: true, d: { a: '#ffffff', b: '#7fe3c2', g1: '#0a0a0a', g2: '#161616' }, f(p, R, I) {
    const bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
    let s = `${sky(I, p)}<defs><pattern id="${I}nz" width="24" height="24" patternUnits="userSpaceOnUse">${Array.from({ length: 70 }, () => `<rect x="${Math.floor(rr(R, 0, 24))}" y="${Math.floor(rr(R, 0, 24))}" width="1" height="1" fill="#fff" opacity="${f(rr(R, .1, .7))}"/>`).join('')}</pattern></defs>
      <g transform="translate(176 10)">${bars.map((c, i) => `<rect x="${i * 30}" width="30" height="60" fill="${c}" opacity=".8"/>`).join('')}${['#0000c0', '#111', '#c000c0', '#111', '#00c0c0', '#111', '#c0c0c0'].map((c, i) => `<rect x="${i * 30}" y="60" width="30" height="8" fill="${c}" opacity=".8"/>`).join('')}</g>
      <rect x="-24" y="-24" width="448" height="148" fill="url(#${I}nz)" opacity=".55"${st('--dx:-24px;--dy:24px', a('xa-pan', .25, 0, 'steps(3)'))}/>
      <rect y="-30" width="400" height="18" fill="#fff" opacity=".1"${st('--y1:0px;--y2:150px', a('xa-ty', 2.6, 0))}/>
      <g${st('--x1:-3px;--x2:4px', a('xa-drift', .18, 0, 'steps(2)', 'alternate'))}><rect x="230" y="38" width="96" height="18" fill="#000" opacity=".8"/><text x="278" y="51" font-family="monospace" font-size="10" font-weight="900" text-anchor="middle" fill="${p.a}"${st('--o:.2', a('xa-blink', 1.2, 0, 'steps(1)'))}>NO SIGNAL</text></g>`;
    return s;
  } };

  /* ===== Roswell road: dusk desert, mesas, a road rolling toward you, three lights in the sky ===== */
  SC.desert = { anim: true, d: { a: '#ffb36b', b: '#7fe3c2', g1: '#120a24', g2: '#c0603a' }, f(p, R, I) {
    const vx = 280, hz = 62;
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset=".7" stop-color="#5a2a4a"/><stop offset="1" stop-color="${p.g2}"/></linearGradient></defs><rect width="400" height="${hz + 2}" fill="url(#${I}sk)"/>${stars(R, 40, 400, 34, { tw: .2 })}
      <path d="M120 ${hz}v-10h10l4-6h22l4 6h6v10zM330 ${hz}v-16h6l3-4h16l3 4h8v16zM250 ${hz}v-5h20v5z" fill="#2a1424"/>
      <rect y="${hz}" width="400" height="${100 - hz}" fill="#1a0e10"/><path d="M${vx - 2} ${hz}L${vx + 2} ${hz}L${vx + 70} 100L${vx - 70} 100Z" fill="#2c2326"/>`;
    for (let i = 0; i < 6; i++) { const ph = i / 6, cur = f(Math.pow(ph, 2.4) * (100 - hz));
      s += `<g transform="translate(${vx} ${hz})"><rect x="-1" y="0" width="2" height="3" fill="#ffd36b"${st(`transform:translateY(${cur}px) scale(${f(.4 + ph * 2)})`, a('xa-road', 1.6, -ph * 1.6, 'cubic-bezier(.5,0,1,1)'))}/></g>`; }
    s += `<g fill="#0d0708"><path d="M180 92v-16q0-2 2-2t2 2v16zM176 84v-5q0-2 2-2t2 2v5M184 82v-4q0-2 2-2t2 2v4zM360 96v-20q0-2 2.4-2t2.4 2v20zM355 86v-6q0-2 2-2t2 2v6M365 84v-5q0-2 2-2t2 2v5z"/></g>
      <g transform="translate(226 74)"><rect x="-.6" y="0" width="1.2" height="12" fill="#0d0708"/><path d="M0-8l7 7-7 7-7-7z" fill="#ffcf4a" stroke="#0d0708"/><path d="M-4-1q4-5 8 0zM-3.4-.6h6.8" fill="#0d0708" stroke="#0d0708" stroke-width=".6"/></g>`;
    s += `<g${st('--x1:-14px;--x2:16px', a('xa-drift', 5, 0, 'ease-in-out', 'alternate'))}>${[[318, 18], [330, 22], [324, 13]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.4" fill="${p.b}"${st('--o:.25', a('xa-blink', 1.4, -i * .4, 'ease-in-out'))}/><circle cx="${x}" cy="${y}" r="4" fill="${p.b}" opacity=".2"/>`).join('')}</g>`;
    return s;
  } };

  /* ---------- scene API: cached per (scene, palette); ids swapped per render ---------- */
  const SCACHE = {};
  function scene(name, r, still) {
    const sc = SC[name]; if (!sc) return '';
    const p = P(r || {}, sc.d), key = name + '|' + p.a + p.b + p.c + p.g1 + p.g2;
    let body = SCACHE[key];
    if (!body) { try { body = SCACHE[key] = sc.f(p, rng(hash(key)), '§'); } catch (e) { body = SCACHE[key] = ''; } }
    return `<svg class="eco-sc${still || !sc.anim ? ' sc-still' : ''}" viewBox="0 0 400 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${body.replace(/§/g, U())}</svg>`;
  }
  const sceneAnim = name => !!(SC[name] && SC[name].anim);
  /* ---------- animated titles: r.fx token, letters split only when the effect needs it (aria-label keeps the word whole) ---------- */
  const TFX = ['wave', 'foil', 'neon', 'type', 'decode', 'redact', 'chrome', 'fire', 'ice', 'laser', 'stamp', 'orbit', 'slice', 'scan', 'morse', 'rainbow'];
  const GLY = 'ABCDEFGHJKLMNPRSTUVXYZ0123456789#%&@$*+=<>/?'.split('');
  /* letters grouped by word (a word never breaks; the title may wrap between words) */
  const words = (chars, L) => { let out = '', w = ''; chars.forEach((c, i) => { if (c.trim()) w += L(c, i); else { if (w) out += `<span class="tw">${w}</span>`; out += ' '; w = ''; } }); return out + (w ? `<span class="tw">${w}</span>` : ''); };
  function title(text, r, animate, base) {
    const t = String(text || ''), fx = TFX.includes(r.fx) ? r.fx : '', chars = [...t];
    const vars = `--tc:${col(r.color, '#c9ccd1')};--tc2:${col(r.c2, '#ffffff')};--n:${chars.length}`;
    let inner;
    if (fx === 'wave' || fx === 'morse' || fx === 'neon') {
      const real = chars.map((c, i) => c.trim() ? i : -1).filter(i => i >= 0), bk = real.length ? real[hash(t) % real.length] : -1;
      inner = words(chars, (c, i) => `<span class="tl${fx === 'neon' && i === bk ? ' bk' : ''}" style="--i:${i}">${esc(c)}</span>`);
    } else if (fx === 'decode') {
      const R = rng(hash(t));
      inner = words(chars, (c, i) => `<span class="tl dc" style="--i:${i}"><span class="dr">${Array.from({ length: 6 }, () => `<b>${esc(pick(R, GLY))}</b>`).join('')}<b>${esc(c)}</b></span></span>`);
    } else if (fx === 'type') inner = `<span class="tt">${esc(t)}</span>`;
    else inner = `<span class="tx">${esc(t)}</span>`;
    return `<span class="${base} tf tf-${fx || 'plain'}${animate ? '' : ' tf-still'}" style="${vars}" role="img" aria-label="${esc(t)}"${fx === 'slice' ? ` data-t="${esc(t)}"` : ''}><span class="ti" aria-hidden="true">${inner}</span></span>`;
  }

  /* ---------- frames: shape-aware SVG rings (round / square) + accessories above the portrait ----------
     The overlay spans -30..130 of the avatar box (0..100); the portrait edge is at radius ≈44, the ring band 44..52. */
  const FK = ['gear', 'circuit', 'dna', 'pixel', 'film', 'perf', 'hud', 'ripple', 'flame', 'bolt', 'orbit', 'bds'];
  const DECOR = ['halo', 'crown', 'antenna', 'laurel', 'wings', 'dish', 'hat', 'shades', 'sparkle'];
  function shapePts(shape, R) {   // closed outline at "radius" R around (50,50), starting at the top centre, clockwise
    const k = R / 50, pts = [];
    if (shape === 'sq') { const c = 22 * k, x0 = 50 - R, x1 = 50 + R, y0 = 50 - R, y1 = 50 + R; pts.push([50, y0], [x1 - c, y0]);
      const arc = (cx, cy, a0) => { for (let i = 1; i <= 6; i++) { const t = (a0 + i * 15) * Math.PI / 180; pts.push([cx + c * Math.cos(t), cy + c * Math.sin(t)]); } };
      arc(x1 - c, y0 + c, -90); pts.push([x1, y1 - c]); arc(x1 - c, y1 - c, 0); pts.push([x0 + c, y1]); arc(x0 + c, y1 - c, 90); pts.push([x0, y0 + c]); arc(x0 + c, y0 + c, 180); pts.push([50, y0]); return pts; }
    for (let i = 0; i <= 72; i++) { const t = -Math.PI / 2 + i / 72 * Math.PI * 2; pts.push([50 + R * Math.cos(t), 50 + R * Math.sin(t)]); } return pts;
  }
  const shapeD = (shape, R) => shapePts(shape, R).map(([x, y], i) => (i ? 'L' : 'M') + f(x) + ' ' + f(y)).join('') + 'Z';
  function perim(shape, R) {   // t∈[0,1) → point + outward normal along the outline
    const pts = shapePts(shape, R), L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const tot = L[L.length - 1];
    return t => { const d = ((t % 1) + 1) % 1 * tot; let i = 1; while (i < L.length - 1 && L[i] < d) i++; const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], u = (d - L[i - 1]) / ((L[i] - L[i - 1]) || 1), tx = x1 - x0, ty = y1 - y0, tl = Math.hypot(tx, ty) || 1;
      return { x: x0 + tx * u, y: y0 + ty * u, nx: ty / tl, ny: -tx / tl }; };
  }
  const ring = (shape, R, attrs) => `<path d="${shapeD(shape, R)}" fill="none" pathLength="100" ${attrs}/>`;
  function frameArt(r, shape, I) {
    const k = FK.includes(r.kind) ? r.kind : '', c1 = col(r.c1, '#9aa4b2'), c2 = col(r.c2, c1), sh = shape === 'sq' ? 'sq' : 'c';
    let s = '', defs = '';
    if (k === 'gear') s = ring(sh, 51.5, `stroke="${c1}" stroke-width=".8" opacity=".55"`) + `<g${st('--do:-8', a('xa-dash', 2.4, 0))}>${ring(sh, 48, `stroke="${c1}" stroke-width="6.5" stroke-dasharray="2.2 1.8"`)}</g>` + ring(sh, 45.2, `stroke="${c2}" stroke-width="2.6"`);
    else if (k === 'circuit') { const P = perim(sh, 46.5); s = ring(sh, 46.5, `stroke="${c1}" stroke-width="1.6"`);
      for (let i = 0; i < 20; i++) { const q = P(i / 20 + .025), o = i % 2 ? 4 : 6.5; s += `<path d="M${f(q.x)} ${f(q.y)}l${f(q.nx * o)} ${f(q.ny * o)}" stroke="${c1}" stroke-width="1.1"/><circle cx="${f(q.x + q.nx * (o + 1.4))}" cy="${f(q.y + q.ny * (o + 1.4))}" r="1.5" fill="none" stroke="${c1}" stroke-width=".9"/>`; }
      s += `<g${st('--do:-100', a('xa-dash', 2.2, 0))}>${ring(sh, 46.5, `stroke="${c2}" stroke-width="2.6" stroke-dasharray="7 93" stroke-linecap="round"`)}</g>`; }
    else if (k === 'dna') { const P = perim(sh, 47.5); let A = '', B = '', rungs = '';
      for (let i = 0; i <= 160; i++) { const q = P(i / 160), w = 3.6 * Math.sin(i / 160 * Math.PI * 2 * 9); A += (i ? 'L' : 'M') + f(q.x + q.nx * w) + ' ' + f(q.y + q.ny * w); B += (i ? 'L' : 'M') + f(q.x - q.nx * w) + ' ' + f(q.y - q.ny * w); if (i % 4 === 2) rungs += `M${f(q.x + q.nx * w)} ${f(q.y + q.ny * w)}L${f(q.x - q.nx * w)} ${f(q.y - q.ny * w)}`; }
      s = `<path d="${rungs}" stroke="#fff" stroke-opacity=".45" stroke-width=".8"/><path d="${A}" fill="none" stroke="${c1}" stroke-width="1.8"/><path d="${B}" fill="none" stroke="${c2}" stroke-width="1.8"/>`;
      s = sh === 'c' ? `<g${st('', a('xa-spin', 24, 0))}><circle cx="50" cy="50" r="52" fill="none"/>${s}</g>` : `<g${st('--o1:.65;--o2:1', a('xa-fade', 1.6, 0, 'ease-in-out', 'alternate'))}>${s}</g>`; }
    else if (k === 'pixel') { const P = perim(sh, 48), seen = {}, g = 4.4; let i = 0;
      for (let n = 0; n < 220; n++) { const q = P(n / 220), x = Math.round(q.x / g) * g, y = Math.round(q.y / g) * g, key = x + ',' + y; if (seen[key]) continue; seen[key] = 1; i++;
        s += `<rect x="${f(x - g / 2)}" y="${f(y - g / 2)}" width="${g}" height="${g}" fill="${i % 3 ? c1 : c2}"${i % 7 === 0 ? st('--o:.2', a('xa-blink', 1 + (i % 4) * .3, -i * .1, 'steps(1)')) : ''}/>`; } }
    else if (k === 'film') s = ring(sh, 47.5, `stroke="#0b0c0e" stroke-width="10"`) + `<g${st('--do:-8', a('xa-dash', 1.4, 0))}>${ring(sh, 47.5, `stroke="${c1}" stroke-width="4.2" stroke-dasharray="6 2" opacity=".5"`)}${ring(sh, 51.4, `stroke="#f1efe6" stroke-width="1.6" stroke-dasharray="1.5 2.5"`)}${ring(sh, 43.6, `stroke="#f1efe6" stroke-width="1.6" stroke-dasharray="1.5 2.5"`)}</g>`;
    else if (k === 'perf') s = ring(sh, 47.5, `stroke="${c1}" stroke-width="8.5"`) + ring(sh, 52.3, `stroke="var(--ink-2,#111418)" stroke-width="4.2" stroke-dasharray="0 2.5" stroke-linecap="round"`) + ring(sh, 44.6, `stroke="${c2}" stroke-width=".7" stroke-dasharray="1 1"`)
      + `<path d="M64 -2q4 3 8 0t8 0t8 0M66 3q4 3 8 0t8 0t8 0M68 8q4 3 8 0t8 0" fill="none" stroke="${c2}" stroke-width="1.1" opacity=".75"/>`;
    else if (k === 'hud') s = ring(sh, 47, `stroke="${c1}" stroke-width=".8" opacity=".7"`) + ring(sh, 49, `stroke="${c1}" stroke-width="3" stroke-dasharray=".35 2.15"`) + ring(sh, 50.5, `stroke="${c2}" stroke-width="5" stroke-dasharray=".6 11.9"`)
      + `<g${st('--do:-100', a('xa-dash', 5, 0))}>${ring(sh, 54, `stroke="${c2}" stroke-width="1.6" stroke-dasharray="16 34"`)}</g>`
      + `<path d="M-6 8V-6H8M92 -6H106V8M106 92V106H92M8 106H-6V92" fill="none" stroke="${c1}" stroke-width="2"/>`;
    else if (k === 'ripple') s = ring(sh, 47, `stroke="${c1}" stroke-width="2.4"`) + [0, 1, 2].map(i => `<g${st('--s0:1;--s:1.28;--o:.8', a('xa-burst', 2.4, -i * .8, 'ease-out'))}>${ring(sh, 47, `stroke="${i % 2 ? c2 : c1}" stroke-width="1.4"`)}</g>`).join('');
    else if (k === 'flame') { const P = perim(sh, 47); defs += `<linearGradient id="${I}fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${c2}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="#fff6c8" stop-opacity=".3"/></linearGradient>`;
      defs += `<linearGradient id="${I}fi" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff6c8"/><stop offset="1" stop-color="${c1}" stop-opacity=".2"/></linearGradient>`;
      const tongue = (q, h, w, fill, k) => { const ang = f(Math.atan2(q.ny, q.nx) * 180 / Math.PI + 90), lean = ((k * 37) % 7 - 3) * .12 * h;
        return `<g transform="translate(${f(q.x)} ${f(q.y)}) rotate(${ang})"><path d="M0 2C-${f(w)} -${f(h * .2)} -${f(w * .8)} -${f(h * .55)} ${f(lean)} -${f(h)}C${f(w * .7)} -${f(h * .55)} ${f(w)} -${f(h * .2)} 0 2Z" fill="${fill}"${st('--s1:.5;transform-origin:50% 100%', a('xa-sy', .38 + (k % 5) * .09, -k * .11, 'ease-in-out', 'alternate'))}/></g>`; };
      s = ring(sh, 46.5, `stroke="${c2}" stroke-width="3.4"`);
      for (let i = 0; i < 18; i++) s += tongue(P(i / 18), 13 + (i * 7 % 5) * 2.4, 4.4, `url(#${I}fl)`, i);
      for (let i = 0; i < 26; i++) s += tongue(P(i / 26 + .02), 6 + (i * 5 % 4) * 1.4, 2.2, `url(#${I}fi)`, i + 3);
      s += ring(sh, 46.5, `stroke="${c1}" stroke-width="1.2" opacity=".9"`); }
    else if (k === 'bolt') { const P = perim(sh, 48.5), R = rng(hash(sh + c1)); s = ring(sh, 47, `stroke="${c1}" stroke-width="1.4"`);
      for (let b = 0; b < 4; b++) { let d = ''; const t0 = b / 4 + R() * .1; for (let i = 0; i <= 8; i++) { const q = P(t0 + i * .022), o = (i % 2 ? 1 : -1) * rr(R, 1, 3.4); d += (i ? 'L' : 'M') + f(q.x + q.nx * o) + ' ' + f(q.y + q.ny * o); }
        s += `<g opacity="${b % 2 ? 0 : 1}"${st('', a('xa-flash', 1.3 + b * .37, -b * .5))}><path d="${d}" fill="none" stroke="${c2}" stroke-width="3" opacity=".45" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1" stroke-linejoin="round"/></g>`; } }
    else if (k === 'orbit') { defs += `<radialGradient id="${I}pl" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c2}"/><stop offset="1" stop-color="#0b0f14"/></radialGradient>`;
      const body = (rad, rpx, dur, dl, sat) => `<g${st('', a('xa-spin', dur, dl))}><circle cx="0" cy="0" r="${rad}" fill="none"/><g transform="translate(${rad} 0)"><g${st('--r:-360deg', a('xa-spin', dur, dl))}>${sat ? `<g transform="scale(1 3.2)"><rect x="-1.4" y="-1" width="2.8" height="2" fill="#cfd4db"/><rect x="-5.4" y="-.6" width="3.6" height="1.2" fill="${c1}"/><rect x="1.8" y="-.6" width="3.6" height="1.2" fill="${c1}"/></g>` : `<ellipse rx="${rpx}" ry="${f(rpx * 3.2)}" fill="url(#${I}pl)"/>`}</g></g></g>`;
      s = ring(sh, 47, `stroke="${c1}" stroke-width="1.8"`) + `<g transform="translate(50 50) rotate(-22) scale(1 .3125)"><circle r="64" fill="none" stroke="${c2}" stroke-opacity=".45" stroke-width="2"/>${body(64, 4.6, 7, 0, 0)}${body(64, 3, 7, -3.5, 1)}<circle r="56" fill="none" stroke="${c1}" stroke-opacity=".25" stroke-width="1.6" stroke-dasharray="4 6"/>${body(56, 2.6, 4.6, -1, 0)}</g>`; }
    else if (k === 'bds') { const B = bdsArt(sh, c1, c2, I); s = B.s; defs += B.defs; }
    else if (EXT.frame[k]) { const B = EXT.frame[k](sh, c1, c2, I, r); s = B.s; defs += B.defs || ''; }
    return { s, defs };
  }
  /* BDS (Bureau des Sports) group frame: round = brass porthole with rivets and a seahorse-teal glow; square = submarine window,
     treasure-chest wood with gold corners and a caustic shimmer. Both: bubbles rising inside and around the portrait. */
  function bdsArt(sh, c1, c2, I) {
    const band = shapeD(sh, 53.5) + shapeD(sh, 44), P = perim(sh, 48.8);
    let defs = `<clipPath id="${I}bw"><path d="${shapeD(sh, 44)}"/></clipPath>`
      + `<radialGradient id="${I}bb" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#dff8ff" stop-opacity=".25"/><stop offset="1" stop-color="#bfefff" stop-opacity=".55"/></radialGradient>`
      + `<radialGradient id="${I}rv" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff6cf"/><stop offset=".5" stop-color="${c1}"/><stop offset="1" stop-color="#6b430b"/></radialGradient>`;
    let s = sh === 'c' ? `<circle cx="50" cy="50" r="57" fill="none" stroke="${c2}" stroke-opacity=".3" stroke-width="3"${st('--o1:.35;--o2:1', a('xa-fade', 2.8, 0, 'ease-in-out', 'alternate'))}/>` : `<path d="${shapeD(sh, 57)}" fill="none" stroke="${c2}" stroke-opacity=".22" stroke-width="4"${st('--o1:.35;--o2:1', a('xa-fade', 2.8, 0, 'ease-in-out', 'alternate'))}/>`;
    if (sh === 'c') {   // brass porthole
      defs += `<linearGradient id="${I}br" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".28" stop-color="${c1}"/><stop offset=".62" stop-color="#9a6614"/><stop offset=".82" stop-color="${c1}"/><stop offset="1" stop-color="#6b430b"/></linearGradient>`;
      s += `<path d="${band}" fill="url(#${I}br)" fill-rule="evenodd" stroke="#4a2c06" stroke-width=".9"/>`
        + ring(sh, 45.4, `stroke="#5a3a0c" stroke-width="1.6" opacity=".7"`) + ring(sh, 52.2, `stroke="#fff4c9" stroke-width=".7" opacity=".55"`)
        + `<path d="M17 24A41 41 0 0 1 40 9" fill="none" stroke="#fffbe6" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`;
      for (let i = 0; i < 12; i++) { const q = P(i / 12 + 1 / 24); s += `<circle cx="${f(q.x)}" cy="${f(q.y)}" r="2.05" fill="url(#${I}rv)" stroke="#4a2c06" stroke-width=".5"/>`; }
      s += `<path d="M44 96.6h12v6.4a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z" fill="url(#${I}br)" stroke="#4a2c06" stroke-width=".7"/><circle cx="50" cy="101.2" r="1.3" fill="#4a2c06"/>`;
    } else {            // submarine window: treasure-chest wood + gold corners + caustics
      defs += `<linearGradient id="${I}wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8692e"/><stop offset=".5" stop-color="#7a4520"/><stop offset="1" stop-color="#5a3014"/></linearGradient>`
        + `<linearGradient id="${I}au" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".4" stop-color="${c1}"/><stop offset="1" stop-color="#7a4d0c"/></linearGradient>`
        + `<linearGradient id="${I}cs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9fdff" stop-opacity="0"/><stop offset=".5" stop-color="#e9fdff" stop-opacity=".42"/><stop offset="1" stop-color="#e9fdff" stop-opacity="0"/></linearGradient>`;
      s += `<path d="${band}" fill="url(#${I}wd)" fill-rule="evenodd" stroke="#3a1d08" stroke-width=".9"/>`
        + [46.2, 49, 51.6].map((R, i) => ring(sh, R, `stroke="#3a1d08" stroke-width=".55" opacity="${.5 - i * .1}" stroke-dasharray="${9 + i * 3} ${2 + i}"`)).join('')
        + ring(sh, 44.6, `stroke="url(#${I}au)" stroke-width="2"`) + ring(sh, 53.1, `stroke="url(#${I}au)" stroke-width="1.4"`);
      defs += `<clipPath id="${I}cn"><rect x="-5" y="-5" width="25" height="25"/><rect x="80" y="-5" width="25" height="25"/><rect x="80" y="80" width="25" height="25"/><rect x="-5" y="80" width="25" height="25"/></clipPath>`;
      s += `<g clip-path="url(#${I}cn)"><path d="${band}" fill="url(#${I}au)" fill-rule="evenodd" stroke="#5a3a0c" stroke-width=".7"/>${ring(sh, 48.8, `stroke="#8a5a12" stroke-width=".6" opacity=".7"`)}</g>`
        + [[20, -4, 20, 7.2], [80, -4, 80, 7.2], [20, 92.8, 20, 104], [80, 92.8, 80, 104], [-4, 20, 7.2, 20], [-4, 80, 7.2, 80], [92.8, 20, 104, 20], [92.8, 80, 104, 80]].map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#5a3a0c" stroke-width=".9"/>`).join('');
      [.115, .135, .365, .385, .615, .635, .865, .885].forEach(t => { const q = P(t); s += `<circle cx="${f(q.x)}" cy="${f(q.y)}" r="1.7" fill="url(#${I}rv)" stroke="#4a2c06" stroke-width=".45"/>`; });
      s += `<path d="M45 97h10v6.5a1.6 1.6 0 0 1-1.6 1.6h-6.8a1.6 1.6 0 0 1-1.6-1.6z" fill="url(#${I}au)" stroke="#5a3a0c" stroke-width=".7"/><path d="M50 99.4a1.3 1.3 0 1 1 0 .1l.8 3h-1.6z" fill="#3a1d08"/>`;
      s += `<g clip-path="url(#${I}bw)"><rect x="-10" y="-20" width="26" height="140" fill="url(#${I}cs)" transform="rotate(22 50 50)"${st('--x1:-30px;--x2:110px', a('xa-glint', 5.5, 0, 'ease-in-out'))}/>`
        + `<path d="M8 20q8-5 16 0t16 0 16 0 16 0 16 0M4 34q8-5 16 0t16 0 16 0 16 0 16 0 16 0" fill="none" stroke="#e9fdff" stroke-width=".9" opacity=".35"${st('--x1:-8px;--x2:8px', a('xa-drift', 4.2, 0, 'ease-in-out', 'alternate'))}/></g>`;
    }
    /* bubbles: inside the window (rising, clipped) and outside on both sides; resting pose = visible bubbles */
    const bub = (x, y, r, dy, dur, dl, dx) => `<g${st(`--dy:${dy}px;--dx:${dx || 0}px;--o:.95`, a('xa-rise', dur, dl, 'ease-in'))}><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${I}bb)" stroke="#e9fbff" stroke-width=".55"/><circle cx="${f(x - r * .35)}" cy="${f(y - r * .38)}" r="${f(r * .3)}" fill="#fff"/></g>`;
    s += `<g clip-path="url(#${I}bw)">${bub(22, 84, 2.6, -62, 4.6, 0, 3)}${bub(30, 90, 1.6, -70, 3.8, -1.6, -2)}${bub(74, 86, 2.2, -64, 5.2, -2.4, -3)}${bub(80, 80, 1.4, -56, 3.6, -.8, 2)}${bub(26, 70, 1.2, -50, 3.2, -2.9, 2)}</g>`;
    s += bub(104, 84, 3, -92, 5.4, -1, 4) + bub(108, 60, 1.8, -74, 4.2, -3, -3) + bub(-3, 88, 2.4, -88, 5, -2.2, -4) + bub(-6, 64, 1.5, -66, 4, -.4, 3);
    return { s, defs };
  }
  function decorArt(name, r, I) {
    const c1 = col(r.dc || r.c1, '#ffd36b'), c2 = col(r.dc2 || r.c2, '#fff4c9');
    const gold = `<linearGradient id="${I}au" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4c9"/><stop offset=".45" stop-color="${c1}"/><stop offset="1" stop-color="#8a5a12"/></linearGradient>`;
    switch (name) {
      case 'halo': return { defs: '', s: `<g${st('--dy:-3px', a('xa-bob', 2.6, 0, 'ease-in-out'))}><ellipse cx="50" cy="-9" rx="25" ry="6.5" fill="none" stroke="${c1}" stroke-width="6" opacity=".25"/><ellipse cx="50" cy="-9" rx="25" ry="6.5" fill="none" stroke="${c2}" stroke-width="2.4"/></g>` };
      case 'crown': return { defs: gold + `<clipPath id="${I}cc"><path d="M30 6L27 -12L39 -2L50 -19L61 -2L73 -12L70 6Z"/></clipPath>`, s: `<g transform="rotate(-12 50 0)"><path d="M30 6L27 -12L39 -2L50 -19L61 -2L73 -12L70 6Z" fill="url(#${I}au)" stroke="#6b430b" stroke-width="1" stroke-linejoin="round"/><rect x="30" y="2" width="40" height="5" rx="1.5" fill="url(#${I}au)" stroke="#6b430b" stroke-width=".8"/>
        <circle cx="50" cy="-6" r="2.6" fill="#ff4d6d"/><circle cx="38" cy="-1" r="1.7" fill="#4dd0ff"/><circle cx="62" cy="-1" r="1.7" fill="#7fe3c2"/>${[27, 50, 73].map(x => `<circle cx="${x}" cy="${x === 50 ? -19 : -12}" r="1.6" fill="#fff4c9"/>`).join('')}
        <g clip-path="url(#${I}cc)"><rect x="20" y="-22" width="8" height="34" fill="#fff" opacity=".55" transform="skewX(-20)"${st('--x1:0px;--x2:56px', a('xa-glint', 3.6, 0, 'ease-in-out'))}/></g></g>` };
      case 'antenna': return { defs: '', s: ['M42 4Q38 -8 30 -16', 'M58 4Q62 -8 70 -16'].map((d, i) => `<g${st(`--r1:${i ? 8 : -8}deg;--r2:${i ? -6 : 6}deg;transform-origin:${i ? '0% 100%' : '100% 100%'}`, a('xa-sway', 1.8 + i * .3, -i * .6, 'ease-in-out', 'alternate'))}><path d="${d}" fill="none" stroke="#2b3440" stroke-width="2.4" stroke-linecap="round"/><circle cx="${i ? 70 : 30}" cy="-16" r="7" fill="${c1}" opacity=".25"/><circle cx="${i ? 70 : 30}" cy="-16" r="3.8" fill="${c1}"${st('--o:.45', a('xa-blink', 1.4, -i * .7, 'ease-in-out'))}/><circle cx="${i ? 69 : 29}" cy="-17.2" r="1.2" fill="#fff"/></g>`).join('') };
      case 'laurel': { let s = ''; [-1, 1].forEach(sd => { for (let i = 0; i < 8; i++) { const t = (110 + i * 17) * Math.PI / 180, x = 50 + sd * -54 * Math.cos(t), y = 50 + 54 * Math.sin(t) - 4, ang = sd * (i * 17 - 20);
          s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="2.6" ry="6.4" fill="${i % 2 ? c1 : c2}" stroke="#6b430b" stroke-width=".5" transform="rotate(${f(ang)} ${f(x)} ${f(y)})"/>`; } });
        return { defs: '', s: `<path d="M50 104Q14 100 4 56M50 104Q86 100 96 56" fill="none" stroke="#8a6a2a" stroke-width="1.4"/>${s}<path d="M44 104l6-5 6 5-6 4z" fill="${c1}"/>` }; }
      case 'wings': return { defs: '', s: [-1, 1].map(sd => `<g${st(`--r1:${sd * -4}deg;--r2:${sd * 9}deg;transform-origin:${sd < 0 ? '100% 70%' : '0% 70%'}`, a('xa-sway', 1.6, 0, 'ease-in-out', 'alternate'))}><g transform="translate(${sd < 0 ? 4 : 96} 40) scale(${-sd} 1)">${[0, 1, 2, 3, 4].map(i => `<path d="M0 ${i * 5}Q-${16 + i * 2} ${i * 5 - 18 + i * 3} -${34 - i * 4} ${i * 7 - 16}Q-${15 + i} ${i * 6 + 1} 0 ${i * 5 + 6}Z" fill="${i % 2 ? c2 : c1}" stroke="#1b1f25" stroke-width=".6" opacity="${f(1 - i * .1)}"/>`).join('')}</g></g>`).join('') };
      case 'dish': return { defs: '', s: `<g transform="translate(88 2)"><path d="M0 14l-5 8M0 14l5 8M0 14v-4" stroke="#6b737d" stroke-width="1.6" stroke-linecap="round"/><g${st('--s1:1;--s2:-.4', a('xa-sx', 2.2, 0, 'ease-in-out', 'alternate'))}><path d="M-9 0Q0 18 9 0Z" fill="#cfd4db" stroke="#5d6672" stroke-width=".8"/><path d="M0 9L0 -2" stroke="#5d6672" stroke-width="1"/><circle cx="0" cy="-3" r="1.6" fill="${c1}"/></g>
        ${[0, 1].map(i => `<path d="M-6 -8Q0 -13 6 -8" fill="none" stroke="${c1}" stroke-width="1.4"${st('--s0:.6;--s:1.8;--o:.9', a('xa-burst', 1.8, -i * .9, 'ease-out'))}/>`).join('')}</g>` };
      case 'hat': return { defs: '', s: `<g transform="rotate(-8 50 0)"><ellipse cx="50" cy="3" rx="33" ry="6.4" fill="#0d1014" stroke="#2b323b" stroke-width=".8"/><path d="M30 2Q31 -18 50 -18Q69 -18 70 2Z" fill="#14181e"/><path d="M38 -16q12 6 24 0" fill="none" stroke="#000" stroke-width="1.4" opacity=".6"/><rect x="30.6" y="-5" width="38.8" height="5" fill="${c1}"/><ellipse cx="50" cy="1.8" rx="31" ry="4" fill="none" stroke="#fff" stroke-opacity=".12"/></g>` };
      case 'shades': return { defs: '', s: `<g transform="translate(80 82) rotate(-12)"><circle r="15" fill="#0b0e12" stroke="${c1}" stroke-width="1.2"/><path d="M-11 -2h22M-11 -2q1 7 5.5 7t5-7M0.5 -2q1 7 5.5 7t5-7" fill="#050608" stroke="#cfd4db" stroke-width="1"/><rect x="-14" y="-8" width="3" height="16" fill="#fff" opacity=".55" transform="skewX(-25)"${st('--x1:0px;--x2:26px', a('xa-glint', 2.8, 0, 'ease-in-out'))}/></g>` };
      case 'sparkle': return { defs: '', s: [[-4, -2, 6], [104, 14, 4.6], [100, 100, 6], [-2, 90, 4]].map(([x, y, z], i) => flare(x, y, z, i % 2 ? c2 : c1, a('xa-sc', 1.4 + i * .3, -i * .4, 'ease-in-out', 'alternate'))).join('') };
    }
    if (EXT.decor[name]) return EXT.decor[name](r, I, c1, c2);
    return { defs: '', s: '' };
  }
  /* overlay for one avatar: ring art + accessory. Returns '' when the frame has neither. */
  function frame(r, shape, animate) {
    r = r || {}; const k = FK.includes(r.kind), dn = DECOR.includes(r.decor) ? r.decor : '';
    if (!k && !dn) return '';
    const I = U(), A = k ? frameArt(r, shape, I) : { s: '', defs: '' }, D = dn ? decorArt(dn, r, I) : { s: '', defs: '' };
    return `<svg class="eco-fsv${animate ? '' : ' sc-still'}" viewBox="-30 -30 160 160" aria-hidden="true" focusable="false"><defs>${A.defs}${D.defs}</defs>${A.s}${D.s}</svg>`;
  }
  /* ---------- companions (48×48): a small mascot floating next to the portrait; idle loop + a little reaction on tap ---------- */
  const COMP = {
    ufo: (c, I) => `<defs>${saucerDefs(I)}<linearGradient id="${I}bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".6"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><g transform="translate(24 17) scale(1.3)"><g${st('--r1:-10deg;--r2:10deg;transform-origin:50% 0%', a('xa-sway', 1.7, 0, 'ease-in-out', 'alternate'))}><path d="M-5 3L5 3L10.5 20L-10.5 20Z" fill="url(#${I}bm)"${st('--o1:.5;--o2:1', a('xa-fade', .9, 0, 'ease-in-out', 'alternate'))}/><g transform="translate(0 14.5)"><g${st('--s1:1;--s2:.15', a('xa-sx', .6, 0, 'ease-in-out', 'alternate'))}><circle r="3.1" fill="#ffd36b" stroke="#8a5a12" stroke-width=".5"/><circle r="1.9" fill="none" stroke="#8a5a12" stroke-width=".35"/></g></g></g>${saucer(I, c, 1)}<g transform="translate(0 -4)"><ellipse cx="0" cy="0" rx="1.6" ry="1.9" fill="#3a6b4a"/><ellipse cx="-.7" cy="-.3" rx=".45" ry=".7" fill="#000"/><ellipse cx=".7" cy="-.3" rx=".45" ry=".7" fill="#000"/></g></g>`,
    pen: (c, I) => `<defs><linearGradient id="${I}ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".5" stop-color="#7f8a97"/><stop offset="1" stop-color="#d5dbe2"/></linearGradient><radialGradient id="${I}fl"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
      <g transform="rotate(-35 24 24)"><rect x="8" y="20.5" width="32" height="7" rx="3.4" fill="url(#${I}ch)"/><rect x="8" y="19.6" width="5.5" height="8.8" rx="1.5" fill="url(#${I}ch)" stroke="#3b434d" stroke-width=".4"/><circle cx="8.3" cy="24" r="2.6" fill="#0a1a20" stroke="#cfe8ef" stroke-width=".5"/><rect x="20" y="18.8" width="3.6" height="2" rx="1" fill="#e5484d"/><rect x="33" y="20.5" width="7" height="7" rx="3" fill="#20262d"/>
      <circle cx="8" cy="24" r="12" fill="url(#${I}fl)" opacity="0"${st('--s0:.2;--s:1.6;--o:1', a('xa-pop', 4, -3.6, 'ease-out'))}/></g>`,
    orb: (c, I) => `<defs><radialGradient id="${I}b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".55" stop-color="#9aa4b2"/><stop offset="1" stop-color="#2b323b"/></radialGradient></defs>
      <ellipse cx="24" cy="45" rx="9" ry="1.8" fill="#000" opacity=".3"/><path d="M24 6V2" stroke="#5d6672" stroke-width="1.2"/><circle cx="24" cy="2" r="1.6" fill="${c}"${st('--o:.2', a('xa-blink', 1.2, 0, 'steps(1)'))}/>
      <circle cx="24" cy="22" r="16" fill="url(#${I}b)"/><rect x="10" y="17" width="28" height="10" rx="5" fill="#0b0f14"/><g${st('--x1:-6px;--x2:6px', a('xa-drift', 2.4, 0, 'ease-in-out', 'alternate'))}><g${st('--s1:1;--s2:.1', a('xa-blinkeye', 3.6, 0))}><circle cx="24" cy="22" r="3.4" fill="${c}"/><circle cx="24" cy="22" r="6" fill="${c}" opacity=".25"/></g></g><path d="M12 30q12 7 24 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>`,
    k9: (c) => `<ellipse cx="24" cy="45" rx="12" ry="2" fill="#000" opacity=".3"/><g fill="#1b1f25" stroke="#3b434d" stroke-width=".6"><path d="M14 44q-2-12 6-16l8 0q8 4 6 16z"/><g${st('--r1:-18deg;--r2:22deg;transform-origin:0% 100%', a('xa-sway', .35, 0, 'ease-in-out', 'alternate'))}><path d="M33 40q8-2 8-10" fill="none" stroke="#1b1f25" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M15 24q-1-12 9-12t9 12q0 7-9 7t-9-7z"/><g${st('--r1:0deg;--r2:-16deg;transform-origin:100% 100%', a('xa-sway', 1.8, 0, 'ease-in-out', 'alternate'))}><path d="M14 14l-3-9 8 5z"/></g><path d="M34 14l3-9-8 5z"/><path d="M20 26q4 6 8 0" fill="#2b323b"/></g>
      <ellipse cx="24" cy="25" rx="2.4" ry="1.6" fill="#05070a"/><g${st('--s1:1;--s2:.1', a('xa-blinkeye', 4, 0))}><circle cx="19.6" cy="19.6" r="1.6" fill="#f4f7fa"/><circle cx="28.4" cy="19.6" r="1.6" fill="#f4f7fa"/></g>
      <path d="M21 31l3 3 3-3z" fill="#f4f7fa"/><path d="M23 33l1 6 1-6z" fill="${c}"/>`,
    alien: (c) => `<ellipse cx="24" cy="45" rx="9" ry="1.8" fill="#000" opacity=".3"/><path d="M18 44q-1-9 6-9t6 9z" fill="#5ea36a"/><g${st('--r1:-20deg;--r2:30deg;transform-origin:100% 100%', a('xa-sway', .6, 0, 'ease-in-out', 'alternate'))}><path d="M30 38q6-2 7-9" fill="none" stroke="#5ea36a" stroke-width="2.4" stroke-linecap="round"/><circle cx="37" cy="28" r="1.8" fill="#5ea36a"/></g>
      <path d="M24 4C12 4 8 13 10 21c2 7 8 13 14 13s12-6 14-13c2-8-2-17-14-17z" fill="${c}" stroke="#2f6b3a" stroke-width=".8"/><path d="M16 9q8-4 16 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/>
      <g${st('--s1:1;--s2:.1', a('xa-blinkeye', 3.2, 0))}><path d="M13 19q3-4 9 0q-2 6-9 0z" fill="#05070a"/><path d="M35 19q-3-4-9 0q2 6 9 0z" fill="#05070a"/><circle cx="16.4" cy="18.6" r="1" fill="#fff"/><circle cx="29.6" cy="18.6" r="1" fill="#fff"/></g><path d="M22 28q2 1.4 4 0" fill="none" stroke="#2f6b3a" stroke-width=".9" stroke-linecap="round"/>`,
    drone: (c) => `<ellipse cx="24" cy="45" rx="13" ry="1.8" fill="#000" opacity=".25"/><g stroke="#3b434d" stroke-width="2"><path d="M12 18L20 23M36 18L28 23M12 32L20 27M36 32L28 27"/></g>
      ${[[11, 17], [37, 17], [11, 33], [37, 33]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2" fill="#20262d"/><ellipse cx="${x}" cy="${y - 1.5}" rx="7" ry="1.2" fill="#cfd4db" opacity=".55"${st('--s1:1;--s2:-1', a('xa-sx', .12, -i * .03, 'linear', 'alternate'))}/>`).join('')}
      <rect x="18" y="20" width="12" height="10" rx="3" fill="#1b1f25" stroke="#5d6672" stroke-width=".6"/><circle cx="24" cy="31.5" r="2.2" fill="#0b0f14" stroke="${c}" stroke-width=".8"/><circle cx="22" cy="22.5" r=".9" fill="${c}"${st('--o:.1', a('xa-blink', .8, 0, 'steps(1)'))}/><circle cx="26" cy="22.5" r=".9" fill="#ff4d6d"${st('--o:.1', a('xa-blink', .8, -.4, 'steps(1)'))}/>`,
    dish: (c) => `<ellipse cx="24" cy="45" rx="11" ry="1.8" fill="#000" opacity=".3"/><path d="M24 30l-8 13M24 30l8 13M24 30v13" stroke="#6b737d" stroke-width="1.8" stroke-linecap="round"/>
      <g${st('--s1:1;--s2:-.35', a('xa-sx', 2.6, 0, 'ease-in-out', 'alternate'))}><path d="M8 14Q24 40 40 14Z" fill="#dfe3e8" stroke="#5d6672"/><path d="M24 26L24 8" stroke="#5d6672" stroke-width="1.2"/><circle cx="24" cy="7" r="2" fill="${c}"/></g>
      ${[0, 1].map(i => `<path d="M17 2Q24 -3 31 2" fill="none" stroke="${c}" stroke-width="1.6"${st('--s0:.5;--s:1.6;--o:.9', a('xa-burst', 1.8, -i * .9, 'ease-out'))}/>`).join('')}`,
    sat: (c) => `<g${st('--r1:-10deg;--r2:10deg', a('xa-sway', 4, 0, 'ease-in-out', 'alternate'))}><rect x="2" y="19" width="15" height="10" fill="#1d3a6b" stroke="#9aa4b2" stroke-width=".6"/><rect x="31" y="19" width="15" height="10" fill="#1d3a6b" stroke="#9aa4b2" stroke-width=".6"/><path d="M2 24h15M31 24h15M7 19v10M12 19v10M36 19v10M41 19v10" stroke="#5aa9ff" stroke-width=".4" opacity=".7"/>
      <path d="M17 24h14" stroke="#9aa4b2" stroke-width="1.2"/><rect x="19" y="16" width="10" height="16" rx="2" fill="#d4af37" stroke="#8a6a1a" stroke-width=".6"/><path d="M24 16V9" stroke="#9aa4b2" stroke-width="1"/><circle cx="24" cy="8" r="1.6" fill="${c}"${st('--o:.15', a('xa-blink', 1, 0, 'steps(1)'))}/></g>`,
    jelly: (c) => `<g${st('--s1:.86;--s2:1.06;transform-origin:50% 0%', a('xa-sy', .9, 0, 'ease-in-out', 'alternate'))}><path d="M10 22Q10 6 24 6T38 22Q31 20 24 22T10 22Z" fill="${c}" opacity=".75" stroke="#dff6ff" stroke-width=".6"/><path d="M15 12q9-5 18 0" fill="none" stroke="#fff" stroke-opacity=".5"/></g>
      ${[14, 19, 24, 29, 34].map((x, i) => `<path d="M${x} 22q-3 6 0 11t0 11" fill="none" stroke="${c}" stroke-width="1.1" opacity=".75"${st(`--r1:-8deg;--r2:8deg;transform-origin:50% 0%`, a('xa-sway', 1 + i * .15, -i * .2, 'ease-in-out', 'alternate'))}/>`).join('')}`
  };
  /* art drawn nose-first (+x) in the same 48 box, centred on 24,24: paper plane, origami glider (MiB black fold + neon edge) */
  const PLANE = (c, dark) => { const a = dark ? '#151a22' : '#f4f1ea', b = dark ? '#232a35' : '#e2ddd1', e = dark ? c : '#8d96a3';
    return `<path d="M38 24L10 12.5L16.5 24Z" fill="${a}" stroke="${e}" stroke-width=".7" stroke-linejoin="round"/><path class="w1" d="M38 24L10 12.5L16.5 24Z" fill="#0b0e13" opacity="0"/><path d="M38 24L10 35.5L16.5 24Z" fill="${b}" stroke="${e}" stroke-width=".7" stroke-linejoin="round"/><path class="w2" d="M38 24L10 35.5L16.5 24Z" fill="#0b0e13" opacity="0"/><path d="M38 24L16.5 24L14.5 28Z" fill="${dark ? '#3a4352' : '#c9c3b5'}" stroke="${e}" stroke-width=".5" stroke-linejoin="round"/><path d="M36.5 24H17" stroke="${dark ? c : c}" stroke-width=".8" opacity=".85"/>`; };
  const GLIDER = c => `<path d="M41 24L12 6.5L16 14L20 24Z" fill="#10141a"/><path class="w1" d="M41 24L12 6.5L16 14L20 24Z" fill="#000" opacity="0"/><path d="M41 24L12 41.5L16 34L20 24Z" fill="#1f2630"/><path class="w2" d="M41 24L12 41.5L16 34L20 24Z" fill="#000" opacity="0"/>
    <path d="M41 24L12 6.5M41 24L12 41.5" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/><path d="M41 24L20 24L23.5 19Z" fill="#3a4452"/><path d="M41 24L20 24L23.5 29Z" fill="#e9eef5"/><path d="M12 6.5L9 10.5L16 14ZM12 41.5L9 37.5L16 34Z" fill="${c}" opacity=".9"/><circle cx="34" cy="24" r="1.1" fill="${c}"/>`;
  const NOSE = { plane: 1, glider: 1, squad: 1 };
  const SQUAD = (c, I) => `<g transform="translate(29 24) scale(.55) translate(-24 -24)">${PLANE(c, 1)}</g><g transform="translate(17 13) scale(.45) translate(-24 -24)">${PLANE('#9aa4b2')}</g><g transform="translate(17 35) scale(.45) translate(-24 -24)">${PLANE('#9aa4b2')}</g>`;
  Object.assign(COMP, {
    plane: c => `<path d="M3 42C10 40 15 33 21 28" fill="none" stroke="#e8eef5" stroke-width="1.6" stroke-dasharray="1.6 2.6" stroke-linecap="round" opacity=".6"/><g transform="translate(28 21) rotate(-35) scale(.7) translate(-24 -24)">${PLANE(c)}</g>`,
    glider: c => `<path d="M0 40C9 40 14 34 20 29" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" opacity=".45"/><g transform="translate(28 21) rotate(-30) scale(.78) translate(-24 -24)">${GLIDER(c)}</g>`,
    squad: (c, I) => `<path d="M0 30C8 30 12 26 16 24M0 20C5 20 9 16 12 14M0 41C5 41 9 37 12 34" fill="none" stroke="#e8eef5" stroke-width="1" stroke-dasharray="1.6 2" opacity=".5"/>${SQUAD(c, I)}`,
    bat: c => `<g${st('--r1:24deg;--r2:-12deg;transform-origin:100% 30%', a('xa-sway', .3, 0, 'ease-in-out', 'alternate'))}><path d="M21 21C16 13 8 12 2 16c3 1 4 4 3 7 2-1 5-1 6 2 1-2 4-3 6-1 0-2 2-3 4-3z" fill="#1b1f27" stroke="#3b434d" stroke-width=".6"/></g><g${st('--r1:-24deg;--r2:12deg;transform-origin:0% 30%', a('xa-sway', .3, 0, 'ease-in-out', 'alternate'))}><path d="M27 21C32 13 40 12 46 16c-3 1-4 4-3 7-2-1-5-1-6 2-1-2-4-3-6-1 0-2-2-3-4-3z" fill="#1b1f27" stroke="#3b434d" stroke-width=".6"/></g>
      <path d="M19 15l1.6-6.4 3.4 4 3.4-4L29 15z" fill="#232833"/><ellipse cx="24" cy="22" rx="6.4" ry="8.4" fill="#232833" stroke="#3b434d" stroke-width=".6"/><path d="M18.8 19.2h4.4M24.8 19.2h4.4" stroke="#05070a" stroke-width="2.8" stroke-linecap="round"/><path d="M19 18.4h1.4M25 18.4h1.4" stroke="${c}" stroke-width=".7" stroke-linecap="round"/><path d="M22.4 25.6l.7 1.6.7-1.6M24.2 25.6l.7 1.6.7-1.6" fill="#fff"/><path d="M22 30v2.4M26 30v2.4" stroke="#3b434d" stroke-width="1"/>`
  });
  const COMP_K = Object.keys(COMP);
  const kindOf = r => COMP_K.includes(r.kind) ? r.kind : 'orb';
  /* how each companion moves (r.move overrides): orbit = circles the portrait · banner = roams the banner · page = follows the visitor over the profile page */
  const MOVE = { plane: 'orbit', orb: 'orbit', pen: 'orbit', k9: 'orbit', sat: 'orbit', dish: 'orbit', jelly: 'orbit', glider: 'banner', drone: 'banner', bat: 'banner', alien: 'banner', ufo: 'page', squad: 'page' };
  const moveOf = r => ['orbit', 'banner', 'page'].includes((r || {}).move) ? r.move : (MOVE[(r || {}).kind] || 'orbit');
  const WHERE = {
    orbit: ['Circles your portrait on your profile and your agent page (it passes behind you). Tap it: it reacts.', 'Tourne autour de ton portrait sur ton profil et ta page agent (il passe derrière toi). Touche-le : il réagit.'],
    banner: ['Roams your whole banner on your profile and your agent page, on a new route every lap.', 'Parcourt toute ta bannière sur ton profil et ta page agent, avec un nouveau trajet à chaque tour.'],
    page: ['Follows visitors across your whole profile page: flies along when they scroll, perches on the edges, waits at your portrait. Tap it: it reacts.', 'Accompagne les visiteurs sur toute ta page de profil : vole à côté quand ils défilent, se pose sur les bords, attend près de ton portrait. Touche-le : il réagit.']
  };
  const compWhere = r => WHERE[moveOf(r)];
  /* tile hints (still tiles): the shape of the movement behind the art */
  const HINT = {
    orbit: '<ellipse cx="24" cy="27" rx="25" ry="8" fill="none" stroke="#fff" stroke-opacity=".24" stroke-dasharray="2 3" transform="rotate(-10 24 27)"/>',
    banner: '<rect x="-7" y="5" width="62" height="38" rx="4" fill="none" stroke="#fff" stroke-opacity=".14" stroke-dasharray="2 3"/><path d="M-4 36C8 8 18 42 28 20S44 10 52 30" fill="none" stroke="#fff" stroke-opacity=".22" stroke-dasharray="1.5 3"/>',
    page: '<path d="M-6 46C2 30 14 50 20 36S34 2 54 4" fill="none" stroke="#fff" stroke-opacity=".24" stroke-dasharray="1 3" stroke-linecap="round"/><path d="M30 46h20" stroke="#fff" stroke-opacity=".3" stroke-width="1.4" stroke-linecap="round"/>'
  };
  const bodyArt = (k, c, I, i) => k === 'plane' ? PLANE(c) : k === 'glider' ? GLIDER(c) : k === 'squad' ? (i ? PLANE('#9aa4b2') : PLANE(c, 1)) : COMP[k](c, I);
  const bodyT = (x, y, deg, sx, sy) => `translate(${f(x)} ${f(y)}) rotate(${f(deg)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-24 -24)`;
  /* the still pose inside a banner (400×100 box): resting glider with a frozen curved wake, or a mascot hovering on the right */
  function banStill(k, c, I) {
    if (k === 'squad') return `<g class="fst"><path d="M70 74C130 72 170 46 226 42M60 60C110 58 150 34 206 30M60 88C110 86 150 62 206 56" fill="none" stroke="#e8eef5" stroke-width="1" stroke-dasharray="2 2.5" opacity=".4"/><g transform="${bodyT(240, 40, -10, .62, .62)}">${PLANE(c, 1)}</g><g transform="${bodyT(218, 28, -10, .5, .5)}">${PLANE('#9aa4b2')}</g><g transform="${bodyT(214, 54, -10, .5, .5)}">${PLANE('#9aa4b2')}</g></g>`;
    if (NOSE[k]) return `<g class="fst"><path d="M90 82C150 80 196 46 244 40" fill="none" stroke="${k === 'glider' ? c : '#e8eef5'}" stroke-width="1.4" stroke-linecap="round"${k === 'glider' ? '' : ' stroke-dasharray="1.8 2.8"'} opacity=".4"/><g transform="${bodyT(262, 38, -9, .82, .82)}">${bodyArt(k, c, I, 0)}</g></g>`;
    return `<g class="fst"><g transform="${bodyT(318, 44, 0, .8, .8)}">${COMP[k](c, I)}</g></g>`;
  }
  /* tiles / inspector: still art with the movement hint, or (animate) a live mini flight inside the tile */
  function companion(r, animate) { r = r || {}; const k = kindOf(r), I = U(), c = col(r.c1, '#7fe3c2'), mv = moveOf(r);
    if (animate || mv === 'banner') { kick();
      return `<svg class="eco-csv k-fly k-tile" viewBox="0 0 100 70" data-fly="${k}" data-mv="tile" data-tm="${mv === 'orbit' ? 'orbit' : 'route'}" data-c="${c}" aria-hidden="true" focusable="false">${mv === 'orbit' ? '<circle cx="50" cy="37" r="12" fill="#9aa4b2" fill-opacity=".14" stroke="#fff" stroke-opacity=".25"/><path d="M43 47q7-8 14 0" fill="#fff" fill-opacity=".12"/><circle cx="50" cy="35" r="4" fill="#fff" fill-opacity=".14"/>' : '<rect x="2" y="2" width="96" height="66" rx="7" fill="none" stroke="#fff" stroke-opacity=".12" stroke-dasharray="2 3"/>'}<g class="fst" transform="translate(26 11)">${HINT[mv]}${COMP[k](c, I)}</g></svg>`; }
    return `<svg class="eco-csv sc-still" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${HINT[mv]}${COMP[k](c, I)}</svg>`; }
  /* the profile hero asks where to put the companion: {at:'row'|'ban', html} */
  function compHost(r, live) { r = r || {}; const k = kindOf(r), mv = moveOf(r), c = col(r.c1, '#7fe3c2'), I = U();
    if (!live) return mv === 'banner' ? { at: 'ban', html: `<span class="eco-comp mv-roam still" aria-hidden="true"><svg class="eco-csv k-fly" viewBox="0 0 400 100" preserveAspectRatio="xMidYMid slice" focusable="false">${banStill(k, c, I)}</svg></span>` }
      : { at: 'row', html: `<span class="eco-comp still" aria-hidden="true"><svg class="eco-csv sc-still" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${COMP[k](c, I)}</svg></span>` };
    kick();
    if (mv === 'orbit') return { at: 'row', html: `<span class="eco-comp eco-anim mv-orbit" aria-hidden="true"><svg class="eco-csv k-fly" data-fly="${k}" data-mv="orbit" data-c="${c}" focusable="false"></svg></span>` };
    return { at: 'ban', html: `<span class="eco-comp eco-anim mv-roam" aria-hidden="true"><svg class="eco-csv k-fly" data-fly="${k}" data-mv="${mv}" data-c="${c}" viewBox="0 0 400 100" preserveAspectRatio="xMidYMid slice" focusable="false">${banStill(k, c, I)}</svg></span>` };
  }

  /* ---------- the flight engine: ONE requestAnimationFrame loop for every flyer on screen ----------
     Runs only while a flyer is visible (own IntersectionObserver) and not paused by the animation budget (.eco-off);
     otherwise it naps (one cheap check every 350 ms) and stops for good when no flyer is left in the page.
     Per frame and per body: one transform attribute + the trail (≤ 10 short paths). No listeners on window/document. */
  const FL = new Set(); let raf = 0, nap = 0, lastT = 0, nScan = 0, fio = null;
  const calmFx = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof calmNow === 'function' && !!calmNow()); } catch (e) { return false; } };
  const angd = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const TRAIL = {
    plane: { life: .9, K: 5, lines: [{ c: '#eef3f8', w: 1.7, op: .8, dash: '1.8 2.8', at: 'tail' }] },
    glider: { life: 1.5, K: 6, lines: [{ c: '#ffffff', w: .9, op: .55, at: 'tips' }, { c: '', w: 1.7, op: .6, at: 'tail' }] },
    squad: { life: .8, K: 4, lines: [{ c: '#e8eef5', w: 1, op: .55, dash: '2 2.4', at: 'tail' }] }
  };
  function wake() { if (raf || nap || !FL.size) return; lastT = performance.now(); raf = requestAnimationFrame(tick); }
  function kick() { setTimeout(scan, 0); setTimeout(scan, 450); }
  function scan() { document.querySelectorAll('svg[data-fly]:not([data-on])').forEach(adopt); wake(); }
  function adopt(svg) {
    svg.setAttribute('data-on', '1');
    const host = svg.closest('.eco-comp') || svg.parentElement, k = svg.dataset.fly, c = col(svg.dataset.c, '#7fe3c2'), still = calmFx();
    let mv = svg.dataset.mv;
    const F = { svg, host, k, c, nose: !!NOSE[k], vis: true, t: 0, mt: -9, W: 0, H: 0, bodies: [], tempo: 1, v: 0, om: 1, th: Math.random() * 6.3, rest: 0, restIn: 5 + Math.random() * 5, pk: false, re: null, still };
    if (mv === 'page') { const root = !still && host.closest('.ag-page, .page.me');
      if (root && !host.closest('.eco-prev, [data-czprev]')) { F.root = root; F.hero = host.closest('.eco-hero'); root.querySelectorAll(':scope > .eco-comp.mv-page').forEach(x => x.remove()); host.classList.add('mv-page'); host.style.left = '0px'; host.style.top = '0px'; root.appendChild(host); }
      else mv = 'banner'; }
    F.mode = mv === 'tile' ? (svg.dataset.tm === 'orbit' ? 'orbit' : 'route') : mv === 'banner' ? 'route' : mv;
    F.tile = mv === 'tile';
    if (still && F.mode !== 'orbit') return;                                   // reduced motion / calm: the still pose in the markup stays
    if (!F.tile) svg.removeAttribute('preserveAspectRatio');
    const n = k === 'squad' ? 3 : 1, I = U(), tr = TRAIL[k];
    let h = '';
    for (let i = 0; i < n; i++) if (tr) h += `<g class="ft">${tr.lines.map(L => Array.from({ length: tr.K }, (_, b) => { const q = (b + 1) / tr.K; return `<path fill="none" stroke="${L.c || c}" stroke-width="${f(L.w * (.35 + .65 * q) * 10) / 10}" stroke-opacity="${(L.op * Math.pow(q, 1.4)).toFixed(3)}" stroke-linecap="round"${L.dash ? ` stroke-dasharray="${L.dash}"` : ''}/>`; }).join('')).join('')}</g>`;
    for (let i = 0; i < n; i++) h += `<g class="fb">${bodyArt(k, c, I + i, i)}</g>`;
    svg.querySelectorAll('.fst').forEach(x => x.remove());
    svg.insertAdjacentHTML('beforeend', h);
    const fts = svg.querySelectorAll('.ft'), fbs = svg.querySelectorAll('.fb');
    for (let i = 0; i < n; i++) F.bodies.push({ el: fbs[i], w1: fbs[i].querySelector('.w1'), w2: fbs[i].querySelector('.w2'), x: 0, y: 0, h: 0, om: 0, vx: 0, vy: 0, dd: 0, init: false, hist: [], tp: tr && fts[i] ? [...fts[i].querySelectorAll('path')] : [], i, lag: 0 });
    F.lh = [];
    svg.__fl = F; FL.add(F);
    if (!fio) fio = new IntersectionObserver(es => { es.forEach(e => { if (e.target.__fl) e.target.__fl.vis = e.isIntersecting; }); wake(); });
    fio.observe(svg);
    if (still) { try { measure(F); step(F, 0.016); } catch (e) {} drop(F, true); }
  }
  function drop(F, keep) { FL.delete(F); if (fio) fio.unobserve(F.svg); F.svg.__fl = null; if (F.root && !keep) F.host.remove(); }
  function tick(now) {
    if (Q.skip('fl', now)) { raf = Q.raf(tick); return; }   // lite quality: ~30 fps (dt keeps adding up)
    raf = 0; const dt = Math.min(.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
    if (++nScan % 45 === 0) document.querySelectorAll('svg[data-fly]:not([data-on])').forEach(adopt);
    let run = 0;
    FL.forEach(F => {
      if (!F.svg.isConnected || (F.hero && !F.hero.isConnected)) { drop(F); return; }
      if (!F.vis || document.hidden || F.svg.closest('.eco-off')) return;
      run++; try { step(F, dt); } catch (e) { drop(F, true); EcoFX.flyErr = String(e && e.stack || e); }
    });
    if (!FL.size) return;
    if (run) raf = Q.raf(tick); else nap = setTimeout(() => { nap = 0; wake(); }, 350);
  }
  /* sizes and anchors, refreshed twice a second (cheap: two rects) */
  function measure(F) {
    F.mt = F.t; const sv = F.svg;
    if (F.tile) { F.W = 100; F.H = 70; F.ax = 50; F.ay = 37; F.R = 17; F.S = F.mode === 'orbit' ? 34 : (F.k === 'squad' ? 34 : F.nose ? 38 : 40); F.base = 34; return; }
    if (F.mode === 'page') { const rr = F.root.getBoundingClientRect(), hr = F.host.getBoundingClientRect();
      if (Math.abs(rr.left - hr.left) > .5 || Math.abs(rr.top - hr.top) > .5) { F.host.style.left = (parseFloat(F.host.style.left) || 0) + rr.left - hr.left + 'px'; F.host.style.top = (parseFloat(F.host.style.top) || 0) + rr.top - hr.top + 'px'; }
      const W = Math.round(rr.width), H = Math.round(rr.height);
      if (W !== F.W || H !== F.H) { F.host.style.width = W + 'px'; F.host.style.height = H + 'px'; sv.setAttribute('viewBox', `0 0 ${W} ${H}`); F.W = W; F.H = H; }
      F.rootTop = rr.top + (window.scrollY || 0); F.S = F.k === 'squad' ? 38 : 46; F.base = 230;
      F.spots = [...F.root.querySelectorAll('.eco-av, h2, h3, .ag-stats, .ag-act, .subtabs, .ag-card .flip, .eco-show, .eco-grid, .panel, .sec-head')].slice(0, 40); return; }
    if (F.mode === 'route') { const bn = F.host.previousElementSibling; if (bn && bn.classList.contains('eco-ban')) { const hh = bn.offsetHeight + 'px'; if (F.host.style.height !== hh) F.host.style.height = hh; } }
    const r = sv.getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height);
    if (W < 4 || H < 4) return;
    if (W !== F.W || H !== F.H) { const sx = F.W ? W / F.W : 1, sy = F.H ? H / F.H : 1;
      if (F.W) { const sc = p => { p.x *= sx; p.y *= sy; }; (F.wp || []).forEach(sc); (F.pl || []).forEach(sc); F.bodies.forEach(B => { B.x *= sx; B.y *= sy; B.hist.length = 0; }); F.lh.length = 0; }
      sv.setAttribute('viewBox', `0 0 ${W} ${H}`); F.W = W; F.H = H; }
    if (F.mode === 'orbit') { const av = F.host.parentElement && F.host.parentElement.querySelector('.eco-av');
      if (av) { const q = av.getBoundingClientRect(); F.ax = q.left - r.left + q.width / 2; F.ay = q.top - r.top + q.height / 2; F.R = q.width / 2; } else { F.ax = W / 2; F.ay = H / 2; F.R = 40; }
      F.S = F.R * (F.nose ? .95 : .8); return; }
    const big = H > 100 ? 1.15 : 1; F.S = (F.k === 'glider' ? 36 : F.k === 'squad' ? 27 : F.nose ? 30 : 34) * big; F.base = clamp(W * .3, 70, 170);
  }
  /* banner / tile routes: centripetal Catmull-Rom through random waypoints; a new "lap" of 4-6 waypoints (with loops,
     wing-overs and swoops) is appended whenever the path ahead runs short, so a route never repeats */
  function cr(p0, p1, p2, p3, t) {
    const d = (a, b) => Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)) || 1e-3, t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), u = t1 + (t2 - t1) * t;
    const L = (a, b, ta, tb) => ({ x: ((tb - u) * a.x + (u - ta) * b.x) / (tb - ta), y: ((tb - u) * a.y + (u - ta) * b.y) / (tb - ta) });
    const A1 = L(p0, p1, 0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3); return L(L(A1, A2, 0, t2), L(A2, A3, t1, t3), t1, t2);
  }
  function lap(F) {
    const W = F.W, H = F.H, mx = F.S * .55, my = F.S * .42, X0 = mx, X1 = W - mx, Y0 = my, Y1 = H - my, wp = F.wp;
    const cl = p => ({ x: clamp(p.x, X0, X1), y: clamp(p.y, Y0, Y1) }), push = p => { const l = wp[wp.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > F.S * .3) wp.push(p); };
    F.tempo = .85 + Math.random() * .4;
    const n = 4 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const L = wp[wp.length - 1], Pv = wp[wp.length - 2]; let dx = L.x - Pv.x, dy = L.y - Pv.y; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const roll = Math.random(), r = Math.min((Y1 - Y0) * .42, F.S * .95), sg = Math.random() < .5 ? 1 : -1, nx = -dy * sg, ny = dx * sg;
      if (roll < .22 && r > F.S * .4) {                                         // loop-the-loop
        const e = { x: L.x + dx * r, y: L.y + dy * r }, c = { x: e.x + nx * r, y: e.y + ny * r };
        if (c.x - r >= X0 && c.x + r <= X1 && c.y - r >= Y0 && c.y + r <= Y1 && e.x >= X0 && e.x <= X1 && e.y >= Y0 && e.y <= Y1) {
          const a0 = Math.atan2(e.y - c.y, e.x - c.x), s = (-Math.sin(a0) * dx + Math.cos(a0) * dy) >= 0 ? 1 : -1;
          push(e); for (let j = 1; j <= 4; j++) { const an = a0 + s * j * 1.2566; push({ x: c.x + Math.cos(an) * r, y: c.y + Math.sin(an) * r }); }
          push(cl({ x: e.x + dx * r * 1.3, y: e.y + dy * r * 1.3 })); continue; }
      }
      if (roll < .38) { push(cl({ x: L.x + dx * r * 1.4 + nx * r * .6, y: L.y + dy * r * 1.4 + ny * r * .6 })); push(cl({ x: L.x + nx * r * 1.6 - dx * r * .4, y: L.y + ny * r * 1.6 - dy * r * .4 })); continue; }   // wing-over
      if (roll < .58) { let sx = dx >= 0 ? 1 : -1; if (L.x + sx * W * .4 > X1 || L.x + sx * W * .4 < X0) sx = -sx;                                                         // swoop: dive low, climb high
        push(cl({ x: L.x + sx * W * .2, y: Y1 })); push(cl({ x: L.x + sx * W * .38, y: Y0 + (Y1 - Y0) * Math.random() * .3 })); continue; }
      let best = null, bs = -9;                                                 // cruise to a far point
      for (let j = 0; j < 8; j++) { const p = { x: X0 + Math.random() * (X1 - X0), y: Y0 + Math.random() * (Y1 - Y0) }, s = Math.abs(p.x - L.x) / W + .6 * Math.abs(p.y - L.y) / H + Math.random() * .3 - (Math.hypot(p.x - Pv.x, p.y - Pv.y) < W * .15 ? .5 : 0); if (s > bs) { bs = s; best = p; } }
      push(best);
    }
  }
  function ensure(F, need) {
    while (!F.pl.length || F.pl[F.pl.length - 1].d < need) {
      if (F.wp.length < F.bi + 3) lap(F);
      const w = F.wp, i = F.bi, p0 = w[i - 1], p1 = w[i], p2 = w[i + 1], p3 = w[i + 2];
      let last = F.pl[F.pl.length - 1] || { x: p1.x, y: p1.y, d: 0 }; if (!F.pl.length) F.pl.push(last);
      for (let j = 1; j <= 16; j++) { const q = cr(p0, p1, p2, p3, j / 16), d = last.d + Math.hypot(q.x - last.x, q.y - last.y); last = { x: q.x, y: q.y, d }; F.pl.push(last); }
      F.bi++; if (F.bi > 6) { F.wp.splice(0, F.bi - 2); F.bi = 2; }
    }
    while (F.pl.length > 3 && F.pl[1].d < F.s - 20) { F.pl.shift(); F.ki = Math.max(0, F.ki - 1); }
  }
  function at(F, s) { const P = F.pl; let i = F.ki; while (i < P.length - 2 && P[i + 1].d < s) i++; F.ki = i; const A = P[i], B = P[i + 1] || A, u = B.d > A.d ? clamp((s - A.d) / (B.d - A.d), 0, 1) : 0; return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u }; }
  /* the visitor's page: perch spots = top edges of headings/cards, the portrait; re-picked when one scrolls out of view */
  function pickSpot(F, y0, y1, avatarFirst) {
    const sy = window.scrollY || 0, off = F.rootTop - sy, rr = { left: F.host.getBoundingClientRect().left }, out = [];
    (F.spots || []).forEach(el => { if (!el.isConnected || el === (F.tg && F.tg.el)) return; const q = el.getBoundingClientRect(), y = q.top - off; if (q.width < 30) return;
      const av = el.classList.contains('eco-av'), p = av ? { x: q.right - rr.left - 2, y: y + F.S * .2 } : { x: q.left - rr.left + q.width * (.55 + Math.random() * .37), y: y - F.S * .46 };
      p.x = clamp(p.x, F.S * .5, F.W - F.S * .5); if (p.y > y0 + F.S * .3 && p.y < y1 - F.S * .3) out.push({ x: p.x, y: p.y, el, av }); });
    const av = out.find(o => o.av);
    if (avatarFirst && av) return av;
    if (!out.length) return { x: F.W - F.S * .8, y: (y0 + y1) / 2, el: null, hover: true };
    return out[Math.random() * out.length | 0];
  }
  function step(F, dt) {
    F.t += dt; if (F.t - F.mt > .5 || !F.W) measure(F); if (!F.W) return;
    const poke = F.host.classList.contains('poke'); if (poke && !F.pk) F.re = { t: 0, kind: Math.random() < .65 ? 0 : 1, sg: Math.random() < .5 ? 1 : -1 }; F.pk = poke;
    let re = null; if (F.re) { F.re.t += dt; const d = F.nose ? .95 : .7; if (F.re.t >= d) { F.re = null; if (F.mode === 'page') F.wait = 0; } else re = { u: F.re.t / d, kind: F.re.kind, sg: F.re.sg }; }
    const L = F.bodies[0]; let x, y, depth = 0;
    if (F.mode === 'orbit') {
      F.restIn -= dt; if (F.restIn < 0) { F.rest = 1 + Math.random() * 1.2; F.restIn = 7 + Math.random() * 7; } if (F.rest > 0) F.rest -= dt;
      const tg = (F.rest > 0 && !F.nose ? .12 : 1) * (1 + .3 * Math.sin(F.t * .43)); F.om += (tg - F.om) * Math.min(1, dt * 1.5);
      F.th += F.om * (F.nose ? 1.35 : 1) * dt;
      const R = F.tile ? F.R : F.R, rx = R * (1.06 + .08 * Math.sin(F.t * .21)), ry = R * (.38 + .07 * Math.sin(F.t * .17)), tl = -.3 + .08 * Math.sin(F.t * .11), ex = -Math.cos(F.th) * rx, ey = Math.sin(F.th) * ry;
      x = F.ax + R * (F.tile ? 0 : .12) + ex * Math.cos(tl) - ey * Math.sin(tl); y = F.ay - R * (F.tile ? .1 : .32) + ex * Math.sin(tl) + ey * Math.cos(tl) + Math.sin(F.t * 2.3) * R * .04; depth = Math.sin(F.th);
    } else if (F.mode === 'route') {
      if (!F.wp) { const p = { x: F.W * (.3 + Math.random() * .4), y: F.H * (.3 + Math.random() * .3) }, a0 = Math.random() * 6.3; F.wp = [{ x: p.x - Math.cos(a0) * 40, y: p.y - Math.sin(a0) * 40 }, p]; F.bi = 1; F.pl = []; F.s = 0; F.ki = 0; F.v = F.base * .8; }
      const dive = L.init ? Math.sin(L.h) : 0, tg = F.base * F.tempo * (1 + .45 * dive) * (1 - .3 * Math.min(1, Math.abs(L.om) / 4));
      F.v += (tg - F.v) * Math.min(1, dt * 1.8); F.s += F.v * dt; ensure(F, F.s + 80);
      ({ x, y } = at(F, F.s)); y += Math.sin(F.t * 2.1) * F.S * .025;
    } else {                                                                    // page
      const sy = window.scrollY || 0, off = F.rootTop - sy, y0 = Math.max(0, 64 - off), y1 = Math.min(F.H, innerHeight - off);
      if (!L.init) { const p = pickSpot(F, y0, y1, true); L.x = p.x; L.y = p.y; F.tg = p; F.wait = 2.5; F.sy = sy; F.idle = 0; F.n = 0; }
      F.idle = Math.abs(sy - F.sy) > 2 ? 0 : F.idle + dt; F.sy = sy; F.wait -= dt;
      const gone = !F.tg || F.tg.y < y0 || F.tg.y > y1 || (F.tg.el && !F.tg.el.isConnected), d0 = Math.hypot(F.tg.x - L.x, F.tg.y - L.y);
      if (gone || (F.wait <= 0 && d0 < F.S)) { F.n++; F.tg = pickSpot(F, y0, y1, F.idle > 6 || F.n % 4 === 0); F.wait = (F.tg.av ? 6 : 3) + Math.random() * 3; }
      let tx = F.tg.x, ty = F.tg.y; if (F.nose) { const a2 = F.t * 1.7; tx += Math.cos(a2) * F.S * .9; ty += Math.sin(a2) * F.S * .55; }     // planes can't perch: holding pattern
      const dx = tx - L.x, dy = ty - L.y, d = Math.hypot(dx, dy) || 1, want = Math.min(F.base * (d > 160 ? 1.3 : 1), d * 2.4), acc = Math.min(1, dt * 4.5);
      L.vx += (dx / d * want - L.vx) * acc; L.vy += (dy / d * want - L.vy) * acc;
      if (d > 40) { F.wa = (F.wa || 0) + (Math.random() - .5) * dt * 8; L.vx += Math.cos(F.wa) * 60 * dt; L.vy += Math.sin(F.wa) * 60 * dt; }
      x = L.x + L.vx * dt; y = L.y + L.vy * dt;
      if (!F.nose && d < 6) y += Math.sin(F.t * 2.6) * 1.2;                     // perched: breathing bob
      y = clamp(y, F.S * .4, F.H - F.S * .4); x = clamp(x, F.S * .4, F.W - F.S * .4);
    }
    if (F.mode === 'route') { x = clamp(x, F.S * .3, F.W - F.S * .3); y = clamp(y, F.S * .25, F.H - F.S * .25); }
    // the tap reaction: nose-first = loop-the-loop or dive-and-recover; mascots = hop + spin
    let rot = 0, sca = 1;
    if (re) { const u = re.u, e = Math.sin(Math.PI * u);
      if (F.nose && !re.kind) { const ph = u * 6.2832, hx = Math.cos(L.h), hy = Math.sin(L.h), R = F.S * .55; x += R * (Math.sin(ph) * hx - (1 - Math.cos(ph)) * hy * re.sg); y += R * (Math.sin(ph) * hy + (1 - Math.cos(ph)) * hx * re.sg); sca = 1 + .3 * e; }
      else if (F.nose) { sca = 1 - .35 * e; y += F.S * .3 * e; }
      else { y -= F.S * .45 * e; rot = 360 * (u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2); sca = 1 + .15 * e; } }
    pose(F, L, x, y, dt, depth, rot, sca);
    if (F.k === 'squad') wingmen(F, dt, re ? sca : 1);
    if (F.mode === 'orbit' && !F.tile) { const z = depth > 0 ? '4' : '1'; if (F.host.style.zIndex !== z) F.host.style.zIndex = z; }
  }
  /* squadron: the two wingmen fly the leader's path a little later, offset to each side; now and then one lags behind and catches up */
  function wingmen(F, dt, sca) {
    const L = F.bodies[0], LH = F.lh; LH.push({ x: L.x, y: L.y, h: L.h, t: F.t }); while (LH.length > 2 && F.t - LH[0].t > 2.2) LH.shift();
    F.lagIn = (F.lagIn == null ? 6 : F.lagIn) - dt; if (F.lagIn < 0) { F.lagIn = 8 + Math.random() * 7; F.lagT = 0; F.lagW = 1 + (Math.random() * 2 | 0); }
    if (F.lagT != null) { F.lagT += dt; if (F.lagT > 4) F.lagT = null; }
    for (let i = 1; i < F.bodies.length; i++) { const B = F.bodies[i]; let dl = .3;
      if (F.lagT != null && F.lagW === i) dl += .55 * Math.sin(Math.PI * Math.min(1, F.lagT / 4));
      const t = F.t - dl; let j = LH.length - 1; while (j > 0 && LH[j - 1].t > t) j--; const A = LH[Math.max(0, j - 1)], Bq = LH[j], u = Bq.t > A.t ? clamp((t - A.t) / (Bq.t - A.t), 0, 1) : 1;
      const px = A.x + (Bq.x - A.x) * u, py = A.y + (Bq.y - A.y) * u, h = A.h + angd(Bq.h, A.h) * u, side = (i === 1 ? -1 : 1) * F.S * .62, back = -F.S * .35;
      pose(F, B, px - Math.sin(h) * side + Math.cos(h) * back, py + Math.cos(h) * side + Math.sin(h) * back, dt, 0, 0, sca * .8); }
  }
  function pose(F, B, x, y, dt, depth, rot, sca) {
    if (!B.init) { B.x = x; B.y = y; B.init = true; B.h = F.mode === 'route' ? 0 : B.h; }
    const vx = dt ? (x - B.x) / dt : 0, vy = dt ? (y - B.y) / dt : 0, sp = Math.hypot(vx, vy);
    if (sp > F.S * .15) { const nh = B.h + angd(Math.atan2(vy, vx), B.h) * Math.min(1, dt * 12); B.om += (angd(nh, B.h) / (dt || 1) - B.om) * Math.min(1, dt * 6); B.h = nh; } else B.om *= .9;
    B.vxs = (B.vxs || 0) + (vx - (B.vxs || 0)) * Math.min(1, dt * 5);
    B.x = x; B.y = y;
    let s = F.S / 48 * sca; if (F.mode === 'orbit') s *= .84 + .12 * (depth + 1);
    if (F.nose) { const bk = clamp(B.om / 3.2, -1, 1);
      B.el.setAttribute('transform', bodyT(x, y, B.h * 57.2958 + rot, s, s * (1 - .5 * Math.abs(bk))));
      if (B.w1) { B.w1.setAttribute('opacity', (Math.max(0, -bk) * .45).toFixed(2)); B.w2.setAttribute('opacity', (Math.max(0, bk) * .45).toFixed(2)); }
    } else { let fx = 1; if (EXT.flip[F.k]) { if (B.vxs < -F.S * .25) B.ft = -1; else if (B.vxs > F.S * .25) B.ft = 1; B.fs = (B.fs == null ? 1 : B.fs) + ((B.ft || 1) - (B.fs == null ? 1 : B.fs)) * Math.min(1, dt * 7); fx = Math.abs(B.fs) < .08 ? (B.fs < 0 ? -.08 : .08) : B.fs; }   // EXT.flip: turns around smoothly
      B.el.setAttribute('transform', bodyT(x, y, clamp(B.vxs / (F.S * 4), -1, 1) * 14 + rot, s * fx, s)); }
    if (F.tile && F.mode === 'orbit') { const o = depth < 0 ? '.55' : '1'; if (B.el.getAttribute('opacity') !== o) B.el.setAttribute('opacity', o); }
    if (B.tp.length && (B.fr = (B.fr || 0) + 1) % 2) trail(F, B, s);              // the wake is redrawn every other frame (measured: −25 % paint)
  }
  /* world-space wake: samples of the tail / wing tips, drawn as K paths that fade with age (dashes anchored to the distance flown) */
  function trail(F, B, s) {
    const T = TRAIL[F.k], H = B.hist, c = Math.cos(B.h), sn = Math.sin(B.h), tx = x => x, now = F.t, bk = 1 - .5 * Math.min(1, Math.abs(B.om) / 3.2);
    const tail = { x: B.x - c * 10 * s, y: B.y - sn * 10 * s }, l = H[H.length - 1];
    if (!l || Math.hypot(tail.x - l.x, tail.y - l.y) > .7) { if (l) B.dd += Math.hypot(tail.x - l.x, tail.y - l.y);
      const wx = -13 * s, wy = 16 * s * bk; H.push({ x: tail.x, y: tail.y, t: now, d: B.dd, ax: B.x + c * wx - sn * wy, ay: B.y + sn * wx + c * wy, bx: B.x + c * wx + sn * wy, by: B.y + sn * wx - c * wy }); }
    while (H.length && now - H[0].t > T.life) H.shift();
    const K = T.K, parts = Array.from({ length: K }, () => []);
    H.forEach(q => parts[Math.min(K - 1, Math.max(0, Math.floor((1 - (now - q.t) / T.life) * K)))].push(q));
    let pi = 0; void tx;
    T.lines.forEach(Ln => { for (let b = 0; b < K; b++) { const pts = parts[b].concat(parts[b + 1] && parts[b + 1][0] ? [parts[b + 1][0]] : []), p = B.tp[pi++]; if (!p) continue;
      if (pts.length < 2) { p.setAttribute('d', ''); continue; }
      const P = (k1, k2) => 'M' + pts.map(q => f(q[k1]) + ' ' + f(q[k2])).join('L');
      p.setAttribute('d', Ln.at === 'tips' ? P('ax', 'ay') + P('bx', 'by') : P('x', 'y'));
      if (Ln.dash) p.setAttribute('stroke-dashoffset', f(pts[0].d % 1000)); } });
  }

  /* ---------- stickers (64×64): die-cut with a white border and a drop shadow; holo foil on rare and up ---------- */
  const KN = 'M12 38.5c-.5-8 1.5-13 6.5-16.5-2.5-1-5.5-2-7-4.5l5-6.5 3-.5c1.5-3.5 4-4.5 5-4.5 3 1.5 4 3.5 4.5 5 6 3 10.5 9.5 10 27z';
  const STK = {
    eye: { o: 'M32 6a26 26 0 1 1 0 52a26 26 0 1 1 0-52z', art: (c, I) => `<circle cx="32" cy="32" r="26" fill="#10161e"/><path id="${I}ar" d="M12 34a20 20 0 0 1 40 0" fill="none"/><text font-family="monospace" font-size="6.4" font-weight="900" fill="#e8eaee" letter-spacing="1"><textPath href="#${I}ar" startOffset="50%" text-anchor="middle">I SAW NOTHING</textPath></text><path d="M16 40q16-14 32 0q-16 12-32 0z" fill="#f4f1ea"/><circle cx="32" cy="40" r="5.2" fill="${c}"/><circle cx="32" cy="40" r="2.4" fill="#05070a"/><circle cx="30.6" cy="38.6" r="1" fill="#fff"/>` },
    saucer: { o: 'M10 38c0-6 8-10 14-11 1-7 5-11 8-11s7 4 8 11c6 1 14 5 14 11 0 5-10 9-22 9s-22-4-22-9z', art: (c, I) => `<defs>${saucerDefs(I)}</defs><g transform="translate(32 36) scale(1.55)">${saucer(I, c, 0)}</g><path d="M26 46l12 0 4 12h-20z" fill="${c}" opacity=".35"/>` },
    neuralyzer: { o: 'M10 40l26-26c3-3 8-3 11 0l3 3c3 3 3 8 0 11l-26 26c-3 3-8 3-11 0l-3-3c-3-3-3-8 0-11z', art: (c, I) => `<defs><linearGradient id="${I}ch" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".5" stop-color="#7f8a97"/><stop offset="1" stop-color="#d5dbe2"/></linearGradient></defs><g transform="rotate(-45 32 32)"><rect x="12" y="27" width="40" height="10" rx="4.6" fill="url(#${I}ch)"/><rect x="12" y="26" width="7" height="12" rx="2" fill="url(#${I}ch)" stroke="#3b434d" stroke-width=".5"/><circle cx="12.5" cy="32" r="3.4" fill="#0a1a20" stroke="#cfe8ef" stroke-width=".6"/><rect x="28" y="24.6" width="5" height="2.6" rx="1.2" fill="#e5484d"/></g>${flare(13, 13, 9, '#fff')}${flare(13, 13, 5, c)}` },
    shades: { o: 'M6 24h52v6c0 10-6 16-13 16s-11-6-12-12h-2c-1 6-5 12-12 12S6 40 6 30z', art: () => `<path d="M8 26h48M9 26c0 9 5 17 11 17s10-7 10-14v-3M55 26c0 9-5 17-11 17s-10-7-10-14v-3" fill="#05070a" stroke="#05070a" stroke-width="3" stroke-linejoin="round"/><path d="M13 30l6-3M14 35l10-6M39 30l6-3M40 35l10-6" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>` },
    secret: { o: 'M6 18l52-6 2 28-52 8z', art: (c) => `<path d="M6 18l52-6 2 28-52 8z" fill="#f1ece0"/><g transform="rotate(-6 32 30)"><rect x="11" y="19" width="42" height="20" rx="2" fill="none" stroke="${c}" stroke-width="2.4"/><text x="32" y="27.4" font-family="monospace" font-size="7" font-weight="900" text-anchor="middle" fill="${c}">TOP</text><text x="32" y="35.6" font-family="monospace" font-size="7" font-weight="900" text-anchor="middle" fill="${c}">SECRET</text></g>` },
    alien: { o: 'M32 4C16 4 10 16 12 26c2 12 12 24 20 26 8-2 18-14 20-26C54 16 48 4 32 4z', art: (c) => `<path d="M32 6C18 6 13 16 14 26c2 11 11 22 18 24 7-2 16-13 18-24C51 16 46 6 32 6z" fill="${c}"/><path d="M18 26q5-7 12 0q-3 9-12 0zM46 26q-5-7-12 0q3 9 12 0z" fill="#05070a"/><circle cx="22" cy="25" r="1.4" fill="#fff"/><circle cx="42" cy="25" r="1.4" fill="#fff"/><path d="M29 38q3 2 6 0" fill="none" stroke="#1d3a1d" stroke-width="1.2" stroke-linecap="round"/><path d="M22 12q10-5 20 0" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1.4"/>` },
    coffee: { o: 'M12 20h34v8h4c5 0 8 4 8 8s-3 8-8 8h-5c-2 6-7 10-14 10h-6c-8 0-13-6-13-14z', art: (c) => `<path d="M14 22h30v16c0 8-5 13-12 13h-6c-7 0-12-5-12-13z" fill="#f4f1ea" stroke="#3b2414" stroke-width="1.4"/><path d="M44 29h4c3.5 0 5.5 3 5.5 6s-2 6-5.5 6h-4" fill="none" stroke="#3b2414" stroke-width="2.4"/><rect x="14" y="22" width="30" height="5" fill="#5a3a20"/><text x="29" y="41" font-family="monospace" font-size="8" font-weight="900" text-anchor="middle" fill="${c}">BIB</text><path d="M22 18q-3-4 0-8M30 18q-3-4 0-8M38 18q-3-4 0-8" fill="none" stroke="#9aa4b2" stroke-width="1.4" stroke-linecap="round"/>` },
    knight: { o: 'M32 4l22 8v18c0 14-10 24-22 30C20 54 10 44 10 30V12z', art: (c) => `<path d="M32 6l20 7v17c0 13-9 22-20 28-11-6-20-15-20-28V13z" fill="#10161e" stroke="${c}" stroke-width="1.6"/><g transform="translate(13 11) scale(.85)"><path d="${KN}" fill="#f2efe6" stroke="#14181f" stroke-width="1.6" stroke-linejoin="round"/><circle cx="21" cy="14.5" r="1.5" fill="#14181f"/></g>` },
    fiftyone: { o: 'M32 3l24 10v19c0 14-11 24-24 29C19 56 8 46 8 32V13z', art: (c) => `<path d="M32 5l22 9v18c0 13-10 22-22 27C20 54 10 45 10 32V14z" fill="#2b2014"/><path d="M32 5l22 9v18c0 13-10 22-22 27C20 54 10 45 10 32V14z" fill="none" stroke="${c}" stroke-width="1.6"/><text x="32" y="40" font-family="monospace" font-size="22" font-weight="900" text-anchor="middle" fill="${c}">51</text><path d="M20 47h24" stroke="${c}" stroke-width="1.2"/>${flare(21, 17, 3, c)}${flare(43, 17, 3, c)}${flare(32, 13, 3.6, c)}` },
    radar: { o: 'M32 5a27 27 0 1 1 0 54a27 27 0 1 1 0-54z', art: (c) => `<circle cx="32" cy="32" r="26" fill="#031a12"/><circle cx="32" cy="32" r="17" fill="none" stroke="${c}" stroke-opacity=".5"/><circle cx="32" cy="32" r="8" fill="none" stroke="${c}" stroke-opacity=".5"/><path d="M6 32h52M32 6v52" stroke="${c}" stroke-opacity=".35"/><path d="M32 32L52 15A26 26 0 0 1 58 32Z" fill="${c}" opacity=".45"/><circle cx="44" cy="22" r="2.2" fill="#ffd36b"/><circle cx="20" cy="40" r="1.6" fill="${c}"/>` },
    planet: { o: 'M32 12a20 20 0 0 1 19 14c6 1 10 3 10 6s-4 5-10 6a20 20 0 0 1-38 0c-6-1-10-3-10-6s4-5 10-6a20 20 0 0 1 19-14z', art: (c, I) => `<defs><linearGradient id="${I}p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#2a1a4a"/></linearGradient></defs><circle cx="32" cy="32" r="18" fill="url(#${I}p)"/><path d="M15 28h34M14 35h36" stroke="#fff" stroke-opacity=".18" stroke-width="2.4"/><ellipse cx="32" cy="32" rx="27" ry="5.4" fill="none" stroke="#f1d9b5" stroke-width="2.4"/><path d="M14 31a18 18 0 0 1 36 0" fill="url(#${I}p)"/><path d="M15 28h34" stroke="#fff" stroke-opacity=".18" stroke-width="2.4"/>` },
    bolt: { o: 'M36 3L12 36h16l-6 25 30-36H36z', art: (c) => `<path d="M35 6L15 34h15l-5 22 24-30H34z" fill="${c}" stroke="#7a5a00" stroke-width="1.2" stroke-linejoin="round"/><path d="M33 10L20 30h6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.6"/>` },
    star: { o: 'M32 3l8 18 20 2-15 13 5 20-18-11-18 11 5-20L4 23l20-2z', art: (c, I) => `<defs><linearGradient id="${I}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4c9"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="#8a5a12"/></linearGradient></defs><path d="M32 6l7 16 18 2-13 12 4 18-16-10-16 10 4-18L7 24l18-2z" fill="url(#${I}g)" stroke="#6b430b" stroke-width="1"/><text x="32" y="38" font-family="monospace" font-size="6.6" font-weight="900" text-anchor="middle" fill="#3a2508">AGENT</text>` },
    bib: { o: 'M8 18c0-6 5-10 11-10h26c6 0 11 4 11 10v24c0 6-5 10-11 10H19c-6 0-11-4-11-10z', art: (c) => `<rect x="10" y="10" width="44" height="40" rx="9" fill="#05070a"/><text x="32" y="38" font-family="monospace" font-size="17" font-weight="900" text-anchor="middle" fill="${c}" letter-spacing="1">BIB</text><path d="M16 44h32" stroke="${c}" stroke-width="1.4"/><text x="32" y="20" font-family="monospace" font-size="4.6" font-weight="700" text-anchor="middle" fill="#e8eaee" letter-spacing="1.4">BED IN BLACK</text>` },
    term: { o: 'M6 14c0-4 3-7 7-7h38c4 0 7 3 7 7v34c0 4-3 7-7 7H13c-4 0-7-3-7-7z', art: (c) => `<rect x="8" y="9" width="48" height="44" rx="5" fill="#05110c"/><rect x="8" y="9" width="48" height="8" rx="4" fill="#1b232b"/><circle cx="14" cy="13" r="1.4" fill="#ff5f56"/><circle cx="19" cy="13" r="1.4" fill="#ffbd2e"/><circle cx="24" cy="13" r="1.4" fill="#27c93f"/><text x="13" y="36" font-family="monospace" font-size="13" font-weight="900" fill="${c}">&gt;</text><rect x="24" y="31" width="9" height="3" fill="${c}"${st('--o:0', a('xa-blink', 1, 0, 'steps(1)'))}/>` },
    hole: { o: 'M32 5a27 27 0 1 1 0 54a27 27 0 1 1 0-54z', art: (c) => `<circle cx="32" cy="32" r="26" fill="#05030a"/><ellipse cx="32" cy="34" rx="24" ry="6" fill="none" stroke="${c}" stroke-width="3.4"/><path d="M19 33a13 13 0 0 1 26 0" fill="none" stroke="#fff2d6" stroke-width="2"/><circle cx="32" cy="33" r="8.4" fill="#000" stroke="#fff2d6" stroke-width=".8"/><path d="M8 35a24 6 0 0 0 48 0" fill="none" stroke="${c}" stroke-width="3.4"/>` }
  };
  const STK_K = Object.keys(STK);
  function sticker(r, holo, animate) { r = r || {}; const k = STK_K.includes(r.kind) ? r.kind : 'bib', S = STK[k], I = U(), c = col(r.c1, '#7fe3c2');
    return `<svg class="eco-ssv${animate ? '' : ' sc-still'}" viewBox="-2 -2 68 68" aria-hidden="true" focusable="false"><defs><clipPath id="${I}cl"><path d="${S.o}"/></clipPath>${holo ? `<linearGradient id="${I}h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad9"/><stop offset=".25" stop-color="#ffd36b"/><stop offset=".5" stop-color="#7fe3c2"/><stop offset=".75" stop-color="#6bc6ff"/><stop offset="1" stop-color="#c58bff"/></linearGradient><linearGradient id="${I}sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` : ''}</defs>
      <path d="${S.o}" fill="#000" stroke="#000" stroke-width="7" stroke-linejoin="round" opacity=".35" transform="translate(1.2 2.2)"/><path d="${S.o}" fill="#fbfaf6" stroke="#fbfaf6" stroke-width="7" stroke-linejoin="round"/>
      <g clip-path="url(#${I}cl)"><path d="${S.o}" fill="#1a2028"/>${S.art(c, I)}${holo ? `<rect x="0" y="0" width="64" height="64" fill="url(#${I}h)" opacity=".26" style="mix-blend-mode:color-dodge"/><rect x="-30" y="-10" width="18" height="90" fill="url(#${I}sw)" opacity=".6" transform="rotate(20 32 32)"${st('--x1:0px;--x2:110px', a('xa-glint', 3.2, 0, 'ease-in-out'))}/>` : ''}</g></svg>`; }

  /* ---------- badges: SVG medals (shape + enamel + icon), animated shine on legendary ---------- */
  const BSH = { shield: 'M20 2l15 6v12c0 9-7 15-15 18C12 35 5 29 5 20V8z', star: 'M20 1l5.4 11.6 12.6 1.4-9.4 8.6 2.6 12.4L20 28.8 8.8 35l2.6-12.4L2 14l12.6-1.4z', hex: 'M20 1l17 9.5v19L20 39 3 29.5v-19z', circle: 'M20 2a18 18 0 1 1 0 36a18 18 0 1 1 0-36z', diamond: 'M20 1l19 19-19 19L1 20z', chevron: 'M4 6h32v20L20 38 4 26z', wing: 'M20 8c4-5 10-6 18-5-2 6-5 10-10 12 2 3 2 7-1 11-2 4-5 7-7 10-2-3-5-6-7-10-3-4-3-8-1-11C7 13 4 9 2 3c8-1 14 0 18 5z' };
  const BIC = {
    ufo: '<ellipse cx="20" cy="22" rx="10" ry="3" /><path d="M15 21q0-6 5-6t5 6z"/>', eye: '<path d="M9 20q11-10 22 0q-11 9-22 0z"/><circle cx="20" cy="20" r="3" fill="#000" opacity=".55"/>',
    star: '<path d="M20 10l2.9 6.2 6.7.7-5 4.6 1.4 6.6L20 24.8l-6 3.3 1.4-6.6-5-4.6 6.7-.7z"/>', bolt: '<path d="M22 9l-9 13h7l-3 10 10-13h-7z"/>',
    knight: '<path d="M13 28.5C14.5 24.5 15.5 22.5 18.2 20.6 16.4 22.8 14 24.8 11.8 23.7 10.8 23 11 22 11.4 21.4 13 17.5 15.5 13.2 19.6 10.8L20.6 8.2 22.4 10.6C26.6 13 28.6 19 27.2 28.5Z"/><rect x="12" y="29.2" width="16" height="2.6" rx="1"/><circle cx="17" cy="16.2" r="1.15" fill="#000" fill-opacity=".6"/>', coffee: '<path d="M12 15h14v8c0 4-3 6-7 6s-7-2-7-6zM26 17h2c2 0 3 1.5 3 3s-1 3-3 3h-2"/>',
    planet: '<circle cx="20" cy="20" r="6.5"/><ellipse cx="20" cy="20" rx="12" ry="3" fill="none" stroke="currentColor" stroke-width="1.6"/>', key: '<circle cx="15" cy="20" r="5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M19 20h12v3M27 20v3"/>',
    radar: '<path d="M20 20L29 13A11 11 0 0 1 31 20Z"/><circle cx="20" cy="20" r="10" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="20" cy="20" r="5" fill="none" stroke="currentColor" stroke-width="1.2"/>',
    flame: '<path d="M20 9c3 5 8 8 8 14a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 5 3 5-1-4 0-8 1-11z"/>', crown: '<path d="M10 27l-1-12 6 5 5-8 5 8 6-5-1 12z"/>',
    chip: '<rect x="13" y="13" width="14" height="14" rx="2"/><path d="M16 10v3M20 10v3M24 10v3M16 27v3M20 27v3M24 27v3M10 16h3M10 20h3M10 24h3M27 16h3M27 20h3M27 24h3" stroke="currentColor" stroke-width="1.4"/>',
    dna: '<path d="M14 10q12 10 0 20M26 10q-12 10 0 20" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 14h10M16 20h8M15 26h10" stroke="currentColor" stroke-width="1.2"/>', moon: '<path d="M24 10a10 10 0 1 0 6 16a8 8 0 1 1-6-16z"/>'
  };
  function badge(r, shine) { r = r || {}; const shp = BSH[r.shape] || BSH.shield, ic = BIC[r.icon] || BIC.star, I = U(), c1 = col(r.c1, '#d4af37'), c2 = col(r.c2, '#10161e'), c3 = col(r.c3, c1);
    return `<svg class="eco-bsv" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><defs><linearGradient id="${I}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="${c1}"/><stop offset=".7" stop-color="${c1}"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
      <clipPath id="${I}c"><path d="${shp}"/></clipPath><linearGradient id="${I}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      ${r.shape === 'circle' ? `<path d="M12 30l-4 9 5-2 3 4 4-9zM28 30l4 9-5-2-3 4-4-9z" fill="${c2}" stroke="${c1}" stroke-width=".8"/>` : ''}
      <path d="${shp}" fill="url(#${I}m)"/><g clip-path="url(#${I}c)"><path d="${shp}" fill="${c2}" transform="translate(20 20) scale(.8) translate(-20 -20)"/><g fill="${c3}" color="${c3}">${ic}</g>
      ${shine ? `<rect x="-14" y="-4" width="9" height="48" fill="url(#${I}s)" transform="rotate(20 20 20)"${st('--x1:0px;--x2:60px', a('xa-glint', 3, 0, 'ease-in-out'))}/>` : ''}</g></svg>`; }

  /* ---------- profile effects: particle kinds ---------- */
  const FXK = ['particles', 'embers', 'snow', 'bubbles', 'binary', 'stars', 'sparks', 'confetti', 'pixels', 'pings', 'rain', 'petals'];
  function effect(r, animate) { r = r || {}; const k = FXK.includes(r.kind) ? r.kind : 'particles', n = Math.round(num(r.count, 1, 22, 12)), c1 = col(r.c1, '#ffd36b'), c2 = col(r.c2, c1), R = rng(hash(k + c1));
    if (EXT.effect[k]) return EXT.effect[k](r, animate);
    const CONF = ['#ff4d6d', '#ffd36b', '#7fe3c2', '#4dd0ff', '#b48cff'];
    let s = ''; for (let i = 0; i < n; i++) { const x = f(rr(R, 2, 98)), y = f(rr(R, 4, 90)), sz = f(rr(R, 2.4, 6)), d = f(-rr(R, 0, 5)), t = f(rr(R, 2.2, 5.5)), rot = Math.round(rr(R, 0, 360)), c = k === 'confetti' ? pick(R, CONF) : (i % 3 ? c1 : c2);
      s += `<i style="--x:${x}%;--y:${y}%;--s:${sz}px;--d:${d}s;--t:${t}s;--r:${rot}deg;--c:${c};--dx:${f(rr(R, -24, 24))}px">${k === 'binary' ? (R() < .5 ? '0' : '1') : ''}</i>`; }
    return `<span class="eco-fx k-${k}${animate ? ' an-fx eco-anim' : ''}" style="--c1:${c1};--c2:${c2}" aria-hidden="true">${s}</span>`; }

  /* ---------- theme ambients, card patterns, board textures (CSS strings from fixed tables only) ---------- */
  const AMB = ['bubbles', 'stars', 'grid', 'scan', 'aurora', 'embers', 'rain', 'hex', 'circuit', 'nebula', 'topo', 'noir'];
  const TEX = {
    marble: 'radial-gradient(120% 60% at 20% 30%,rgba(255,255,255,.18),transparent 60%),linear-gradient(115deg,transparent 40%,rgba(0,0,0,.12) 42%,transparent 46%,transparent 70%,rgba(255,255,255,.1) 72%,transparent 75%)',
    wood: 'repeating-linear-gradient(90deg,rgba(0,0,0,.08) 0 2px,transparent 2px 7px,rgba(255,255,255,.05) 7px 8px,transparent 8px 13px)',
    grid: 'linear-gradient(rgba(255,255,255,.1) 1px,transparent 1px) 0 0/25% 25%,linear-gradient(90deg,rgba(255,255,255,.1) 1px,transparent 1px) 0 0/25% 25%',
    holo: 'linear-gradient(135deg,rgba(255,122,217,.18),rgba(255,211,107,.12),rgba(127,227,194,.16),rgba(107,198,255,.18),rgba(197,139,255,.16))',
    carbon: 'linear-gradient(45deg,rgba(255,255,255,.07) 25%,transparent 25% 75%,rgba(255,255,255,.07) 75%) 0 0/6px 6px,linear-gradient(45deg,rgba(255,255,255,.07) 25%,transparent 25% 75%,rgba(255,255,255,.07) 75%) 3px 3px/6px 6px',
    scan: 'repeating-linear-gradient(0deg,rgba(255,255,255,.08) 0 1px,transparent 1px 3px)',
    felt: 'radial-gradient(rgba(255,255,255,.07) 1px,transparent 1.5px) 0 0/4px 4px',
    hex: 'radial-gradient(circle at 50% 50%,transparent 55%,rgba(255,255,255,.12) 57%,transparent 62%) 0 0/50% 50%'
  };
  const boardTex = k => TEX[k] || 'none';
  /* ---------- 08 · LIVE BANNERS (interactive banner scenes, roadmap batch A) ----------
     Eight scenes you can play with: neuralyzer flash (tap), searchlight (drag / mouse), tilt parallax (phone tilt / mouse / drag),
     hacker terminal (tap), live circuit (drag the spark), seahorse reef (tap = bubbles, hold = the seahorse comes), fingerprint
     scanner (hold), day/night (tap). Plus a gentle tilt on the agent card (.flip on the page).
     ONE helper ("Live", bottom of this file) does all the input: pointer events on the banner box only, passive listeners,
     touch-action pan-y (vertical swipes still scroll the page), no preventDefault (links and taps around keep working).
     A scene is live only when it was drawn animated (scene(..., still=false): inside the animation budget, not calm, not reduced
     motion); it pauses with .eco-off (budget) and off-screen (IntersectionObserver); one rAF loop runs only while something moves.
     Everything sits in this block (names prefixed lv) so it cannot clash with the other EcoFX files. Test hooks: window.EcoLive. */
  {
    const lvT = (en, fr) => { try { return typeof L === 'function' ? L(en, fr) : en; } catch (e) { return en; } };
    const lvCl = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
    const lvO = v => (Math.round(v * 1000) / 1000).toString();
    const lvE = { out: t => 1 - Math.pow(1 - t, 3), io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, back: t => { const c = 1.9, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };
    const LV = {};                                   // kind → controller { init, tap, down, drag, hover, hold, release, leave, frame }
    const lvRoot = (kind, body) => `<g class="lv lv-${kind}" data-lv="${kind}">${body}</g>`;
    const lvVib = p => { try { if (typeof FX !== 'undefined' && FX.vibrate) FX.vibrate(p); } catch (e) {} };

    /* ===== 1. "Look here": an agent on a night street; tap = he raises the neuralyzer, ONE soft radial flash, the witnesses forget ===== */
    SC['lv-neuralyzer'] = { anim: true, live: 'neuralyzer', d: { a: '#c9f6ff', b: '#7fe3c2', c: '#142036', g1: '#03050a', g2: '#18233c' }, f(p, R, I) {
      const cool = ['#9fd6ff', '#c8ecff', '#7fe3c2', '#ffd98a'];
      const person = (x, s, cap) => `<g transform="translate(${x} 90) scale(${s})">
          <ellipse cx="0" cy="0" rx="8" ry="1.4" fill="#000" opacity=".45"/>
          <path d="M-3.6-16L-4.2-.6h3L-.4-14zM.4-14L1.4-.6h3L3.8-16z" fill="#0b1220"/>
          <path d="M-5.4-31Q-6.4-23-4.6-15h9.4Q6.6-23 5.4-31Q3-33 0-33T-5.4-31z" fill="${cap ? '#1c2a44' : '#2a1d36'}"/>
          <path d="M5.2-30.4Q6.8-24 5.6-17.5" stroke="#ffd98a" stroke-opacity=".35" stroke-width=".8" fill="none"/>
          <path d="M-5.2-30Q-7-23-6-17.6h1.6Q-5-23-3.8-29z" fill="#141d30"/>
          <rect x="-1.4" y="-35.4" width="2.8" height="3" fill="#c48e6c"/>
          <ellipse cx=".4" cy="-38.6" rx="3.6" ry="4.1" fill="#d9a27e"/><path d="M3.6-39.4l1.4 1.2-1.3.5z" fill="#d9a27e"/>
          <circle cx="2.2" cy="-39.2" r=".45" fill="#1a1410"/>
          ${cap ? `<path d="M-3.4-40.4Q-3.2-44.4.6-44.2Q4-44 4-40.6zM2.8-41.2h4.4q.4.9-.6 1.1h-3.8z" fill="#2d3d5c"/>` : `<path d="M-3.4-38Q-4.4-43.6.4-43.4Q4.4-43.2 4-40Q1.4-41.6-1.4-40.4L-2.4-37.2z" fill="#3a2416"/><path d="M-3-41Q-7.6-40-7-35.6Q-5.6-38.6-3.4-38.4z" fill="#3a2416"/>`}
          <g class="lvn-dz" transform="translate(.4 -47)"><g class="lvn-orb">${[0, 120, 240].map(d => `<g transform="rotate(${d}) translate(4.2 0) rotate(${-d})">${flare(0, 0, 1.4, '#ffe9a6')}</g>`).join('')}</g></g>
        </g>`;
      let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
        ${winPat(I + '0', R, 40, 60, 5, 5, .22, cool)}
        <linearGradient id="${I}cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98a" stop-opacity=".38"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></linearGradient>
        <radialGradient id="${I}pool"><stop offset="0" stop-color="#ffd98a" stop-opacity=".32"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
        <radialGradient id="${I}bulb"><stop offset="0" stop-color="#fff6dc"/><stop offset=".4" stop-color="#ffd98a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
        <linearGradient id="${I}suit" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#07080c"/><stop offset=".62" stop-color="#151922"/><stop offset="1" stop-color="#2c3446"/></linearGradient>
        <linearGradient id="${I}skin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b98361"/><stop offset=".6" stop-color="#d7a37f"/><stop offset="1" stop-color="#9c6a4c"/></linearGradient>
        <linearGradient id="${I}ch" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5d6672"/><stop offset=".35" stop-color="#f4f7fa"/><stop offset=".6" stop-color="#9aa5b2"/><stop offset="1" stop-color="#4a525c"/></linearGradient>
        <radialGradient id="${I}fl"><stop offset="0" stop-color="#fff"/><stop offset=".16" stop-color="#fff" stop-opacity=".95"/><stop offset=".42" stop-color="${p.a}" stop-opacity=".5"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
        <linearGradient id="${I}stk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="${I}gnd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a28"/><stop offset="1" stop-color="#05070b"/></linearGradient>
        <linearGradient id="${I}fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g2}" stop-opacity="0"/><stop offset="1" stop-color="${p.g2}" stop-opacity=".8"/></linearGradient></defs>
        <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 40, 400, 40, { tw: .15 })}
        <g opacity=".8">${cityStrip(R, I, 0, { cw: 5, w0: 12, w1: 28, h0: 34, h1: 70, fill: p.c, win: 1, gap: .12, ant: .25, lr: .7, tower: 1 })}</g>
        <rect y="30" width="400" height="60" fill="url(#${I}fog)"/>
        <rect y="86" width="400" height="14" fill="url(#${I}gnd)"/><rect y="86" width="400" height=".7" fill="#3a4a66" opacity=".7"/>
        <path d="M0 92.5H400" stroke="#2a364d" stroke-width=".4" stroke-dasharray="14 10" opacity=".6"/>
        <path d="M158 24L166 24L200 87L124 87Z" fill="url(#${I}cone)"${st('--o:.72', a('xa-blink', 6.5, -2, 'ease-in-out'))}/>
        <ellipse cx="162" cy="87.5" rx="40" ry="4.4" fill="url(#${I}pool)"/>
        <rect x="149" y="23" width="2.4" height="64" fill="#0b0f17"/><rect x="147.6" y="84" width="5.2" height="3" rx=".8" fill="#0b0f17"/>
        <path d="M150.2 24Q151 17 158 18.6L162 20.4" stroke="#0b0f17" stroke-width="1.8" fill="none"/>
        <path d="M157.6 19.6h8.8l-1.6 4.2h-5.6z" fill="#141a26"/><circle cx="162" cy="24.6" r="5" fill="url(#${I}bulb)"/>
        <g transform="translate(170 30)"><circle r=".7" fill="#ffe9b0"${st('--x1:-6px;--x2:5px', a('xa-drift', 1.7, 0, 'ease-in-out', 'alternate'))}/></g>
        ${person(206, 1.08, 0)}${person(236, 1.18, 1)}
        <rect class="lvn-wash" width="400" height="100" fill="${p.a}" opacity="0"/>`;
      /* the agent (feet at 318,94), three-quarter view towards the witnesses */
      s += `<g transform="translate(318 94)">
          <ellipse cx="0" cy="0" rx="17" ry="2.4" fill="#000" opacity=".55"/>
          <path d="M-8.6-40L-10-2.6h6.4L-1.2-35zM1.2-35L3.6-2.6H10L8.6-40z" fill="#0a0c11"/><path d="M-4.6-34L-6.2-4M5-33L6.8-4" stroke="#232a37" stroke-width=".5"/>
          <path d="M-13.4-3.2Q-13.6-.4-10.4-.2H-2.8Q-2.4-2.6-4-3.4z" fill="#030405"/><path d="M3.6-3.4Q2.4-2.6 2.8-.2H10.6Q12.6-.6 11.6-3.2z" fill="#030405"/><path d="M-12-1.6h3.4M4.6-1.6h3.4" stroke="#fff" stroke-opacity=".22" stroke-width=".5"/>
          <path d="M-12.4-64Q-14-52-10.6-37.4L10.6-37.4Q14-52 12.4-64Q6.4-67.6 0-67.6T-12.4-64z" fill="url(#${I}suit)"/>
          <path d="M12-63.4Q13.8-52 10.6-38" stroke="${p.b}" stroke-opacity=".3" stroke-width=".7" fill="none"/>
          <path d="M-4.6-66.6L0-53.6L4.6-66.6Q2.4-67.8 0-67.8T-4.6-66.6z" fill="#f2f4f7"/>
          <path d="M-1.3-64.6h2.6l.7 11.2L0-50.4l-2-3z" fill="#04050a"/><path d="M-1.4-66.2h2.8l-.4 1.8h-2z" fill="#04050a"/>
          <path d="M-4.6-66.6L-1.8-58.6L-6.4-61M4.6-66.6L1.8-58.6L6.4-61" stroke="#2b3342" stroke-width=".7" fill="none"/>
          <circle cx="0" cy="-46" r=".6" fill="#2b3342"/><circle cx="0" cy="-42" r=".6" fill="#2b3342"/>
          <path d="M9-63.4Q14.4-60.6 13.8-50.4L13.2-40.2Q12.6-37 10.4-37.6L10.2-50z" fill="#11141b"/><ellipse cx="11.9" cy="-36.4" rx="2" ry="2.3" fill="url(#${I}skin)"/>
          <rect x="-2.6" y="-71.4" width="5.2" height="5" rx="1" fill="#a87556"/>
          <path d="M-5.4-74.4Q-5.6-81.6 0-81.6Q5.8-81.6 5.8-74.4Q5.8-68 .6-67.6Q-3.6-67.6-5-71.4L-6.6-72.6L-5.6-74z" fill="url(#${I}skin)"/>
          <path d="M5.2-74.6q1.4-.6 1.4 1.2t-1.4 1.6z" fill="#a87556"/>
          <path d="M-5.8-75.2Q-6.6-83.4.2-83Q6.6-83 6.2-75.2Q4.6-79.4.2-79.2Q-3.8-79.6-5.8-75.2z" fill="#140e0a"/>
          <path d="M-6.4-76h12.4v1.3q-.6 2.8-3.2 2.8q-2.3 0-2.7-2.1h-.6q-.4 2.1-2.7 2.1q-2.6 0-3.2-2.8z" fill="#020304"/>
          <path class="lvn-glint" d="M-5.2-75.4l2.2 0M1.4-75.4l2.2 0" stroke="#fff" stroke-width=".6" stroke-linecap="round" opacity=".35"/>
          <path d="M-2.6-69.8q1.4.5 2.6 0" stroke="#6e4630" stroke-width=".5" fill="none"/>
          <g class="lvn-arm" transform="translate(-10 -63) rotate(0)">
            <rect x="-1.7" y="21" width="3.4" height="19" rx="1.5" fill="url(#${I}ch)"/><rect x="-1.75" y="27" width="3.5" height=".9" fill="#3b434d"/><rect x="-1.75" y="31.4" width="3.5" height=".9" fill="#3b434d"/>
            <rect x="-2.3" y="38" width="4.6" height="3.4" rx="1" fill="url(#${I}ch)" stroke="#3b434d" stroke-width=".3"/>
            <circle cy="42.2" r="1.6" fill="#0a1a20" stroke="#cfe8ef" stroke-width=".4"/>
            <circle cy="42.2" r="3.2" fill="${p.a}" opacity=".35"${st('--o:.05', a('xa-blink', 2.2, 0, 'ease-in-out'))}/>
            <rect x="1.6" y="24" width="1" height="2.4" rx=".4" fill="#e5484d"/>
            <path d="M-3.2 0Q-4.4 12-2.8 24.4L2.8 24.4Q4 12 3.2 0Q0-1.6-3.2 0z" fill="url(#${I}suit)"/>
            <rect x="-2.6" y="23.6" width="5.2" height="1.6" rx=".5" fill="#eef1f5"/>
            <path d="M-2.6 25Q-3.2 29.4 0 30.2Q3.2 29.4 2.6 25z" fill="url(#${I}skin)"/>
          </g>
        </g>
        <text class="lvn-say" x="300" y="12" text-anchor="end" font-family="Georgia,serif" font-style="italic" font-size="7.4" fill="#f2f6fa" opacity="0">Look here.</text>
        <g class="lvn-fx" opacity="0" transform="translate(266 24)"><circle r="14" fill="url(#${I}fl)"/><rect x="-70" y="-.7" width="140" height="1.4" fill="url(#${I}stk)" opacity=".8"/></g>`;
      return lvRoot('neuralyzer', s);
    } };
    LV.neuralyzer = {
      init(B) { const q = c => B.g.querySelector(c); B.arm = q('.lvn-arm'); B.fx = q('.lvn-fx'); B.wash = q('.lvn-wash'); B.say = q('.lvn-say'); B.gl = q('.lvn-glint');
        B.say.textContent = lvT('Look here.', 'Regarde ici.'); B.t = -1; B.cool = 0; },
      tap(B) { const now = performance.now(); if (B.t >= 0 || now < B.cool) return; B.t = 0; B.dz = false; lvWake(B); },
      frame(B, dt) {
        if (B.t < 0) return false; B.t += dt; const t = B.t;
        const th = t < .5 ? 104 * lvE.back(t / .5) : t < 1.8 ? 104 : t < 2.35 ? 104 * (1 - lvE.io((t - 1.8) / .55)) : 0;
        B.arm.setAttribute('transform', `translate(-10 -63) rotate(${f(th)})`);
        const r = th * Math.PI / 180, lx = 308 - Math.sin(r) * 42.2, ly = 31 + Math.cos(r) * 42.2;
        const ch = t > .5 && t < .8 ? lvE.out((t - .5) / .3) : 0;                       // the lens charges
        const k = t >= .8 && t < .93 ? lvE.out((t - .8) / .13) : t >= .93 && t < 1.75 ? 1 - lvE.io((t - .93) / .82) : 0;   // ONE smooth flash (≈ 0.95 s), never a strobe
        B.fx.setAttribute('transform', `translate(${f(lx)} ${f(ly)}) scale(${(.35 + .9 * ch + 7.2 * k).toFixed(2)})`);
        B.fx.setAttribute('opacity', lvO(Math.max(ch * .7, k)));
        B.wash.setAttribute('opacity', lvO(.3 * k));
        B.gl.setAttribute('opacity', lvO(.35 + .65 * k));
        B.say.setAttribute('opacity', lvO(t < .25 ? 0 : t < .45 ? (t - .25) / .2 : t < 1.6 ? 1 : t < 1.9 ? 1 - (t - 1.6) / .3 : 0));
        if (t > .86 && !B.dz) { B.dz = true; lvVib(14); B.g.classList.add('lv-dazed'); clearTimeout(B.dzT); B.dzT = setTimeout(() => B.g.classList.remove('lv-dazed'), 3200); }
        if (t > 2.4) { B.t = -1; B.cool = performance.now() + 500; B.fx.setAttribute('opacity', '0'); B.wash.setAttribute('opacity', '0'); B.say.setAttribute('opacity', '0'); return false; }
        return true;
      }
    };

    /* ===== 2. Night watch: the city, a searchlight on the roof (drag / mouse aims it), a saucer that reacts when it is lit ===== */
    SC['lv-searchlight'] = { anim: true, live: 'searchlight', d: { a: '#9dffcf', b: '#22507a', c: '#1b3152', g1: '#03060e', g2: '#112849' }, f(p, R, I) {
      let s = city(p, R, I, { pan: 1 });
      s += `<defs><linearGradient id="${I}bm" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#eaf6ff" stop-opacity=".5"/><stop offset=".55" stop-color="#bfe8ff" stop-opacity=".16"/><stop offset="1" stop-color="#bfe8ff" stop-opacity="0"/></linearGradient>
          <linearGradient id="${I}bc" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".6" stop-color="#e6f6ff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <radialGradient id="${I}lt"><stop offset="0" stop-color="#fff6d8" stop-opacity=".9"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient>
          <linearGradient id="${I}tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.a}" stop-opacity=".65"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient>
          <linearGradient id="${I}rf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141d2c"/><stop offset="1" stop-color="#05080d"/></linearGradient>
          <linearGradient id="${I}dr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a4452"/><stop offset=".45" stop-color="#c9d2dc"/><stop offset="1" stop-color="#2a313b"/></linearGradient></defs>
        <g transform="translate(268 24)"><g${st('--x1:-90px;--x2:96px', a('xa-drift', 11, -4, 'ease-in-out', 'alternate'))}><g${st('--dy:-2.4px', a('xa-bob', 2.6, 0, 'ease-in-out'))}>
          <g class="lvs-r"><ellipse class="lvs-lit" cx="0" cy="0" rx="22" ry="11" fill="url(#${I}lt)" opacity="0"/>
            <path class="lvs-tb" d="M-5 3L5 3L20 60L-20 60Z" fill="url(#${I}tb)" opacity="0"/>
            <g class="lvs-ufo">${saucer(I, p.a, 1)}</g></g></g></g></g>
        <g class="lvs-aim" transform="translate(350 93) rotate(0)"><g class="lvs-sw"${st('--r1:-34deg;--r2:26deg;transform-origin:50% 100%', a('xa-sway', 7, -3, 'ease-in-out', 'alternate'))}>
          <path d="M-7 0L7 0L46-200L-46-200Z" fill="url(#${I}bm)"/><path d="M-3 0L3 0L19-200L-19-200Z" fill="url(#${I}bc)"/>
          <rect x="-5.4" y="-7.4" width="10.8" height="7.4" rx="1.6" fill="url(#${I}dr)" stroke="#0b0e12" stroke-width=".5"/><rect x="-4.6" y="-8.6" width="9.2" height="1.8" rx=".8" fill="#f4fbff"/><ellipse cx="0" cy="-8" rx="8" ry="3" fill="#eaf6ff" opacity=".35"/></g></g>
        <path d="M290 100V90.4h4v-2h22v2h46v-3.6h8v3.6h30V100z" fill="url(#${I}rf)"/><path d="M290 90.4h4v-2h22v2h46v-3.6h8v3.6h30" fill="none" stroke="#3a4a66" stroke-width=".5"/>
        <path d="M345 93.4l-3 6.6M355 93.4l3 6.6" stroke="#2a313b" stroke-width="1.6"/><rect x="346" y="91" width="8" height="3.4" rx="1" fill="#1d232c"/><circle cx="350" cy="92.6" r="1.1" fill="#59636f"/>
        <circle cx="372" cy="86.2" r=".9" fill="#ff3b3b"${st('--o:.12', a('xa-blink', 1.8, 0, 'steps(1)'))}/>`;
      return lvRoot('searchlight', s);
    } };
    const lvRot = el => { try { const m = getComputedStyle(el).transform; const v = m && m.match(/matrix\(([^)]+)\)/); if (!v) return 0; const [a1, b1] = v[1].split(',').map(Number); return Math.atan2(b1, a1) * 180 / Math.PI; } catch (e) { return 0; } };
    LV.searchlight = {
      init(B) { const q = c => B.g.querySelector(c); B.aim = q('.lvs-aim'); B.sw = q('.lvs-sw'); B.ufo = q('.lvs-ufo'); B.r = q('.lvs-r'); B.cur = 0; B.tgt = 0; B.ctl = 0; B.rel = 0; B.nx = 0; B.ai = 0; B.ri = (Math.random() * 3) | 0; },
      take(B, pt) { if (!B.ctl) { B.ai = lvRot(B.sw); B.g.classList.add('lv-ctl'); B.cur = 0; } B.ctl = 1; B.rel = 0; this.point(B, pt); lvWake(B); },
      point(B, pt) { const d = Math.atan2(pt.x - 350, 93 - pt.y) * 180 / Math.PI; B.tgt = lvCl(d, -80, 80) - B.ai; },
      down(B, pt) { this.take(B, pt); }, drag(B, pt) { this.take(B, pt); }, hover(B, pt) { this.take(B, pt); }, tap(B, pt) { this.take(B, pt); this.release(B); },
      release(B) { if (B.ctl) { B.rel = 1.4; lvWake(B); } }, leave(B) { this.release(B); },
      frame(B, dt) {
        if (!B.ctl) return false;
        if (B.rel > 0) { B.rel -= dt; if (B.rel <= 0) B.tgt = 0; }
        B.cur += (B.tgt - B.cur) * (1 - Math.exp(-dt * 9));
        B.aim.setAttribute('transform', `translate(350 93) rotate(${f(B.cur)})`);
        /* is the saucer in the beam? */
        const sp = lvCenter(B, B.ufo); let lit = false;
        if (sp) { const ang = Math.atan2(sp.x - 350, 93 - sp.y) * 180 / Math.PI, dist = Math.hypot(sp.x - 350, sp.y - 93); lit = Math.abs(ang - (B.cur + B.ai)) < 9.5 && dist < 205; }
        B.g.classList.toggle('lv-lit', lit);
        const now = performance.now();
        if (lit && now > B.nx) { const k = ['lv-wob', 'lv-flee', 'lv-beam'][B.ri++ % 3]; B.r.classList.remove('lv-wob', 'lv-flee', 'lv-beam'); void B.r.getBoundingClientRect(); B.r.classList.add(k); lvVib(8); B.nx = now + 3200; clearTimeout(B.rT); B.rT = setTimeout(() => B.r.classList.remove(k), 2600); }
        if (B.rel <= 0 && B.tgt === 0 && Math.abs(B.cur) < .4) { B.ctl = 0; B.aim.setAttribute('transform', 'translate(350 93) rotate(0)'); B.g.classList.remove('lv-ctl', 'lv-lit'); return false; }
        return true;
      }
    };

    /* ===== 3. Crash site: layered desert night (stars, moon, far mesas, rock arch, crashed saucer, foreground); the layers shift with
       the phone's tilt (where the browser allows it), the mouse on a computer, or a drag ===== */
    SC['lv-tilt'] = { anim: true, live: 'tilt', d: { a: '#7fe3c2', b: '#ffb36b', c: '#2a1838', g1: '#0a0820', g2: '#8a3f5c' }, f(p, R, I) {
      const ridge = (y0, amp, n, seed) => { const r = rng(seed); let d = `M-30 100L-30 ${y0}`; for (let i = 0; i <= n; i++) { const x = -30 + i * (460 / n); d += `L${f(x)} ${f(y0 - r() * amp)}`; } return d + 'L430 100Z'; };
      const mesa = (x, w, h, y) => `M${x} ${y}l${f(w * .12)} ${-h}h${f(w * .76)}l${f(w * .12)} ${h}z`;
      let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset=".62" stop-color="${p.g2}"/><stop offset="1" stop-color="${p.b}"/></linearGradient>
          <radialGradient id="${I}mg"><stop offset="0" stop-color="#fff3d6" stop-opacity=".5"/><stop offset="1" stop-color="#fff3d6" stop-opacity="0"/></radialGradient>
          <radialGradient id="${I}mf" cx=".4" cy=".38" r=".7"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e8d2b0"/></radialGradient>
          <linearGradient id="${I}far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a2f52"/><stop offset="1" stop-color="#3a2040"/></linearGradient>
          <linearGradient id="${I}mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c1631"/><stop offset="1" stop-color="#1a0d1f"/></linearGradient>
          <linearGradient id="${I}near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140a14"/><stop offset="1" stop-color="#070308"/></linearGradient>
          <radialGradient id="${I}hg"><stop offset="0" stop-color="${p.a}" stop-opacity=".85"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
          <linearGradient id="${I}hz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.b}" stop-opacity="0"/><stop offset="1" stop-color="${p.b}" stop-opacity=".45"/></linearGradient>
          ${saucerDefs(I)}</defs>
        <rect x="-30" y="-10" width="460" height="120" fill="url(#${I}sk)"/>
        <g class="lvt-l" data-k=".08">${stars(R, 70, 440, 60, { tw: .18 })}</g>
        <g class="lvt-l" data-k=".14"><circle cx="168" cy="22" r="26" fill="url(#${I}mg)"/><circle cx="168" cy="22" r="9" fill="url(#${I}mf)"/><circle cx="165" cy="19.6" r="1.9" fill="#d8c3a0" opacity=".55"/><circle cx="171" cy="25" r="1.3" fill="#d8c3a0" opacity=".5"/>
          <g transform="translate(386 14)"><g${st('--x1:-30px;--x2:0px', a('xa-drift', 14, 0, 'ease-in-out', 'alternate'))}><g transform="scale(.42)">${saucer(I, p.a, 1)}</g></g></g></g>
        <g class="lvt-l" data-k=".3"><path d="${ridge(70, 9, 22, 11)}" fill="url(#${I}far)"/><path d="${mesa(150, 60, 16, 70)}${mesa(232, 44, 12, 68)}${mesa(330, 70, 18, 70)}" fill="url(#${I}far)"/></g>
        <rect x="-30" y="56" width="460" height="30" fill="url(#${I}hz)"/>
        <g class="lvt-l" data-k=".55"><path d="${ridge(82, 6, 18, 23)}" fill="url(#${I}mid)"/>
          <path d="M214 84V60q0-6 6-7h34q7 1 7 8v23h-9V68q0-5-6-5h-17q-6 0-6 5v16z" fill="url(#${I}mid)"/><path d="M214 61q0-7 6-8h34q7 1 7 8" stroke="${p.b}" stroke-opacity=".35" stroke-width=".8" fill="none"/>
          <path d="M120 84l6-20h20l7 20zM370 84l4-14h18l6 14z" fill="url(#${I}mid)"/></g>
        <g class="lvt-l" data-k=".8">
          <ellipse cx="316" cy="86" rx="46" ry="6" fill="#000" opacity=".45"/>
          <g transform="translate(314 74) rotate(-17) scale(2.5)">${saucer(I, p.a, 0)}</g>
          <g transform="translate(300 66)"><circle r="8" fill="url(#${I}hg)"${st('--o:.35', a('xa-blink', 2.6, 0, 'ease-in-out'))}/>
            <g transform="translate(0 2)"><ellipse cx="0" cy="-1" rx="3.2" ry="3.6" fill="#8fd9b6"/><g${st('--s1:1;--s2:.1', a('xa-blinkeye', 4.5, -1))}><ellipse cx="-1.3" cy="-1.4" rx="1.1" ry="1.5" fill="#05070a"/><ellipse cx="1.3" cy="-1.4" rx="1.1" ry="1.5" fill="#05070a"/></g></g></g>
          ${[0, 1, 2].map(i => `<g transform="translate(${334 + i * 5} 60)"><circle r="${2.6 + i}" fill="#c9b8c9" opacity=".5"${st(`--dx:${8 + i * 4}px;--dy:-44px;--o:.45`, a('xa-rise', 4.2 + i, -i * 1.4, 'ease-out'))}/></g>`).join('')}
          <path d="M266 90q16-12 34-10t40 2q14 1 24 8z" fill="url(#${I}near)"/><path d="M272 88q10-6 20-6" stroke="${p.b}" stroke-opacity=".4" stroke-width=".7" fill="none"/>
          <circle cx="352" cy="74" r="1" fill="#ffe6a8"${st('--o:.1', a('xa-blink', .9, 0, 'steps(1)'))}/><circle cx="284" cy="80" r=".8" fill="#ffe6a8"${st('--o:.1', a('xa-blink', 1.3, -.4, 'steps(1)'))}/></g>
        <g class="lvt-l" data-k="1.2">
          <path d="M-30 100L-30 95Q60 88 160 93T430 92V100Z" fill="url(#${I}near)"/>
          <g transform="translate(392 90)" fill="#0a050b"><rect x="-2" y="-30" width="4" height="30" rx="2"/><path d="M-2-14h-5q-2 0-2-2v-7q0-1.6 1.6-1.6T-5.8-23v5.6H-2zM2-19h4.6v-6q0-1.6 1.6-1.6t1.6 1.6v8q0 2-2 2H2z"/></g>
          <g transform="translate(244 92)"><rect x="-.7" y="-15" width="1.4" height="15" fill="#120a12"/><path d="M0-25l6.6 11.4h-13.2z" fill="#ffcf4a" stroke="#120a12" stroke-width=".8"/><g transform="translate(0 -17.6) scale(.2)">${saucer(I, '#120a12', 0)}</g></g>
          <path d="M180 100q4-7 12-6t9 6zM330 100q3-5 9-5t8 5z" fill="#0d060e"/></g>`;
      return lvRoot('tilt', s);
    } };
    LV.tilt = {
      init(B) { B.ls = [...B.g.querySelectorAll('.lvt-l')].map(el => ({ el, k: +el.dataset.k || 0 })); B.x = 0; B.y = 0; B.tx = 0; B.ty = 0; B.src = ''; lvOri.need(); },
      set(B, x, y, src) { B.tx = lvCl(x, -1, 1); B.ty = lvCl(y, -1, 1); B.src = src; B.back = 0; lvWake(B); },
      hover(B, pt) { this.set(B, (pt.x - 250) / 150, (pt.y - 50) / 50, 'mouse'); },
      down(B, pt) { B.d0 = { x: pt.x, y: pt.y, tx: B.tx, ty: B.ty }; },
      drag(B, pt) { if (B.d0) this.set(B, B.d0.tx + (pt.x - B.d0.x) / 90, B.d0.ty + (pt.y - B.d0.y) / 45, 'drag'); },
      release(B) { B.d0 = null; if (B.src === 'drag') { B.src = ''; B.back = 1; lvWake(B); } },
      leave(B) { if (B.src === 'mouse') { this.set(B, 0, 0, ''); } },
      tap() {},   /* the iOS motion permission is asked from the click (a real user gesture for WebKit), see lvAdopt */
      ori(B, x, y) { if (B.src !== 'drag' && B.src !== 'mouse') this.set(B, x, y, 'ori'); },
      frame(B, dt) {
        if (B.back) { B.tx *= Math.exp(-dt * 2.2); B.ty *= Math.exp(-dt * 2.2); if (Math.abs(B.tx) + Math.abs(B.ty) < .01) { B.tx = B.ty = 0; B.back = 0; } }
        const k = 1 - Math.exp(-dt * 7); B.x += (B.tx - B.x) * k; B.y += (B.ty - B.y) * k;
        B.ls.forEach(L1 => L1.el.setAttribute('transform', `translate(${f(-B.x * L1.k * 14)} ${f(-B.y * L1.k * 5)})`));
        return B.back || Math.abs(B.tx - B.x) + Math.abs(B.ty - B.y) > .002;
      }
    };

    /* ===== 4. Secure shell: a CRT terminal on a desk; tap = it types a command and prints the answer (harmless in-universe lines only) ===== */
    const LVTERM = [
      ['whoami', 'agent · clearance: need-to-know', 'agent · habilitation : secret défense'],
      ['scan --sky', '3 objects: 2 balloons, 1 "balloon"', '3 objets : 2 ballons, 1 « ballon »'],
      ['locate coffee', 'break room, level -2 · cold', 'salle de pause, niveau -2 · froid'],
      ['neuralyze --dry-run', 'would forget: 1 lunch, 0 regrets', 'oublierait : 1 déjeuner, 0 regret'],
      ['ping mothership', 'reply in 4.2 light-years', 'réponse dans 4,2 années-lumière'],
      ['ls /classified', 'ufo.jpg  ufo2.jpg  not_a_ufo.jpg', 'ovni.jpg  ovni2.jpg  pas_un_ovni.jpg'],
      ['sudo open vault', 'nice try, agent.', 'bien essayé, agent.'],
      ['cat memo.txt', '"order more sunglasses."', '« commander des lunettes noires. »'],
      ['status', 'all quiet. too quiet.', 'tout est calme. trop calme.'],
      ['translate --alien hello', '"zrrbl\'k" (formal)', '« zrrbl\'k » (soutenu)'],
      ['weather --orbit', 'clear, light saucer traffic', 'dégagé, trafic de soucoupes léger'],
      ['uptime', 'up since the last cover-up', 'en ligne depuis le dernier camouflage']
    ];
    const LVT = { x: 192, y0: 21, dy: 10.4, n: 6, fs: 7.2, cw: 4.32 };
    SC['lv-terminal'] = { anim: true, live: 'terminal', d: { a: '#5dff9e', b: '#d9ffe8', c: '#ffb347', g1: '#04070a', g2: '#0d171c' }, f(p, R, I) {
      const init = ['BIB-OS 5.1 · secure shell', '$ ping mothership', '64 bytes · 4.2 ly · ok', '$ '];
      let s = `<defs><linearGradient id="${I}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
          <linearGradient id="${I}bz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4048"/><stop offset=".12" stop-color="#262b32"/><stop offset="1" stop-color="#121519"/></linearGradient>
          <radialGradient id="${I}sc" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#0b3a20"/><stop offset=".7" stop-color="#041a0e"/><stop offset="1" stop-color="#010804"/></radialGradient>
          <pattern id="${I}sl" width="4" height="1.8" patternUnits="userSpaceOnUse"><rect width="4" height=".7" fill="#000" opacity=".35"/></pattern>
          <linearGradient id="${I}gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <radialGradient id="${I}hl"><stop offset="0" stop-color="${p.a}" stop-opacity=".28"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
          <linearGradient id="${I}dk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2228"/><stop offset="1" stop-color="#07090b"/></linearGradient>
          <linearGradient id="${I}mug" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1b1f24"/><stop offset=".5" stop-color="#3a414b"/><stop offset="1" stop-color="#15181c"/></linearGradient></defs>
        <rect width="400" height="100" fill="url(#${I}bg)"/>
        <path d="M0 18H170M0 52H170M60 0V86M128 0V86" stroke="#fff" stroke-opacity=".03" stroke-width="1"/>
        <ellipse cx="282" cy="44" rx="150" ry="58" fill="url(#${I}hl)"${st('--o:.55', a('xa-blink', 5.5, 0, 'ease-in-out'))}/>
        <rect y="86" width="400" height="14" fill="url(#${I}dk)"/><rect y="86" width="400" height=".8" fill="#3a434d" opacity=".8"/>
        <g transform="translate(152 86)"><path d="M-7-14h14v12q0 3-3 3h-8q-3 0-3-3z" fill="url(#${I}mug)"/><path d="M7-11q5 0 5 4t-5 4" stroke="#2b3138" stroke-width="1.8" fill="none"/><text x="0" y="-5.6" font-size="3.6" font-family="monospace" font-weight="900" text-anchor="middle" fill="${p.a}" opacity=".8">BIB</text>
          ${[0, 1].map(i => `<path d="M${-2 + i * 4}-16q-2-3 0-6t0-6" stroke="#fff" stroke-opacity=".5" stroke-width=".8" fill="none"${st('--y1:3px;--y2:-6px', a('xa-steam', 2.6, -i * 1.3, 'ease-out'))}/>`).join('')}</g>
        <rect x="176" y="1.5" width="220" height="87" rx="7" fill="url(#${I}bz)" stroke="#05070a" stroke-width=".8"/>
        <rect x="179" y="4" width="214" height="1" rx=".5" fill="#fff" opacity=".1"/>
        <rect x="185" y="8.5" width="202" height="68" rx="6" fill="#020403"/>
        <rect x="186.5" y="10" width="199" height="65" rx="5" fill="url(#${I}sc)"/>
        <g class="lvt-txt" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="${LVT.fs}" font-weight="600" data-c1="${p.a}" data-c2="${p.b}">
          ${Array.from({ length: LVT.n }, (_, i) => `<text class="lvt-ln" x="${LVT.x}" y="${f(LVT.y0 + i * LVT.dy)}" fill="${init[i] && init[i][0] === '$' ? p.b : p.a}">${esc(init[i] || '')}</text>`).join('')}
          <rect class="lvt-cur" x="${f(LVT.x + 2 * LVT.cw + .6)}" y="${f(LVT.y0 + 3 * LVT.dy - 6)}" width="3.8" height="7" fill="${p.a}"${st('--o:0', a('xa-blink', 1.05, 0, 'steps(1)'))}/></g>
        <rect x="186.5" y="10" width="199" height="65" rx="5" fill="url(#${I}sl)"/>
        <rect x="186.5" y="10" width="199" height="65" rx="5" fill="${p.a}" opacity=".03"${st('--o:.07', a('xa-blink', .13, 0, 'steps(1)'))}/>
        <rect x="186.5" y="10" width="199" height="65" rx="5" fill="url(#${I}gl)"/>
        <rect x="186.5" y="10" width="199" height="7" fill="${p.a}" opacity=".05"${st('--y1:0px;--y2:58px', a('xa-ty', 6, 0))}/>
        <text x="194" y="83.6" font-size="3.6" font-family="monospace" font-weight="700" fill="#8a929c" letter-spacing=".8">BIB-OS · MODEL 51</text>
        <circle cx="378" cy="82" r="1.3" fill="${p.a}"${st('--o:.3', a('xa-blink', 3, 0, 'ease-in-out'))}/><circle cx="370" cy="82" r="1.6" fill="#1a1f25" stroke="#4a525c" stroke-width=".4"/><circle cx="362" cy="82" r="1.6" fill="#1a1f25" stroke="#4a525c" stroke-width=".4"/>
        <g transform="translate(392 14) rotate(8)"><rect x="-9" y="-6" width="16" height="15" fill="#ffe67a"/><path d="M-9 9h16l-3-3z" fill="#e8c95a"/><path d="M-6-1h10M-6 2h7" stroke="#6b5a1a" stroke-width=".8"/></g>`;
      return lvRoot('terminal', s);
    } };
    LV.terminal = {
      init(B) { B.ln = [...B.g.querySelectorAll('.lvt-ln')]; B.cur = B.g.querySelector('.lvt-cur'); const tg = B.g.querySelector('.lvt-txt'); B.c1 = tg.dataset.c1; B.c2 = tg.dataset.c2;
        B.rows = [{ t: lvT('BIB-OS 5.1 · secure shell', 'BIB-OS 5.1 · terminal sécurisé'), c: 1 }, { t: '$ ping mothership', c: 2 }, { t: lvT('64 bytes · 4.2 ly · ok', '64 octets · 4,2 al · ok'), c: 1 }, { t: '$ ', c: 2 }];
        B.q = []; B.acc = 0; B.order = LVTERM.map((_, i) => i).sort(() => Math.random() - .5); B.k = 0; this.paint(B); },
      paint(B) { const rows = B.rows.slice(-LVT.n); B.ln.forEach((el, i) => { const r = rows[i]; el.textContent = r ? r.t : ''; el.setAttribute('fill', r && r.c === 2 ? B.c2 : B.c1); });
        const li = Math.max(0, rows.length - 1), last = rows[li] ? rows[li].t : ''; B.cur.setAttribute('x', f(LVT.x + Math.min(42, last.length) * LVT.cw + .6)); B.cur.setAttribute('y', f(LVT.y0 + li * LVT.dy - 6)); },
      tap(B) { if (B.q.length > 40) return; const c = LVTERM[B.order[B.k++ % B.order.length]]; lvVib(6);
        if (B.rows.length && B.rows[B.rows.length - 1].t !== '$ ') B.q.push({ nl: '$ ', c: 2 });
        for (const ch of c[0]) B.q.push({ ch, d: .045 });
        B.q.push({ nl: lvT(c[1], c[2]), c: 1, d: .28 }, { nl: '$ ', c: 2, d: .16 }); lvWake(B); },
      frame(B, dt) {
        if (!B.q.length) return false; B.acc += dt; let ch = false;
        while (B.q.length && B.acc >= (B.q[0].d || 0)) { const s1 = B.q.shift(); B.acc -= (s1.d || 0); ch = true;
          if (s1.ch) B.rows[B.rows.length - 1].t += s1.ch; else B.rows.push({ t: s1.nl, c: s1.c }); if (B.rows.length > 30) B.rows.splice(0, B.rows.length - LVT.n); }
        if (ch) this.paint(B); return B.q.length > 0;
      }
    };

    /* ===== 5. Live circuit: drag the spark along the copper traces; the chips wake up when it passes, the LEDs light when it arrives ===== */
    const LVC = {
      start: [146, 16],
      paths: [[[146, 16], [160, 16], [167, 23]], [[183, 37], [200, 37], [205, 42], [238, 42]], [[146, 16], [134, 28], [134, 50], [144, 60], [214, 60], [220, 54], [238, 54]],
        [[258, 29], [258, 18], [298, 18]], [[312, 18], [349, 18]], [[272, 46], [362, 46]], [[255, 63], [255, 77], [342, 77]]],
      virt: [[[167, 23], [175, 30], [183, 37]], [[238, 42], [255, 46]], [[238, 54], [255, 46]], [[258, 29], [255, 46]], [[272, 46], [255, 46]], [[255, 63], [255, 46]], [[298, 18], [312, 18]]],
      leds: [[349, 18], [362, 46], [342, 77]], chips: { u2: [166, 24, 184, 36], cpu: [238, 29, 272, 63] }
    };
    let LVG = null;
    const lvGraph = () => { if (LVG) return LVG; const nodes = [], key = {}, adj = [];
      const id = (x, y) => { const k = Math.round(x * 2) + ',' + Math.round(y * 2); if (key[k] == null) { key[k] = nodes.length; nodes.push({ x, y }); adj.push([]); } return key[k]; };
      const link = (a1, b1) => { if (a1 !== b1 && !adj[a1].includes(b1)) { adj[a1].push(b1); adj[b1].push(a1); } };
      LVC.paths.concat(LVC.virt).forEach(pl => { for (let i = 0; i < pl.length - 1; i++) { const [x0, y0] = pl[i], [x1, y1] = pl[i + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2)); let prev = id(x0, y0);
        for (let j = 1; j <= n; j++) { const cur = id(x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n); link(prev, cur); prev = cur; } } });
      nodes.forEach(n => { n.chip = Object.keys(LVC.chips).find(c => { const r = LVC.chips[c]; return n.x > r[0] + 1 && n.x < r[2] - 1 && n.y > r[1] + 1 && n.y < r[3] - 1; }) || ''; n.led = LVC.leds.findIndex(([x, y]) => Math.hypot(n.x - x, n.y - y) < 1.2); });
      return (LVG = { nodes, adj, start: id(LVC.start[0], LVC.start[1]) }); };
    SC['lv-circuit'] = { anim: true, live: 'circuit', d: { a: '#7fe3c2', b: '#d9ad4f', c: '#ff6d8a', g1: '#0d4431', g2: '#04211a' }, f(p, R, I) {
      const cu = p.b, silk = '#e9f3ee', pin = '#cfd4db', ledC = [p.c, p.a, '#ffd36b'];
      const T = (pts, w, o) => `<polyline points="${pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="${cu}" stroke-width="${w || 1.5}" stroke-linejoin="round" stroke-linecap="round" opacity="${o || .85}"/>`;
      const V = (x, y) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${cu}"/><circle cx="${x}" cy="${y}" r=".75" fill="#03140e"/>`;
      const Lb = (x, y, t, an) => `<text x="${x}" y="${y}" font-size="4.2" font-family="monospace" font-weight="700" fill="${silk}" opacity=".7"${an ? ` text-anchor="${an}"` : ''}>${t}</text>`;
      let s = `<defs><linearGradient id="${I}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
          <linearGradient id="${I}ic" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#30363e"/><stop offset="1" stop-color="#101317"/></linearGradient>
          <linearGradient id="${I}hs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f3f6"/><stop offset=".5" stop-color="#97a0ab"/><stop offset="1" stop-color="#dde1e6"/></linearGradient>
          <radialGradient id="${I}sp"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#eafff7"/><stop offset=".6" stop-color="${p.a}" stop-opacity=".55"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
          ${ledC.map((c, i) => `<radialGradient id="${I}l${i}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('')}
          <radialGradient id="${I}cg"><stop offset="0" stop-color="${p.a}" stop-opacity=".7"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></radialGradient>
          <pattern id="${I}h" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v3.4" stroke="${cu}" stroke-opacity=".2" stroke-width=".9"/></pattern>
          <pattern id="${I}n" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".35" fill="#fff" opacity=".07"/><circle cx="6.5" cy="7" r=".3" fill="#000" opacity=".25"/></pattern></defs>
        <rect width="400" height="100" fill="url(#${I}m)"/><rect width="400" height="100" fill="url(#${I}n)"/>
        <path d="M300 52h50l8 8v10h-58zM6 40h40l8 8v46H6z" fill="url(#${I}h)" stroke="${cu}" stroke-opacity=".3" stroke-width=".6"/>
        <path d="M282 88h96v8H282z" fill="url(#${I}h)" stroke="${cu}" stroke-opacity=".3" stroke-width=".6"/>
        <circle cx="390" cy="92" r="5.6" fill="${cu}" opacity=".85"/><circle cx="390" cy="92" r="3.2" fill="#020806"/><circle cx="12" cy="12" r="5.6" fill="${cu}" opacity=".85"/><circle cx="12" cy="12" r="3.2" fill="#020806"/>`;
      /* decorative traces (not playable), then the playable network */
      s += T([[298, 18], [298, 8], [396, 8]], 1.1, .6) + T([[362, 46], [380, 46], [380, 32], [396, 32]], 1.1, .6) + T([[342, 77], [370, 77], [376, 83], [396, 83]], 1.1, .6) + T([[200, 37], [200, 26], [228, 26]], 1, .55) + V(229.5, 26)
        + T([[134, 50], [118, 50], [112, 44], [60, 44]], 1, .55) + T([[214, 60], [214, 70], [232, 70], [236, 74]], 1, .55) + V(237, 75) + T([[290, 46], [290, 36], [296, 30]], 1, .55) + V(297, 29)
        + T([[320, 77], [320, 88]], 1, .55) + V(320, 89) + T([[90, 20], [128, 20], [134, 26]], 1, .5) + V(88.5, 20);
      LVC.paths.forEach(pl => { s += T(pl, 1.6); });
      [[134, 50], [214, 60], [200, 37], [290, 46], [320, 77]].forEach(([x, y]) => { s += V(x, y); });
      for (let i = 0; i < 16; i++) { const x = rr(R, 286, 394), y = rr(R, 52, 72); s += V(f(x), f(y)); }
      s += `<rect x="139" y="10.6" width="10.8" height="10.8" rx="2" fill="${cu}"/><circle cx="144.4" cy="16" r="2.4" fill="#ffe7a3"/>${Lb(140, 8, 'IN')}`;
      s += `${[0, 1, 2].map(i => `<rect x="${168 + i * 6}" y="21.6" width="1.6" height="3" fill="${pin}"/><rect x="${168 + i * 6}" y="35.4" width="1.6" height="3" fill="${pin}"/>`).join('')}
        <g class="lvc-u2"><rect x="165" y="24" width="20" height="12" rx="1" fill="url(#${I}ic)"/><circle cx="167.4" cy="26.2" r=".8" fill="#3a414b"/><text x="175" y="31.6" font-size="3.4" font-family="monospace" text-anchor="middle" fill="#8a929c">24C02</text><circle class="lvc-ok" cx="182" cy="26.4" r="1" fill="${p.a}"/></g>${Lb(186, 23, 'U2')}`;
      let pins = ''; for (let i = 0; i < 7; i++) { const o = (i - 3) * 4.4; pins += `<rect x="${f(255 + o - .7)}" y="25.4" width="1.4" height="3.8" fill="${pin}"/><rect x="${f(255 + o - .7)}" y="62.8" width="1.4" height="3.8" fill="${pin}"/><rect x="234.4" y="${f(46 + o - .7)}" width="3.8" height="1.4" fill="${pin}"/><rect x="271.8" y="${f(46 + o - .7)}" width="3.8" height="1.4" fill="${pin}"/>`; }
      s += `${pins}<rect x="238" y="29" width="34" height="34" rx="1.4" fill="url(#${I}ic)" stroke="#000" stroke-width=".4"/>
        <g class="lvc-cpu"><circle class="lvc-cg" cx="255" cy="46" r="26" fill="url(#${I}cg)" opacity="0"/><rect x="243" y="34" width="24" height="24" rx="1.6" fill="url(#${I}hs)" stroke="#5f6873" stroke-width=".5"/>
          <text class="lvc-bib" x="255" y="47" font-size="6.4" font-weight="900" font-family="monospace" text-anchor="middle" fill="#3b434d" letter-spacing=".6">BIB</text><text x="255" y="53" font-size="2.6" font-family="monospace" text-anchor="middle" fill="#4a535e">X-51 · 7G</text></g>${Lb(236, 26, 'U1')}`;
      s += `<rect x="298" y="15" width="14" height="6" rx="1" fill="#c7a57a"/><rect x="298" y="15" width="3" height="6" fill="${pin}"/><rect x="309" y="15" width="3" height="6" fill="${pin}"/>${Lb(300, 12.6, 'C1')}`;
      LVC.leds.forEach(([x, y], i) => { s += `<g class="lvc-d lvc-d${i}" transform="translate(${x + 5} ${y})"><circle class="lvc-dg" r="14" fill="url(#${I}l${i})" opacity="0"/><rect x="-6" y="-2.6" width="3" height="5.2" fill="${pin}"/><rect x="3" y="-2.6" width="3" height="5.2" fill="${pin}"/>
        <rect x="-3.6" y="-3.4" width="7.2" height="6.8" rx="1.2" fill="#e9ecef" opacity=".9"/><circle r="2.6" fill="${ledC[i]}" opacity=".35" class="lvc-dc"/><circle cx="-.8" cy="-.9" r=".8" fill="#fff" opacity=".8"/></g>${Lb(x + 1, y - 5.6, 'D' + (i + 1))}`; });
      s += Lb(396, 98, 'BIB-51 LIVE · REV 3', 'end') + `<text class="lvc-win" x="329" y="64" font-size="6" font-family="monospace" font-weight="900" text-anchor="middle" fill="${p.a}" opacity="0" letter-spacing="1">ONLINE</text>`;
      s += `<polyline points="298,18 298,8 396,8" fill="none" stroke="${p.a}" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="4 200" stroke-dashoffset="-10"${st('--do:-204', a('xa-dash', 3.2, 0))}/>
        <polyline points="342,77 370,77 376,83 396,83" fill="none" stroke="${p.a}" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="4 200"${st('--do:-204', a('xa-dash', 3.8, -1.6))}/>
        <g class="lvc-hint" fill="none" stroke="${p.a}" stroke-width="1.1" stroke-linecap="round">${[0, 1, 2].map(i => `<path d="M${152 + i * 4.4} 13l2.4 3-2.4 3"${st('--o:.1', a('xa-blink', 1.2, -1.2 + i * .25, 'ease-in-out'))}/>`).join('')}</g>
        <polyline class="lvc-tr" points="" fill="none" stroke="${p.a}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>
        <g class="lvc-sp" transform="translate(146 16)"><circle r="9" fill="url(#${I}sp)" opacity=".7"${st('--s1:.75;--s2:1.15', a('xa-sc', .9, 0, 'ease-in-out', 'alternate'))}/><circle r="2.2" fill="#fff"/>${flare(0, 0, 5.4, '#fff')}</g>`;
      return lvRoot('circuit', s);
    } };
    LV.circuit = {
      init(B) { const G = lvGraph(); B.G = G; B.n = G.start; B.x = G.nodes[B.n].x; B.y = G.nodes[B.n].y; B.sp = B.g.querySelector('.lvc-sp'); B.tr = B.g.querySelector('.lvc-tr'); B.hist = []; B.lit = [0, 0, 0]; B.grab = false; B.win = 0; B.chip = ''; B.chipT = 0; },
      down(B, pt) { B.grab = Math.hypot(pt.x - B.x, pt.y - B.y) < 36 && !B.win; if (B.grab) { B.g.classList.add('lv-grab'); lvWake(B); } },
      tap(B, pt) { if (Math.hypot(pt.x - B.x, pt.y - B.y) < 36) { B.g.classList.remove('lv-zap'); void B.sp.getBoundingClientRect(); B.g.classList.add('lv-zap'); lvVib(5); clearTimeout(B.zT); B.zT = setTimeout(() => B.g.classList.remove('lv-zap'), 500); } },
      drag(B, pt) { if (!B.grab) return; const G = B.G; let best = B.n, bd = Infinity; const seen = new Map([[B.n, 0]]), q = [B.n];
        while (q.length) { const u = q.shift(), du = seen.get(u), nu = G.nodes[u], d = Math.hypot(nu.x - pt.x, nu.y - pt.y); if (d < bd) { bd = d; best = u; }
          G.adj[u].forEach(v => { const dv = du + Math.hypot(G.nodes[v].x - nu.x, G.nodes[v].y - nu.y); if (dv <= 48 && (!seen.has(v) || seen.get(v) > dv)) { seen.set(v, dv); q.push(v); } }); }
        B.n = best; lvWake(B); },
      release(B) { B.grab = false; B.g.classList.remove('lv-grab'); },
      frame(B, dt) {
        const G = B.G, nd = G.nodes[B.n], k = 1 - Math.exp(-dt * 26); B.x += (nd.x - B.x) * k; B.y += (nd.y - B.y) * k;
        B.sp.setAttribute('transform', `translate(${f(B.x)} ${f(B.y)})`); B.sp.setAttribute('opacity', nd.chip ? '.35' : '1');
        B.hist.push([f(B.x), f(B.y)]); if (B.hist.length > 9) B.hist.shift(); if (!B.grab && B.hist.length) B.hist.splice(0, 2);
        B.tr.setAttribute('points', B.hist.map(q => q.join(',')).join(' '));
        if (nd.chip) { B.chip = nd.chip; B.chipT = 1.2; } else if (B.chipT > 0) B.chipT -= dt;
        B.g.classList.toggle('lvc-on-u2', B.chip === 'u2' && B.chipT > 0); B.g.classList.toggle('lvc-on-cpu', B.chip === 'cpu' && B.chipT > 0);
        B.g.classList.toggle('lvc-moved', B.n !== G.start);
        if (nd.led >= 0 && !B.lit[nd.led]) { B.lit[nd.led] = 1; B.g.classList.add('lvc-l' + nd.led); lvVib(10);
          if (B.lit.every(Boolean)) { B.win = 1; B.g.classList.add('lvc-all'); lvVib([10, 40, 10, 40, 20]); clearTimeout(B.wT);
            B.wT = setTimeout(() => { B.lit = [0, 0, 0]; B.win = 0; B.grab = false; B.n = G.start; B.hist = []; B.g.classList.remove('lvc-all', 'lvc-l0', 'lvc-l1', 'lvc-l2', 'lv-grab'); lvWake(B); }, 3600); } }
        return B.grab || B.chipT > 0 || B.hist.length > 0 || Math.abs(nd.x - B.x) + Math.abs(nd.y - B.y) > .05;
      }
    };

    /* ===== 6. Seahorse reef: tap = a burst of bubbles where you touch; hold = the seahorse swims to your finger and follows it ===== */
    const lvSeahorse = (I, c1, c2) => `<g class="lvh-body"><path d="M1.4 12.4C1.6 16.4-.6 19.4-4 19.8C-7.4 20.2-8.6 16.8-6.4 15.2C-4.8 14.2-3.2 15.6-4 17" fill="none" stroke="url(#${I}sh)" stroke-width="2.8" stroke-linecap="round"/>
        <path class="lvh-fin" d="M7.6-3.4C13.6-5 15.2 3 8.8 5.6Z" fill="${c2}" opacity=".55" stroke="${c2}" stroke-width=".3"/>
        <path d="M-1-17C3-18 6-15 5.6-12C5.2-10 4-9 4.6-7C9-5 10.4 1 8.2 6C7 9 4.8 11 2.8 12.6L-.4 12.6C-1.2 10-3 8-4.4 4C-6.4-1-5-5-2.6-8C-3.6-8.6-5-9-7-9.3L-13-9.8C-14-10-14-11.6-13-11.8L-7-12.4C-5-15-3-17-1-17Z" fill="url(#${I}sh)" stroke="#7a3e12" stroke-width=".45"/>
        <path d="M-4.6 .5Q-1-1 1.6 1.4M-5 3.6Q-1.4 2.4 1.4 4.8M-3.8 6.8Q-1 5.8 1.4 8M-2.6 9.6Q-.6 9 1 10.6M-4.2-2.8Q-.8-4.2 2.4-2.2" stroke="#8a4a18" stroke-width=".6" fill="none" opacity=".8"/>
        <path d="M5-11.4C6.6-8 9.4-4 9.6 2" stroke="#fff3c4" stroke-width=".8" fill="none" opacity=".55"/>
        <path d="M-1-17l-.6-2.6 1.5 1.6.8-2.3.9 2.5 1.2-1.6-.2 2.6z" fill="${c1}"/>
        <path d="M2.4-7.4q3 .6 3.4 3.2q-2.8-.4-3.4-3.2z" fill="${c2}" opacity=".6"/>
        <circle cx="-2.4" cy="-12.6" r="1.5" fill="#1a0e06"/><circle cx="-2.9" cy="-13.1" r=".5" fill="#fff"/></g>`;
    SC['lv-sea'] = { anim: true, live: 'sea', d: { a: '#9fe7ff', b: '#ffb347', c: '#ff7aa8', g1: '#0e5a8a', g2: '#03162e' }, f(p, R, I) {
      const weed = (x, h, c, dl) => `<path d="M${x} 100C${x - 4} ${100 - h * .3} ${x + 5} ${100 - h * .6} ${x} ${100 - h}C${x + 3} ${100 - h * .6} ${x - 2} ${100 - h * .3} ${x + 2.4} 100Z" fill="${c}"${st('--r1:-7deg;--r2:7deg;transform-origin:50% 100%', a('xa-sway', rr(R, 2.6, 3.8), dl, 'ease-in-out', 'alternate'))}/>`;
      const fish = (x, y, sc, c) => `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M0 0q6-4.6 12 0q-6 4.6-12 0zM12 0l4.4-3.4v6.8z" fill="${c}"/><circle cx="3" cy="-.6" r=".7" fill="#04121e"/></g>`;
      let s = `<defs><linearGradient id="${I}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
          <linearGradient id="${I}ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8f6ff" stop-opacity=".32"/><stop offset="1" stop-color="#d8f6ff" stop-opacity="0"/></linearGradient>
          <linearGradient id="${I}sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a86a"/><stop offset="1" stop-color="#6b5330"/></linearGradient>
          <linearGradient id="${I}sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".55" stop-color="${p.b}"/><stop offset="1" stop-color="#c9621f"/></linearGradient>
          <radialGradient id="${I}bb" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".6" stop-color="#bfefff" stop-opacity=".08"/><stop offset="1" stop-color="#bfefff" stop-opacity=".25"/></radialGradient>
          <radialGradient id="${I}vg" cx=".6" cy=".1" r="1"><stop offset="0" stop-color="#7fd8ff" stop-opacity=".25"/><stop offset="1" stop-color="#7fd8ff" stop-opacity="0"/></radialGradient></defs>
        <rect width="400" height="100" fill="url(#${I}w)"/><rect width="400" height="100" fill="url(#${I}vg)"/>
        <path d="M0 3Q25 0 50 3T100 3T150 3T200 3T250 3T300 3T350 3T400 3T450 3V0H0Z" fill="#d8f6ff" opacity=".22"${st('--x1:-25px;--x2:0px', a('xa-drift', 4, 0, 'ease-in-out', 'alternate'))}/>
        ${[[180, 30, 6.5], [250, 40, 8], [320, 26, 7.4], [370, 34, 9]].map(([x, w, d], i) => `<path d="M${x} 0h${w}l${w * .7} 100h-${w * 1.9}z" fill="url(#${I}ray)"${st('--o:.35', a('xa-blink', d, -i * 1.7, 'ease-in-out'))}/>`).join('')}
        <path d="M120 100Q150 70 190 78T260 72T330 80T400 66V100Z" fill="#06263f" opacity=".8"/>
        ${stars(R, 26, 400, 90, { c: '#cfefff', r0: .2, r1: .5 })}
        <g${st('--x0:120px;--x1:-260px', a('xa-cross', 22, -6))}>${fish(330, 34, .9, '#7fd6e6')}${fish(345, 39, .7, '#7fd6e6')}${fish(338, 29, .6, '#7fd6e6')}${fish(352, 32, .55, '#7fd6e6')}</g>
        <g${st('--x0:-160px;--x1:160px', a('xa-cross', 30, -12))}><g transform="translate(250 58) scale(-1 1)">${fish(0, 0, 1.1, '#ffd36b')}</g></g>
        <path d="M100 100Q160 90 220 93T330 90T400 92V100Z" fill="url(#${I}sand)"/>
        <path d="M150 96q12-2 24 0M240 95q12-2 24 0M300 97q10-2 20 0" stroke="#e8cf98" stroke-width=".5" fill="none" opacity=".5"/>
        ${weed(160, 26, '#1f7a4a', 0)}${weed(166, 34, '#2c9a5c', -1)}${weed(270, 22, '#1f7a4a', -.6)}${weed(378, 40, '#2c9a5c', -1.4)}${weed(384, 30, '#1f7a4a', -2)}${weed(224, 18, '#2c9a5c', -.3)}
        <g transform="translate(316 92)" fill="${p.c}"><path d="M0 0v-14M0-8l-6-6M0-10l5-7M-6-14l-2-5M5-17l3-3" stroke="${p.c}" stroke-width="2.4" stroke-linecap="round"/><circle cx="-8" cy="-19.5" r="1.6"/><circle cx="8" cy="-20.4" r="1.6"/><circle cx="0" cy="-14.6" r="1.4"/></g>
        <g transform="translate(346 94)"><ellipse rx="9" ry="3.4" fill="#5a3a7a"/>${[-6, -3, 0, 3, 6].map((x, i) => `<path d="M${x} -2q${f(x * .3)} -6 ${f(x * .6)} -9" stroke="#c58bff" stroke-width="1.4" stroke-linecap="round" fill="none"${st('--r1:-8deg;--r2:8deg;transform-origin:50% 100%', a('xa-sway', 2.2, -i * .3, 'ease-in-out', 'alternate'))}/>`).join('')}</g>
        <g transform="translate(240 96)"><path d="M-7 0q0-6 7-6t7 6z" fill="#e8c5a0"/><path d="M-4.4-1.6q2-3.4 4.4-3.6M0-5.2v4M4.4-1.6q-2-3.4-4.4-3.6" stroke="#b8906a" stroke-width=".6" fill="none"/></g>
        ${[[200, 70], [286, 60], [372, 50]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><circle r="${1.4 + i * .4}" fill="url(#${I}bb)" stroke="#e6faff" stroke-opacity=".6" stroke-width=".35"${st('--dy:-80px;--dx:6px;--o:.9', a('xa-rise', 5 + i, -i * 2, 'ease-in'))}/></g>`).join('')}
        <g class="lvh-fx" data-bb="url(#${I}bb)"></g>
        <g class="lvh" transform="translate(338 50)"><g${st('--dy:-2.5px', a('xa-bob', 2.8, 0, 'ease-in-out'))}><g class="lvh-dir">${lvSeahorse(I, p.b, p.a)}</g></g></g>`;
      return lvRoot('sea', s);
    } };
    LV.sea = {
      init(B) { B.h = B.g.querySelector('.lvh'); B.dir = B.g.querySelector('.lvh-dir'); B.fx = B.g.querySelector('.lvh-fx'); B.x = 338; B.y = 50; B.vx = 0; B.vy = 0; B.face = 1; B.tg = null; B.ret = 0; B.bt = 0; },
      bubbles(B, x, y, n) { const bb = B.fx.dataset.bb; let h = '';
        for (let i = 0; i < n; i++) { const r = .9 + Math.random() * 2.4, dx = (Math.random() - .5) * 18, dy = -(36 + Math.random() * 44), d = 1.2 + Math.random() * 1.1, dl = Math.random() * .25;
          h += `<g transform="translate(${f(x + (Math.random() - .5) * 8)} ${f(y + (Math.random() - .5) * 5)})"><g class="lvh-b" style="--dx:${f(dx)}px;--dy:${f(dy)}px;animation-duration:${d.toFixed(2)}s;animation-delay:${dl.toFixed(2)}s"><circle r="${f(r)}" fill="${bb}" stroke="#e6faff" stroke-opacity=".75" stroke-width=".35"/><circle cx="${f(-r * .35)}" cy="${f(-r * .35)}" r="${f(r * .28)}" fill="#fff" opacity=".8"/></g></g>`; }
        B.fx.insertAdjacentHTML('beforeend', h); const kids = [...B.fx.children].slice(-n); setTimeout(() => kids.forEach(k => k.remove()), 2800); },
      tap(B, pt) { this.bubbles(B, pt.x, pt.y, 8 + (Math.random() * 4 | 0)); lvVib(5); },
      hold(B, pt) { B.tg = { x: pt.x, y: pt.y }; B.ret = 0; B.g.classList.add('lv-swim'); lvVib(8); lvWake(B); },
      drag(B, pt, P) { if (P.held && B.tg) { B.tg = { x: pt.x, y: pt.y }; lvWake(B); } },
      release(B) { if (B.tg) { B.tg = null; B.ret = 1.1; lvWake(B); } },
      frame(B, dt) {
        let tx, ty; if (B.tg) { tx = B.tg.x + 6; ty = B.tg.y; } else if (B.ret > 0) { B.ret -= dt; tx = B.x; ty = B.y; } else { tx = 338; ty = 50; }
        tx = lvCl(tx, 120, 388); ty = lvCl(ty, 22, 80);
        const dx = tx - B.x, dy = ty - B.y, d = Math.hypot(dx, dy), max = B.tg ? 120 : 55, want = Math.min(max, d * 3), acc = 1 - Math.exp(-dt * 4);
        B.vx += ((d ? dx / d : 0) * want - B.vx) * acc; B.vy += ((d ? dy / d : 0) * want - B.vy) * acc;
        B.x += B.vx * dt; B.y += B.vy * dt;
        if (Math.abs(B.vx) > 8) B.face = B.vx < 0 ? 1 : -1;
        const tilt = lvCl(B.vy * .25, -22, 22) * B.face;
        B.h.setAttribute('transform', `translate(${f(B.x)} ${f(B.y)})`); B.dir.setAttribute('transform', `scale(${B.face} 1) rotate(${f(-tilt)})`);
        const sp = Math.hypot(B.vx, B.vy); B.bt -= dt; if (sp > 30 && B.bt < 0) { B.bt = .3; this.bubbles(B, B.x - 12 * B.face, B.y - 10, 1); }
        const moving = sp > 1.5 || d > .8; if (!B.tg && B.ret <= 0 && !moving) { B.g.classList.remove('lv-swim'); return false; }
        return true;
      }
    };

    /* ===== 7. Biometric gate: hold your finger on the banner = the scan line sweeps the print, then AGENT VERIFIED ===== */
    SC['lv-scanner'] = { anim: true, live: 'scanner', d: { a: '#5ef2ff', b: '#7fe3c2', c: '#ff4d6d', g1: '#060b12', g2: '#0f1c28' }, f(p, R, I) {
      const cx = 290, cy = 38; let ridges = '';
      for (let i = 1; i <= 14; i++) { const rx = 1.2 + i * 1.45, ry = 1.8 + i * 1.95, len = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2), g1 = rr(R, 2, 5), g2 = rr(R, 1.5, 3);
        ridges += `<ellipse cx="${f(cx + (i % 3) * .2)}" cy="${f(cy + i * .25)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(-8 + i * .6)} ${cx} ${cy})" stroke-dasharray="${f(len * rr(R, .25, .45))} ${f(g1)} ${f(len * rr(R, .2, .4))} ${f(g2)}" stroke-dashoffset="${f(rr(R, 0, len))}"/>`; }
      for (let i = 0; i < 5; i++) ridges += `<path d="M${cx - 24} ${f(cy + 26 + i * 2.6)}Q${cx} ${f(cy + 12 + i * 2.6)} ${cx + 24} ${f(cy + 26 + i * 2.6)}"/>`;
      let s = `<defs><linearGradient id="${I}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
          <pattern id="${I}hx" width="10" height="17.32" patternUnits="userSpaceOnUse" patternTransform="scale(.7)"><path d="M5 0l5 2.887v5.773L5 11.547 0 8.66V2.887zM5 11.547V17.32" fill="none" stroke="${p.a}" stroke-opacity=".08" stroke-width=".6"/></pattern>
          <linearGradient id="${I}pad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d2a35"/><stop offset="1" stop-color="#051319"/></linearGradient>
          <linearGradient id="${I}gls" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <linearGradient id="${I}ln" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.a}" stop-opacity="0"/><stop offset=".5" stop-color="${p.a}" stop-opacity=".55"/><stop offset="1" stop-color="${p.a}" stop-opacity="0"/></linearGradient>
          <radialGradient id="${I}ok"><stop offset="0" stop-color="${p.b}" stop-opacity=".55"/><stop offset="1" stop-color="${p.b}" stop-opacity="0"/></radialGradient>
          <clipPath id="${I}fp"><ellipse cx="${cx}" cy="${cy + 2}" rx="21" ry="27"/></clipPath>
          <clipPath id="${I}rv"><rect class="lvf-rev" x="262" y="8" width="56" height="0"/></clipPath></defs>
        <rect width="400" height="100" fill="url(#${I}bg)"/><rect width="400" height="100" fill="url(#${I}hx)"/>
        <circle class="lvf-okg" cx="${cx}" cy="${cy}" r="60" fill="url(#${I}ok)" opacity="0"/>
        <path d="M150 6h-6v6M150 70h-6v-6M392 6h6v6M392 70h6v-6" stroke="${p.a}" stroke-opacity=".5" stroke-width="1" fill="none"/>
        <text class="lvf-t1" x="150" y="18" font-family="monospace" font-size="6" font-weight="700" fill="${p.a}" letter-spacing="1" opacity=".9">BIOMETRIC GATE</text>
        <text class="lvf-t2" x="150" y="29" font-family="monospace" font-size="5.6" font-weight="700" fill="#e8f6ff" letter-spacing=".6"${st('--o:.35', a('xa-blink', 1.6, 0, 'ease-in-out'))}>HOLD TO SCAN</text>
        <rect x="150" y="34" width="90" height="3" rx="1.5" fill="#0d2230" stroke="${p.a}" stroke-opacity=".35" stroke-width=".4"/><rect class="lvf-bar" x="150" y="34" width="0" height="3" rx="1.5" fill="${p.a}"/>
        ${[0, 1, 2, 3].map(i => `<rect x="${150 + i * 23}" y="41" width="20" height="1.6" rx=".8" fill="${p.a}" opacity=".25"${st('--o:.8', a('xa-blink', 1.3 + i * .37, -i * .5, 'ease-in-out'))}/>`).join('')}
        <g transform="translate(332 12)" font-family="monospace" font-size="3.6" fill="${p.a}" opacity=".7">${['ID ··· ????', 'LVL ·· ?', 'SEC ·· BIB-51'].map((t, i) => `<text y="${i * 6}">${t}</text>`).join('')}</g>
        <g transform="translate(336 34)">${Array.from({ length: 8 }, (_, i) => `<rect x="${f(i * 6.4)}" y="0" width="4" height="22" rx="1" fill="#0d2230"/><rect x="${f(i * 6.4)}" y="${f(6 + (i * 7) % 12)}" width="4" height="${f(16 - (i * 7) % 12)}" rx="1" fill="${p.a}" opacity=".5"${st('--s1:.25;transform-origin:50% 100%', a('xa-sy', .8 + (i % 4) * .3, -i * .2, 'ease-in-out', 'alternate'))}/>`).join('')}</g>
        <rect class="lvf-pad" x="260" y="6" width="60" height="64" rx="9" fill="url(#${I}pad)" stroke="${p.a}" stroke-width="1.1" stroke-opacity=".7"/>
        <rect x="262.5" y="8.5" width="55" height="59" rx="7" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width=".6"/>
        <g clip-path="url(#${I}fp)" fill="none" stroke-linecap="round"><g stroke="#3d6676" stroke-width="1.05" opacity=".8">${ridges}</g>
          <g clip-path="url(#${I}rv)"><g class="lvf-hi" stroke="${p.a}" stroke-width="1.15">${ridges}</g></g></g>
        <g class="lvf-idle"${st('--y1:0px;--y2:56px', a('xa-ty', 2.8, 0, 'ease-in-out', 'alternate'))}><rect x="263" y="7" width="54" height="10" fill="url(#${I}ln)" opacity=".5"/></g>
        <g class="lvf-line" opacity="0" transform="translate(0 8)"><rect x="261" y="-5" width="58" height="10" fill="url(#${I}ln)"/><rect x="261" y="-.6" width="58" height="1.2" fill="#eaffff"/></g>
        <rect x="260" y="6" width="60" height="64" rx="9" fill="url(#${I}gls)"/>
        <g class="lvf-ok" opacity="0" transform="translate(290 40) rotate(-7)"><rect x="-50" y="-9" width="100" height="18" rx="2.4" fill="#04140f" fill-opacity=".85" stroke="${p.b}" stroke-width="1.4"/>
          <path d="M-43 0l3.4 3.6 6.4-7.4" stroke="${p.b}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          <text class="lvf-okt" x="6.5" y="2.5" text-anchor="middle" font-family="monospace" font-size="7" font-weight="900" fill="${p.b}" letter-spacing=".4">AGENT VERIFIED</text></g>
        <g class="lvf-err" font-family="monospace" font-size="5.6" font-weight="700" fill="${p.c}" opacity="0"><text class="lvf-errt" x="150" y="50">SCAN ABORTED</text></g>`;
      return lvRoot('scanner', s);
    } };
    LV.scanner = {
      init(B) { const q = c => B.g.querySelector(c); Object.assign(B, { rev: q('.lvf-rev'), line: q('.lvf-line'), bar: q('.lvf-bar'), t2: q('.lvf-t2'), ok: q('.lvf-ok'), okg: q('.lvf-okg'), err: q('.lvf-err'), p: 0, on: false, done: 0, eT: 0 });
        q('.lvf-t1').textContent = lvT('BIOMETRIC GATE', 'CONTRÔLE BIOMÉTRIQUE'); q('.lvf-okt').textContent = lvT('AGENT VERIFIED', 'AGENT VÉRIFIÉ'); q('.lvf-errt').textContent = lvT('SCAN ABORTED', 'SCAN INTERROMPU'); this.idle(B); },
      idle(B) { B.t2.textContent = lvT('HOLD TO SCAN', 'MAINTIENS POUR SCANNER'); },
      down(B) { if (B.done > 0) return; B.on = true; B.p = 0; B.g.classList.add('lv-scan'); B.t2.textContent = lvT('SCANNING…', 'ANALYSE…'); lvWake(B); },
      tap(B) { if (B.done > 0) return; this.stop(B, false); B.t2.textContent = lvT('HOLD YOUR FINGER', 'GARDE LE DOIGT POSÉ'); clearTimeout(B.iT); B.iT = setTimeout(() => { if (!B.on && B.done <= 0) this.idle(B); }, 1500); },
      release(B, pt, cancel, tapped) { if (!B.on || tapped) return; const p0 = B.p; this.stop(B, false); if (!cancel && p0 > .2) { B.eT = 1.2; lvWake(B); } },
      stop(B, keep) { B.on = false; if (!keep) { B.p = 0; B.rev.setAttribute('height', '0'); B.bar.setAttribute('width', '0'); B.line.setAttribute('opacity', '0'); B.g.classList.remove('lv-scan'); this.idle(B); } },
      frame(B, dt) {
        if (B.on) { B.p = Math.min(1, B.p + dt / 1.7); const ph = B.p * 3, y = 8 + 58 * (ph % 2 < 1 ? ph % 1 : 1 - ph % 1);
          B.line.setAttribute('transform', `translate(0 ${f(y)})`); B.line.setAttribute('opacity', '1'); B.rev.setAttribute('height', f(Math.min(60, B.p * 62)));
          B.bar.setAttribute('width', f(90 * B.p)); B.t2.textContent = lvT('SCANNING… ', 'ANALYSE… ') + Math.round(B.p * 100) + lvT('%', ' %');
          if (B.p >= 1) { this.stop(B, true); B.line.setAttribute('opacity', '0'); B.done = 2.8; B.g.classList.add('lv-ok'); B.t2.textContent = lvT('ACCESS GRANTED', 'ACCÈS AUTORISÉ'); lvVib([12, 50, 12]); } }
        if (B.done > 0) { const t = 2.8 - B.done; B.done -= dt; const o = t < .25 ? lvE.out(t / .25) : B.done < .4 ? Math.max(0, B.done / .4) : 1;
          B.ok.setAttribute('opacity', lvO(o)); B.ok.setAttribute('transform', `translate(290 40) rotate(-7) scale(${(1 + .5 * (1 - Math.min(1, t / .25))).toFixed(3)})`); B.okg.setAttribute('opacity', lvO(o * (.7 + .3 * Math.sin(t * 6))));
          if (B.done <= 0) { B.ok.setAttribute('opacity', '0'); B.okg.setAttribute('opacity', '0'); B.g.classList.remove('lv-ok', 'lv-scan'); this.stop(B, false); } }
        if (B.eT > 0) { B.eT -= dt; B.err.setAttribute('opacity', lvO(Math.max(0, Math.min(1, B.eT * 3)))); if (B.eT <= 0) B.err.setAttribute('opacity', '0'); }
        return B.on || B.done > 0 || B.eT > 0;
      }
    };

    /* ===== 8. Day & night: tap = the sun sets and the moon rises (or the other way round); windows, lamps, stars and the saucer follow ===== */
    SC['lv-daynight'] = { anim: true, live: 'daynight', d: { a: '#ffd98a', b: '#7fe3c2', c: '#1d3555', g1: '#050a18', g2: '#1a3560' }, f(p, R, I) {
      const warm = ['#ffd98a', '#ffe8b0', '#ffc15e'];
      const cloud = (x, y, s1) => `<g transform="translate(${x} ${y}) scale(${s1})"><path d="M0 0q0-6 6-6q2-6 9-5q5-4 10 1q6 0 6 6q4 1 3 4H-3q-2-2 3-4z" fill="#fff" opacity=".85"/></g>`;
      let s = `<defs><linearGradient id="${I}nk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
          <linearGradient id="${I}dk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa3e8"/><stop offset=".7" stop-color="#9fd6ff"/><stop offset="1" stop-color="#ffe3b0"/></linearGradient>
          <radialGradient id="${I}sun"><stop offset="0" stop-color="#fffbe6"/><stop offset=".3" stop-color="#ffe27a"/><stop offset=".55" stop-color="#ffc94a" stop-opacity=".35"/><stop offset="1" stop-color="#ffc94a" stop-opacity="0"/></radialGradient>
          <radialGradient id="${I}mn"><stop offset="0" stop-color="#fff6dc" stop-opacity=".5"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient>
          <radialGradient id="${I}lp"><stop offset="0" stop-color="#ffd98a" stop-opacity=".8"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
          ${winPat(I + '1', R, 48, 60, 6, 6, .34, warm)}${winPat(I + '2', R, 56, 63, 7, 7, .4, warm)}${saucerDefs(I)}</defs>
        <rect width="400" height="100" fill="url(#${I}nk)"/><rect class="lvd-day" width="400" height="100" fill="url(#${I}dk)"/>
        <g class="lvd-night">${stars(R, 60, 400, 60, { tw: .15 })}</g>
        <g class="lvd-arc" style="transform-origin:300px 118px">
          <g transform="translate(300 30)"><circle r="24" fill="url(#${I}mn)"/><circle r="8.5" fill="#f4ecd8"/><circle cx="-2.4" cy="-1.6" r="1.7" fill="#d8c9a6" opacity=".55"/><circle cx="2.4" cy="2.4" r="1.2" fill="#d8c9a6" opacity=".5"/><circle cx="2.6" cy="-3" r=".9" fill="#d8c9a6" opacity=".4"/></g>
          <g transform="translate(300 206)"><circle r="22" fill="url(#${I}sun)"/><circle r="7.5" fill="#fff4c2"/></g></g>
        <g class="lvd-day">${cloud(180, 24, 1)}${cloud(330, 14, .7)}<g${st('--x0:0px;--x1:-120px', a('xa-cross', 30, -8))}>${cloud(380, 38, .55)}</g>
          <g fill="none" stroke="#24405e" stroke-width=".8" stroke-linecap="round"><g${st('--x1:-30px;--x2:30px', a('xa-drift', 9, 0, 'ease-in-out', 'alternate'))}><path d="M240 30q2-2 4 0q2-2 4 0M252 26q1.6-1.6 3.2 0q1.6-1.6 3.2 0"/></g></g></g>
        <g class="lvd-night"><g transform="translate(360 30)"><g${st('--x1:-70px;--x2:6px', a('xa-drift', 8, 0, 'ease-in-out', 'alternate'))}><g${st('--dy:-2px', a('xa-bob', 2.2, 0, 'ease-in-out'))}><g transform="scale(.6)">${saucer(I, p.b, 1)}</g></g></g></g></g>
        <g class="lvd-b1">${cityStrip(R, I, 1, { cw: 6, w0: 14, w1: 34, h0: 26, h1: 56, fill: '#0f1c30', win: 1, gap: .2, ant: .3, lr: .9, tower: 1 })}</g>
        <g class="lvd-b2">${cityStrip(R, I, 2, { cw: 7, w0: 16, w1: 40, h0: 12, h1: 34, fill: '#04070d', win: 1, gap: .25, ant: .15, lr: 1, tower: 1 })}</g>
        <rect y="94" width="400" height="6" class="lvd-road"/>
        ${[160, 236, 312, 388].map(x => `<g transform="translate(${x} 94)"><rect x="-.6" y="-16" width="1.2" height="16" fill="#0b0f17"/><path d="M-.6-16h3.6" stroke="#0b0f17" stroke-width="1.1"/><circle class="lvd-lamp" cx="3" cy="-15" r="6" fill="url(#${I}lp)"/><circle cx="3" cy="-15" r="1" class="lvd-bulb"/></g>`).join('')}
        <g class="lvd-sw" transform="translate(372 10)"><rect x="-14" y="-5.6" width="28" height="11.2" rx="5.6" fill="#000" fill-opacity=".45" stroke="#fff" stroke-opacity=".55" stroke-width=".5"/>
          <g class="lvd-knob"><circle cx="-8.4" cy="0" r="4.4" fill="#f4ecd8"/><g class="lvd-night"><circle cx="-7.2" cy="-1.2" r="3.4" fill="#26324a"/></g>
            <g class="lvd-day" fill="#ffb347"><circle cx="-8.4" cy="0" r="2.2"/></g></g></g>`;
      return lvRoot('daynight', s);
    } };
    LV.daynight = {
      init(B) { B.arc = B.g.querySelector('.lvd-arc'); B.k = 0; const h = new Date().getHours(); if (h >= 7 && h < 19) this.set(B, 1, true); },
      set(B, k, now) { if (now) B.g.classList.add('lv-inst'); B.k = k; B.g.classList.toggle('lv-day', k % 2 === 1); B.arc.style.transform = `rotate(${-k * 180}deg)`;
        if (now) { void getComputedStyle(B.arc).transform; setTimeout(() => B.g.classList.remove('lv-inst'), 60); } },
      tap(B) { const t = performance.now(); if (t < (B.cool || 0)) return; B.cool = t + 600; this.set(B, B.k + 1); lvVib(6); }
    };

    /* ---------- the ONE helper: input, pause, budget, the shared rAF loop, device tilt, the agent card tilt ---------- */
    const lvB = new Set(), lvCards = new Set(); let lvRaf = 0, lvNap = 0, lvLast = 0, lvIo = null, lvScanT = 0;
    const lvCalm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof calmNow === 'function' && !!calmNow()); } catch (e) { return false; } };
    const lvOff = B => !!B.host.closest('.eco-off') || document.hidden;
    const lvToSvg = (B, x, y) => { try { const m = B.svg.getScreenCTM(); if (!m) return null; const p0 = B.svg.createSVGPoint(); p0.x = x; p0.y = y; const q = p0.matrixTransform(m.inverse()); return { x: q.x, y: q.y }; } catch (e) { return null; } };
    const lvCenter = (B, el) => { const r = el.getBoundingClientRect(); return r.width ? lvToSvg(B, r.left + r.width / 2, r.top + r.height / 2) : null; };
    const lvPt = (B, e) => lvToSvg(B, e.clientX, e.clientY);
    const lvErr = e => { try { window.EcoLive.err = String(e && e.stack || e); } catch (e2) {} };
    function lvWake(B) { if (B) B.run = true; if (lvRaf) return; clearTimeout(lvNap); lvNap = 0; lvLast = performance.now(); lvRaf = requestAnimationFrame(lvTick); }
    function lvTick(now) {
      if (Q.skip('lv', now)) { lvRaf = Q.raf(lvTick); return; }   // lite quality: ~30 fps
      lvRaf = 0; const dt = Math.min(.05, Math.max(0, (now - lvLast) / 1000)); lvLast = now; let go = 0, wait = 0;
      lvB.forEach(B => { if (!B.svg.isConnected) { lvDrop(B); return; } if (!B.run) return; if (!B.vis || lvOff(B)) { wait++; return; }
        let k = false; try { k = B.C.frame ? B.C.frame(B, dt) : false; } catch (e) { k = false; lvErr(e); } B.run = !!k; if (k) go++; });
      if (go) lvRaf = Q.raf(lvTick); else if (wait && !lvNap) lvNap = setTimeout(() => { lvNap = 0; lvWake(); }, 400);
    }
    function lvDrop(B) { lvB.delete(B); if (lvIo) lvIo.unobserve(B.host); clearTimeout(B.hT); lvOri.check(); }
    const lvObs = el => { if (!lvIo) lvIo = new IntersectionObserver(es => es.forEach(en => { const b = en.target.__lv, c = en.target.__lvc; if (b) { b.vis = en.isIntersecting; if (b.vis && b.run) lvWake(); } if (c) c.vis = en.isIntersecting; })); lvIo.observe(el); };
    function lvAdopt(g) {
      g.setAttribute('data-lvon', '1');
      const svg = g.ownerSVGElement, kind = g.dataset.lv, C = LV[kind]; if (!svg || !C || lvCalm() || svg.classList.contains('sc-still')) return;
      const host = svg.closest('.eco-ban') || svg.parentElement; if (!host || host.__lv) return;
      const B = { svg, g, host, kind, C, vis: true, run: false, P: null }; host.__lv = B; host.classList.add('lv-host');
      const fire = (name, ...args) => { if (lvOff(B) || lvCalm()) return; const fn = C[name]; if (fn) try { fn.call(C, B, ...args); } catch (e) { lvErr(e); } };
      const opt = { passive: true };
      host.addEventListener('pointerdown', e => { if (e.button > 0 || (B.P && B.P.id !== e.pointerId)) return; const pt = lvPt(B, e); if (!pt) return;
        B.P = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false, held: false };
        clearTimeout(B.hT); B.hT = setTimeout(() => { if (B.P && !B.P.moved) { B.P.held = true; fire('hold', lvToSvg(B, B.P.lx, B.P.ly) || pt, B.P); } }, 320);
        fire('down', pt, B.P); }, opt);
      host.addEventListener('pointermove', e => { const pt = lvPt(B, e); if (!pt) return;
        if (B.P && B.P.id === e.pointerId) { B.P.lx = e.clientX; B.P.ly = e.clientY; if (!B.P.moved && Math.hypot(e.clientX - B.P.x, e.clientY - B.P.y) > 8) { B.P.moved = true; if (!B.P.held) clearTimeout(B.hT); } if (B.P.moved || B.P.held) fire('drag', pt, B.P); }
        else if (e.pointerType === 'mouse' && !B.P) fire('hover', pt); }, opt);
      const up = (e, cancel) => { if (!B.P || B.P.id !== e.pointerId) return; clearTimeout(B.hT); const P = B.P, pt = lvPt(B, e); B.P = null;
        if (cancel) { fire('release', null, true); return; }
        if (!P.moved && !P.held && performance.now() - P.t < 450) { if (pt) fire('tap', pt); fire('release', pt, false, true); } else fire('release', pt, false); };
      host.addEventListener('pointerup', e => up(e, false), opt); host.addEventListener('pointercancel', e => up(e, true), opt);
      host.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { if (B.P && B.P.id === e.pointerId) up(e, false); fire('leave'); } }, opt);
      if (kind === 'tilt') host.addEventListener('click', () => { if (!lvCalm()) lvOri.ask(); });   /* iOS 13+: requestPermission must run inside a click */
      lvObs(host); lvB.add(B);
      try { C.init && C.init(B); } catch (e) { lvErr(e); }
    }
    /* phone tilt (DeviceOrientation): one listener, only while a tilt banner or an agent card is on the page; iOS asks once, on a tap of the tilt banner */
    const lvOri = { on: false, asked: false, b: null, g: null,
      h(e) { if (e.beta == null || e.gamma == null) return; const o = lvOri; if (o.b == null) { o.b = e.beta; o.g = e.gamma; } o.b += (e.beta - o.b) * .004; o.g += (e.gamma - o.g) * .004;
        o.push(lvCl((e.gamma - o.g) / 16, -1, 1), lvCl((e.beta - o.b) / 16, -1, 1)); },
      push(x, y) { if (lvCalm()) return; lvB.forEach(B => { if (B.kind === 'tilt' && B.vis && !lvOff(B)) LV.tilt.ori(B, x, y); }); lvCards.forEach(c => { if (c.vis && !c.hover && Math.abs(x - (c.ox || 0)) + Math.abs(y - (c.oy || 0)) > .02) { c.ox = x; c.oy = y; lvCardSet(c, x, y, .55); } }); },   /* dead-zone: sensor noise does not restyle the card 60×/s */
      need() { if (this.on || typeof window.DeviceOrientationEvent === 'undefined') return; this.on = true; addEventListener('deviceorientation', this.h, { passive: true }); },
      check() { if (this.on && ![...lvB].some(B => B.kind === 'tilt') && !lvCards.size) { removeEventListener('deviceorientation', this.h); this.on = false; this.b = null; } },
      ask() { const D = window.DeviceOrientationEvent; if (this.asked || !D || typeof D.requestPermission !== 'function') return; this.asked = true;
        /* granted = listen; denied = drag / mouse only (never asked again); an error (no gesture, prompt busy) = may ask on the next tap */
        try { D.requestPermission().then(s => { if (s === 'granted') { this.on = false; this.need(); } }).catch(() => { this.asked = false; }); } catch (e) { this.asked = false; } } };
    /* the agent card: a gentle 3D tilt (mouse over it on a computer, phone tilt when available) + a soft glare on generated cards */
    function lvCardSet(c, x, y, g) { const el = c.el; el.style.setProperty('--lvx', f(-y * 6) + 'deg'); el.style.setProperty('--lvy', f(x * 8) + 'deg'); el.style.setProperty('--lgx', f(50 + x * 45) + '%'); el.style.setProperty('--lgy', f(40 + y * 40) + '%'); el.style.setProperty('--lgo', String(g)); }
    function lvCard(el) {
      el.setAttribute('data-lvon', '1'); if (lvCalm()) return;
      const c = { el, vis: true, hover: false }; el.__lvc = c; el.classList.add('lv-tilt'); lvCards.add(c);
      el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || lvCalm()) return; const r = el.getBoundingClientRect(); if (!r.width) return; c.hover = true; lvCardSet(c, lvCl((e.clientX - r.left) / r.width * 2 - 1, -1, 1), lvCl((e.clientY - r.top) / r.height * 2 - 1, -1, 1), 1); }, { passive: true });
      el.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; c.hover = false; lvCardSet(c, 0, 0, 0); }, { passive: true });
      lvObs(el); lvOri.need();
    }
    function lvScan() {
      lvScanT = 0;
      lvB.forEach(B => { if (!B.svg.isConnected) lvDrop(B); });
      lvCards.forEach(c => { if (!c.el.isConnected) { lvCards.delete(c); if (lvIo) lvIo.unobserve(c.el); } }); lvOri.check();
      document.querySelectorAll('svg.eco-sc:not(.sc-still) [data-lv]:not([data-lvon])').forEach(lvAdopt);
      document.querySelectorAll('#main .flip:not([data-lvon])').forEach(lvCard);
    }
    const lvKick = () => { if (!lvScanT) lvScanT = setTimeout(lvScan, 60); };
    /* mutations made by the live scenes themselves (terminal typing, bubbles) or by the portrait / companion layers never need a rescan */
    const lvMine = m => { const t = m.target; return !!(t && t.nodeType === 1 && t.closest && t.closest('.lv, .pc-ov, svg.pc-fx, .pc-xr')); };
    const lvStart = () => { try { new MutationObserver(ms => { if (!ms.every(lvMine)) lvKick(); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {} lvKick(); };
    if (typeof document !== 'undefined') { if (document.body) lvStart(); else document.addEventListener('DOMContentLoaded', lvStart); }
    window.EcoLive = { scan: lvScan, kinds: () => Object.keys(LV), list: () => [...lvB].map(B => ({ kind: B.kind, vis: B.vis, off: lvOff(B), run: B.run })), cards: () => lvCards.size, tilt: (x, y) => lvOri.push(x, y), err: '' };

    /* ---------- styles of the live banners ---------- */
    const lvCSS = `
.lv-host{touch-action:pan-y;touch-action:pan-y pinch-zoom;-webkit-touch-callout:none;cursor:pointer;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
.lvt-ln{white-space:pre}
.lv .lvn-dz{opacity:0;transition:opacity .4s}.lv-dazed .lvn-dz{opacity:1}.lvn-orb{transform-box:fill-box;transform-origin:center}.lv-dazed .lvn-orb{animation:lv-spin 1.1s linear infinite}
@keyframes lv-spin{to{transform:rotate(360deg)}}
.lv-searchlight.lv-ctl .lvs-sw{animation-play-state:paused!important}
.lvs-lit{transition:opacity .25s}.lv-lit .lvs-lit{opacity:.9}
.lvs-r{transform-box:fill-box;transform-origin:50% 50%}
.lvs-r.lv-wob{animation:lv-wob 1s ease-out}.lvs-r.lv-flee{animation:lv-flee 2.4s cubic-bezier(.5,0,.3,1)}.lvs-r.lv-beam .lvs-tb{animation:lv-tb 1.8s ease-out}
@keyframes lv-wob{0%,100%{transform:rotate(0)}15%{transform:rotate(-16deg)}35%{transform:rotate(12deg)}55%{transform:rotate(-7deg)}75%{transform:rotate(3deg)}}
@keyframes lv-flee{0%{transform:translate(0,0) scale(1);opacity:1}10%{transform:translate(-4px,2px) scale(1.05)}32%{transform:translate(90px,-46px) scale(.35);opacity:0}68%{transform:translate(-110px,-30px) scale(.35);opacity:0}100%{transform:translate(0,0) scale(1);opacity:1}}
@keyframes lv-tb{0%{opacity:0}15%,70%{opacity:1}100%{opacity:0}}
.lvc-ok{opacity:.25;transition:opacity .2s}.lvc-on-u2 .lvc-ok{opacity:1}
.lvc-cg{transition:opacity .3s}.lvc-on-cpu .lvc-cg,.lvc-all .lvc-cg{opacity:1}.lvc-bib{transition:fill .3s}.lvc-on-cpu .lvc-bib,.lvc-all .lvc-bib{fill:#0b3a2a}
.lvc-dg,.lvc-dc{transition:opacity .35s}
.lvc-l0 .lvc-d0 .lvc-dg,.lvc-l1 .lvc-d1 .lvc-dg,.lvc-l2 .lvc-d2 .lvc-dg,.lvc-l0 .lvc-d0 .lvc-dc,.lvc-l1 .lvc-d1 .lvc-dc,.lvc-l2 .lvc-d2 .lvc-dc{opacity:1}
.lvc-hint{transition:opacity .3s}.lvc-moved .lvc-hint,.lv-grab .lvc-hint{opacity:0}
.lvc-win{transition:opacity .4s}.lvc-all .lvc-win{opacity:1}.lvc-all .lvc-d .lvc-dg{animation:lv-pulse .5s ease-in-out infinite alternate}
@keyframes lv-pulse{from{opacity:.55}to{opacity:1}}
.lv-zap .lvc-sp{animation:lv-zap .45s ease-out}
@keyframes lv-zap{0%{opacity:1}30%{opacity:.4}60%{opacity:1}}
.lvh-b{animation:lv-bub 1.6s ease-in both}
@keyframes lv-bub{0%{transform:translate(0,0) scale(.3);opacity:0}12%{opacity:1;transform:translate(0,-3px) scale(1)}100%{transform:translate(var(--dx,0px),var(--dy,-60px)) scale(1.1);opacity:0}}
.lvh-fin{transform-box:fill-box;transform-origin:0% 50%}.lv-swim .lvh-fin{animation:lv-fin .16s ease-in-out infinite alternate}
@keyframes lv-fin{from{transform:scaleX(1)}to{transform:scaleX(.55)}}
.lvf-idle{transition:opacity .3s}.lv-scan .lvf-idle,.lv-ok .lvf-idle{opacity:0}
.lvf-pad{transition:stroke .3s}.lv-scan .lvf-pad{stroke-opacity:1}.lv-ok .lvf-pad{stroke:#7fe3c2;stroke-opacity:1}
.lv-scan .lvf-t2,.lv-ok .lvf-t2{animation:none!important;opacity:1}
.lvd-day{opacity:0;transition:opacity 1.4s ease-in-out}.lv-day .lvd-day{opacity:1}
.lvd-night{transition:opacity 1.2s ease-in-out}.lv-day .lvd-night{opacity:0}
.lvd-arc{transition:transform 1.6s cubic-bezier(.45,0,.25,1)}
.lvd-b1 g{transition:fill 1.4s}.lv-day .lvd-b1 g{fill:#5b7aa0}.lvd-b2 g{transition:fill 1.4s}.lv-day .lvd-b2 g{fill:#2c4566}
.lvd-b1 rect[fill^="url"],.lvd-b2 rect[fill^="url"]{transition:opacity 1.2s}.lv-day .lvd-b1 rect[fill^="url"],.lv-day .lvd-b2 rect[fill^="url"]{opacity:.12}
.lvd-road{fill:#05080d;transition:fill 1.4s}.lv-day .lvd-road{fill:#3a4450}
.lvd-lamp{transition:opacity 1s}.lv-day .lvd-lamp{opacity:0}.lvd-bulb{fill:#fff3c4;transition:fill 1s}.lv-day .lvd-bulb{fill:#6b7480}
.lvd-knob{transition:transform .45s cubic-bezier(.3,1.4,.5,1)}.lv-day .lvd-knob{transform:translateX(16.8px)}
.lv-inst,.lv-inst *{transition:none!important}
.flip.lv-tilt{position:relative;transform:perspective(1100px) rotateX(var(--lvx,0deg)) rotateY(var(--lvy,0deg));transition:transform .2s ease-out}
.flip.lv-tilt.gcard::after{content:'';position:absolute;inset:0;border-radius:2.6cqw;pointer-events:none;background:radial-gradient(70% 90% at var(--lgx,50%) var(--lgy,40%),rgba(255,255,255,.16),transparent 70%);opacity:var(--lgo,0);transition:opacity .3s}
@media (prefers-reduced-motion:reduce){.flip.lv-tilt{transform:none!important}.flip.lv-tilt::after{display:none}.lvd-arc,.lvd-day,.lvd-night{transition:none!important}}`;
    if (typeof document !== 'undefined' && !document.getElementById('lv-css')) { const el = document.createElement('style'); el.id = 'lv-css'; el.textContent = lvCSS; (document.head || document.documentElement).appendChild(el); }
  }
/* 09-portraits-companions — Batch B of ROADMAP-INTERACTIVE.md (owner: this file only).
   1. Interactive portraits: eyes that follow the finger / mouse (BDS cartoon portraits), hold = X-ray scan (any portrait ≥ 56 px),
      ripple / splash on touch for water frames (ripple, BDS porthole, r.touch 'water') and flames for fire frames (flame, r.touch 'fire').
   2. Companions: cosmetic moods (time of day + the owner's real scores / daily streak, never punishing), a celebration for a new record,
      and they collect things (the saucer tractor-beams a coin, the K-9 a bone, others sparkles). Two new kinds: bot, manta.
   3. Touch trail (family 'trail'): the owner's trail follows the VISITOR's finger / mouse over the owner's profile page.
   Rules: never preventDefault on pointer/touch (a quick tap still opens profiles, scroll is untouched), only passive listeners,
   rAF loops run only while something is moving and stop when idle, everything is off with reduced motion / calm mode.
   Wrapped in its own scope (08 and 10 live in the same IIFE); EcoFX gets the exports once 07 has created it (microtask). */
(() => {
  const TT = (en, fr) => { try { return L(en, fr); } catch (e) { return en; } };
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof calmNow === 'function' && !!calmNow()); } catch (e) { return false; } };
  const vib = n => { try { FX.vibrate(n); } catch (e) {} };
  const now = () => performance.now();
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const rgba = (h, al) => { h = col(h, '#ffffff').slice(1); if (h.length === 3) h = h.replace(/./g, x => x + x); const n = parseInt(h.slice(0, 6), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${al})`; };
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; };
  const day = (ms) => { try { return new Date(ms || Date.now()).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }); } catch (e) { return new Date(ms || Date.now()).toISOString().slice(0, 10); } };
  const parisHour = () => { try { return +new Date().toLocaleString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }) % 24; } catch (e) { return new Date().getHours(); } };
  const userOf = id => { try { return (DB.d.users || []).find(u => u.id === id) || null; } catch (e) { return null; } };

  /* ======================= 1a. BDS portraits inline + eyes that follow ======================= */
  const SVGC = {}; let PN = 0;
  const svgOk = t => /^<svg[\s>]/.test(t) && !/<script|\son\w+\s*=|javascript:|<foreignObject/i.test(t);
  function svgText(src) {
    if (!SVGC[src]) SVGC[src] = (async () => { try { let t = (await (await fetch(src)).text()).trim(); t = t.replace(/<metadata[\s\S]*?<\/metadata>/g, ''); return svgOk(t) ? t.replace(/\swidth="\d+"\sheight="\d+"/, '') : ''; } catch (e) { return ''; } })();
    return SVGC[src];
  }
  const prefixIds = (t, p) => t.replace(/\bid="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`).replace(/href="#([^"]+)"/g, `href="#${p}$1"`);
  /* the hero / sheet portrait is an <img>: swap it for the same SVG inline (unique ids) so its eyes can move */
  async function inlinePortrait(img) {
    img.dataset.pc = '1'; const src = img.getAttribute('src') || ''; if (!/^art\/bds\/team\/[a-z]+\.svg$/.test(src)) return;
    const t = await svgText(src); if (!t || !img.isConnected) return;
    const w = document.createElement('span'); w.innerHTML = prefixIds(t, 'pc' + (++PN).toString(36) + '_');
    const s = w.firstElementChild; if (!s) return; s.classList.add('eco-pimg'); s.setAttribute('data-src', src); s.setAttribute('aria-hidden', 'true');
    img.replaceWith(s); rigEyes(s);
  }
  const EY = new Set(); let eyRaf = 0, eyLast = 0, eyIO = null, glT = 0;
  const PTR = { x: 0, y: 0, t: -1e9 };
  function rigEyes(svg) {
    if (svg.dataset.pce) return; svg.dataset.pce = '1';
    if (calm()) return;
    const g = [...svg.querySelectorAll('g[clip-path]')].find(x => /ey\)$/.test(x.getAttribute('clip-path') || ''));
    if (!g) return;
    const circ = [...g.querySelectorAll(':scope > circle')]; if (circ.length < 4) return;
    const eyes = [];
    /* per eye: iris + ring + pupil move together, the highlight moves less (it is a reflection) */
    const hl = circ.filter(c => c.getAttribute('fill') === '#fff'), body = circ.filter(c => !hl.includes(c));
    const centres = [...new Set(body.map(c => Math.round(+c.getAttribute('cx'))))].sort((p, q) => p - q);
    centres.forEach(cx => { const ge = mk('g', { class: 'pc-ei' }), gh = mk('g', { class: 'pc-eh' });
      const mine = body.filter(c => Math.abs(+c.getAttribute('cx') - cx) < 2), hs = hl.filter(c => Math.abs(+c.getAttribute('cx') - cx) < 4);
      if (!mine.length) return; mine[0].before(ge); mine.forEach(c => ge.appendChild(c)); ge.after(gh); hs.forEach(c => gh.appendChild(c));
      eyes.push({ ge, gh, cx, cy: +mine[0].getAttribute('cy') || 94, x: 0, y: 0, tx: 0, ty: 0, sx: '' }); });
    if (!eyes.length) return;
    g.classList.add('pc-ey'); g.style.animationDelay = (-((PN * 1.7 + eyes[0].cx + EY.size * 2.3) % 5)).toFixed(2) + 's';
    svg.classList.add('pc-eyes');
    const vb = (svg.getAttribute('viewBox') || '0 0 200 200').split(/[\s,]+/).map(Number);
    const R = { svg, eyes, vb, vis: true, gx: 0, gy: 0 };
    EY.add(R); svg.__pcr = R;
    if (!eyIO) eyIO = new IntersectionObserver(es => es.forEach(e => { const r = e.target.__pcr; if (r) r.vis = e.isIntersecting; }));
    eyIO.observe(svg); eyWake(); glance();
  }
  function eyWake() { if (!eyRaf && EY.size && !calm()) { const n = now(); if (n - eyLast > 100) eyLast = n - 16; eyRaf = requestAnimationFrame(eyTick); } }   // keeps the real dt across a throttled pause
  /* idle: every few seconds the eyes glance somewhere (or back to the centre) */
  function glance() { if (glT) return; glT = setTimeout(() => { glT = 0; if (!EY.size) return; EY.forEach(R => { const r = Math.random(); R.gx = r < .35 ? 0 : (Math.random() - .5) * 2; R.gy = r < .35 ? 0 : (Math.random() - .5) * 1.2; }); eyWake(); glance(); }, 2200 + Math.random() * 2600); }
  function eyTick(t) {
    if (Q.skip('ey', t)) { eyRaf = Q.raf(eyTick); return; }   // lite quality: ~30 fps
    eyRaf = 0; const dt = Math.min(.05, Math.max(0, (t - eyLast) / 1000)); eyLast = t; let busy = false;
    const live = now() - PTR.t < 2600, lq = Q.lite();
    EY.forEach(R => {
      if (!R.svg.isConnected) { EY.delete(R); if (eyIO) eyIO.unobserve(R.svg); return; }
      if (!R.vis || document.hidden) return;
      let rect = null, comp = null;
      if (!live && !Q.lite()) { const h = R.svg.closest('.eco-hero'), fb = h && !h.querySelector('.eco-comp.eco-off') && h.querySelector('.eco-comp svg[data-on] .fb'); if (fb) comp = fb.getBoundingClientRect(); }
      if (live || comp) {   /* lite quality: the portrait's place is read at most every 250 ms (a layout read per frame is the costly part) */
        const lt = Q.lite(), tn = lt ? now() : 0;
        if (!lt || !R.rc || tn - R.rcT > 250) { R.rc = R.svg.getBoundingClientRect(); R.rcT = tn; }
        rect = R.rc; }
      R.eyes.forEach(E => {
        if (rect && rect.width > 4) {
          const ex = rect.left + (E.cx - R.vb[0]) / R.vb[2] * rect.width, ey = rect.top + (E.cy - R.vb[1]) / R.vb[3] * rect.height;
          const px = live ? PTR.x : comp.left + comp.width / 2, py = live ? PTR.y : comp.top + comp.height / 2;
          const dx = px - ex, dy = py - ey, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / (rect.width * .55));
          E.tx = dx / d * m * 2.5; E.ty = dy / d * m * 1.5;
        } else { E.tx = R.gx * 2.2; E.ty = R.gy * 1.3; }
        const k = Math.min(1, dt * (live ? 14 : 7)); E.x += (E.tx - E.x) * k; E.y += (E.ty - E.y) * k;
        if (Math.abs(E.tx - E.x) > .02 || Math.abs(E.ty - E.y) > .02) busy = true;
        const s = lq ? (Math.round(E.x * 4) / 4) + ' ' + (Math.round(E.y * 4) / 4) : E.x.toFixed(2) + ' ' + E.y.toFixed(2);   // lite: quarter-unit steps = fewer repaints of the portrait
        if (s !== E.sx) { E.sx = s; E.ge.setAttribute('transform', `translate(${s})`); E.gh.setAttribute('transform', `translate(${(E.x * .55).toFixed(2)} ${(E.y * .55).toFixed(2)})`); }
      });
      if (comp) busy = true;
    });
    if (!EY.size) return;
    /* full rate only while a finger / mouse is driving the eyes; glances and following the companion run at ~25 fps (weak phones) */
    if (live) eyRaf = Q.raf(eyTick);
    else if (busy) { eyRaf = -1; setTimeout(() => { eyRaf = 0; eyWake(); }, 40); }
  }

  /* ======================= 1b. hold = X-ray scan ======================= */
  const HOLD = 450;
  const XR_GAG = {
    human: ['HUMAN · probably', 'HUMAIN · probablement'], coffee: ['COFFEE LEVEL: HIGH', 'CAFÉ : NIVEAU ÉLEVÉ'],
    neuralyzer: ['NEURALYZER IN POCKET', 'NEURALYSEUR EN POCHE'], stowaway: ['STOWAWAY: 1', 'PASSAGER CLANDESTIN : 1'], android: ['ANDROID? NEGATIVE', 'ANDROÏDE ? NÉGATIF']
  };
  const SKULL = 'M33 43C33 27 41 20.5 50 20.5S67 27 67 43C67 49.5 65 52.5 62 54.5V59.5C62 62.5 60 63.6 57.6 63.6H42.4C40 63.6 38 62.5 38 59.5V54.5C35 52.5 33 49.5 33 43Z';
  function skeleton(gag) {
    const bone = 'fill="rgba(225,250,255,.16)" stroke="#e6fbff" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"';
    const body = `<path d="M46.4 65.5h7.2v3.2h-7.2zM46.8 70.3h6.4v3.1h-6.4zM47.2 75h5.6v3h-5.6z"/><path d="M50 80C42 79.6 31 79.6 18 84.5M50 80C58 79.6 69 79.6 82 84.5" fill="none" stroke-width="2.4"/>
      <circle cx="17" cy="85" r="3.2"/><circle cx="83" cy="85" r="3.2"/><path d="M50 80V104" fill="none" stroke-width="2"/>
      <path d="M49 86C41 85.5 32 88 27 94M51 86C59 85.5 68 88 73 94M49 92C42 91.6 34 94 30 100M51 92C58 91.6 66 94 70 100M49 98C43 97.8 37 100 34 104M51 98C57 97.8 63 100 66 104" fill="none"/>`;
    let extra = '';
    if (gag === 'coffee') extra = `<g transform="translate(53 80)"><path d="M0 0h10v8a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3z" fill="rgba(255,211,107,.3)" stroke="#ffd36b" stroke-width="1.1"/><path d="M10 2.4h1.6a2.3 2.3 0 0 1 0 4.6H10" fill="none" stroke="#ffd36b" stroke-width="1.1"/><path d="M3 -2q-1.4-2 0-4M6.6 -2q-1.4-2 0-4" fill="none" stroke="#ffd36b" stroke-width=".9" opacity=".8" class="pc-stm"/></g>`;
    if (gag === 'neuralyzer') extra = `<g transform="translate(33 90) rotate(-58)"><rect x="-1" y="-1.9" width="15" height="3.8" rx="1.6" fill="rgba(191,243,255,.25)" stroke="#bff3ff" stroke-width="1"/><circle cx="-1.2" cy="0" r="2.2" fill="#fff" class="pc-blk"/></g>`;
    if (gag === 'stowaway') extra = `<g transform="translate(50 30)"><path d="M0-5.4C-4-5.4-5.6-2.4-5-.4-4.3 2-2.4 3.6 0 3.6S4.3 2 5-.4C5.6-2.4 4-5.4 0-5.4z" fill="rgba(143,224,138,.35)" stroke="#8fe08a" stroke-width=".9"/><path d="M-3.4-1.3q1.4-1.2 2.6 0q-.9 1.6-2.6 0zM3.4-1.3q-1.4-1.2-2.6 0q.9 1.6 2.6 0z" fill="#8fe08a"/><path d="M5 .6q2.6-1 3-3.6" fill="none" stroke="#8fe08a" stroke-width=".9" stroke-linecap="round" class="pc-wave"/></g>`;
    if (gag === 'android') extra = `<g fill="none" stroke="#7fe3c2" stroke-width=".8" opacity=".95"><path d="M40 30h6l3 3M60 30h-6l-3 3M38 37h7M62 37h-7M50 24v6"/><rect x="46" y="31" width="8" height="6" rx="1" fill="rgba(127,227,194,.25)"/><circle cx="38" cy="37" r="1"/><circle cx="62" cy="37" r="1"/></g>`;
    const shades = `<path d="M35.5 41.6h12.4l-1 6.2c-.3 1.9-1.9 3-3.8 3h-3.3c-2 0-3.5-1.3-3.8-3.2zM64.5 41.6H52.1l1 6.2c.3 1.9 1.9 3 3.8 3h3.3c2 0 3.5-1.3 3.8-3.2zM47.9 42.6q2.1-1.3 4.2 0" fill="#05080c" stroke="#e6fbff" stroke-width=".9"/><path d="M37.6 43.4l3-1.2M54.4 43.4l3-1.2" stroke="#fff" stroke-width=".8" opacity=".7"/>`;
    const face = `<path d="M50 50.5l-2.6 4.6h5.2z" fill="#03141c" stroke="#e6fbff" stroke-width=".9"/><path d="M41.5 58.6h17M44 56.4v4.6M47 56.6v4.6M50 56.6v4.6M53 56.6v4.6M56 56.4v4.6" stroke="#e6fbff" stroke-width=".8" fill="none"/>`;
    return `<svg class="pc-xs" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><path d="${SKULL}" fill="none" stroke="#5ef2ff" stroke-width="5" stroke-opacity=".22" stroke-linejoin="round"/><g ${bone}>${body}<path d="${SKULL}"/></g>${face}${shades}${extra}</svg>`;
  }
  const XR = { el: null, lb: null, pic: null, av: null, t: 0, x: 0, y: 0, on: false, sup: 0, loop: 0 };
  const xrHost = t => { const av = t && t.closest && t.closest('.eco-av, .bds-ph'); if (!av || av.closest('.eco-tile, .cz-o, .eco-slot, .eco-mpic')) return null;
    const pic = av.querySelector(':scope > .eco-pic, :scope > .bds-pic'); if (!pic) return null; const r = pic.getBoundingClientRect(); return r.width >= 56 ? { av, pic } : null; };
  function xrIdent(av) { const h = av.closest('[data-uid]'), m = av.closest('[data-bm]'), p = av.querySelector('[data-src], img'); return (h && h.dataset.uid) || (m && m.dataset.bm) || (p && (p.getAttribute('data-src') || p.getAttribute('src'))) || 'x'; }
  function xrStart() {
    XR.t = 0; const { av, pic } = XR; if (!av || !pic || !pic.isConnected || calm()) return;
    const fk = (String(av.className).match(/\bfr-(circuit|hud|pixel)\b/) || [])[1];
    const gags = ['human', 'coffee', 'neuralyzer', 'stowaway'], gag = fk ? 'android' : gags[hash(xrIdent(av) + day()) % gags.length];
    pic.querySelectorAll('.pc-xr').forEach(x => x.remove()); av.querySelectorAll('.pc-xl').forEach(x => x.remove());
    pic.insertAdjacentHTML('beforeend', `<span class="pc-xr" aria-hidden="true"><span class="pc-xg"></span><span class="pc-xf"></span>${skeleton(gag)}<i class="pc-xb"></i></span>`);
    av.insertAdjacentHTML('beforeend', `<span class="pc-xl" aria-hidden="true">${esc(TT(...XR_GAG[gag]))}</span>`);
    const el = pic.querySelector('.pc-xr'), lb = av.querySelector('.pc-xl'); XR.el = el; XR.lb = lb; XR.on = true;
    const bx = (av.closest('.eco-hero, .bds-m, .eco-prev, #sheetBody') || document.body).getBoundingClientRect(), lr = lb.getBoundingClientRect();
    const dx = lr.left < bx.left + 4 ? bx.left + 4 - lr.left : lr.right > bx.right - 4 ? bx.right - 4 - lr.right : 0; if (dx) lb.style.marginLeft = Math.round(dx) + 'px';
    void el.offsetWidth; el.classList.add('on'); lb.classList.add('on'); vib(12);
    XR.loop = setTimeout(() => { if (XR.el === el) el.classList.add('loop'); }, 700);
  }
  function xrEnd() {
    clearTimeout(XR.t); clearTimeout(XR.loop); XR.t = 0;
    if (XR.on) { XR.sup = now() + 700; const el = XR.el, lb = XR.lb; if (el) { el.classList.remove('on', 'loop'); el.classList.add('off'); setTimeout(() => el.remove(), 420); } if (lb) { lb.classList.remove('on'); setTimeout(() => lb.remove(), 300); } }
    XR.on = false; XR.el = XR.lb = null; XR.av = XR.pic = null;
  }

  /* ======================= 1c. ripple / splash (water) and flames (fire) on frames ======================= */
  const FXL = new Set(), FZ = { on: false }; let fxRaf = 0, fxLast = 0;   // FZ: QA rigs freeze a splash to take a picture
  const touchKind = av => { const c = av.className; if (typeof c !== 'string') return ''; const m = c.match(/\bfr-t-(water|fire)\b/); if (m) return m[1]; if (/\bfr-(ripple|bds)\b/.test(c)) return 'water'; if (/\bfr-flame\b/.test(c)) return 'fire'; return ''; };
  function fxLayer(av) {
    let s = av.querySelector(':scope > svg.pc-fx'); if (s) return s;
    s = mk('svg', { class: 'pc-fx', viewBox: '-40 -40 180 180', 'aria-hidden': 'true', focusable: 'false' }); av.appendChild(s); s.__n = 0; return s;
  }
  function splash(av, cx, cy, small) {
    if (calm() || FXL.size > 6) return;
    const kind = touchKind(av); if (!kind) return;
    const cs = getComputedStyle(av), c1 = col((cs.getPropertyValue('--c1') || '').trim(), kind === 'fire' ? '#ffb347' : '#9fe7ff'), c2 = col((cs.getPropertyValue('--c2') || '').trim(), kind === 'fire' ? '#ff5a2a' : '#4dd0ff');
    const s = fxLayer(av), I = U(), g = mk('g', {}, s); s.__n++;
    const E = { s, g, t: 0, life: 1.15, parts: [], kind };
    if (kind === 'water') {
      const lum = h => { h = h.slice(1); if (h.length === 3) h = h.replace(/./g, x => x + x); const n = parseInt(h.slice(0, 6), 16); return (n >> 16 & 255) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; };
      const wc = /\bfr-bds\b/.test(av.className) ? c2 : (lum(c1) >= lum(c2) ? c1 : c2);   // the porthole's c1 is brass: its water is c2
      const d = mk('defs', {}, g); d.innerHTML = `<radialGradient id="${I}d" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="${wc}" stop-opacity=".95"/><stop offset="1" stop-color="${wc}" stop-opacity=".6"/></radialGradient>`;
      const n = small ? 2 : 3, R0 = small ? 15 : 31;
      for (let i = 0; i < n; i++) { const el = mk('ellipse', { cx, cy, rx: 1, ry: 1, fill: 'none', stroke: i % 2 ? '#ffffff' : wc, 'stroke-width': 2, opacity: 0 }, g); E.parts.push({ el, ring: 1, dl: i * .13, d: .85, R: R0 * (1 - i * .12) }); }
      const fl = mk('circle', { cx, cy, r: 1, fill: '#fff', opacity: .8 }, g); E.parts.push({ el: fl, flash: 1, d: .28 });
      const nd = small ? 4 : 12;
      for (let i = 0; i < nd; i++) { const an = (-168 + 156 * (i + Math.random() * .7) / nd) * Math.PI / 180, sp = (small ? 70 : 115) + Math.random() * (small ? 40 : 95), sz = (small ? .8 : 1) + Math.random() * (small ? .6 : 1.2);
        const el = mk('path', { d: 'M3.2 0C2.2-1.9-2.4-2.6-2.4 0S2.2 1.9 3.2 0Z', fill: `url(#${I}d)`, opacity: 0 }, g); E.parts.push({ el, drop: 1, x: cx, y: cy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, sz, dl: .03 + Math.random() * .08, d: .7 + Math.random() * .25 }); }
      if (!small) for (let i = 0; i < 9; i++) { const an = (-175 + 170 * Math.random()) * Math.PI / 180, sp = 80 + Math.random() * 70, el = mk('circle', { cx, cy, r: .6, fill: '#ffffff', opacity: 0 }, g); E.parts.push({ el, spray: 1, x: cx, y: cy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, r: .45 + Math.random() * .5, dl: .02, d: .45 + Math.random() * .2 }); }
      if (/\bfr-bds\b/.test(av.className) && !small) for (let i = 0; i < 4; i++) { const el = mk('circle', { cx, cy, r: 1, fill: 'rgba(233,253,255,.18)', stroke: '#e9fdff', 'stroke-width': .5, opacity: 0 }, g); E.parts.push({ el, bub: 1, x: cx + (Math.random() - .5) * 10, y: cy, r: .9 + Math.random() * 1.4, vy: -(18 + Math.random() * 16), ph: Math.random() * 6, dl: .1 + i * .08, d: .95 }); }
    } else {
      const d = mk('defs', {}, g); d.innerHTML = `<linearGradient id="${I}o" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${c1}"/><stop offset=".45" stop-color="${c2}" stop-opacity=".9"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></linearGradient>
        <linearGradient id="${I}c" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fffbe8"/><stop offset=".6" stop-color="${c1}" stop-opacity=".8"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></linearGradient>
        <radialGradient id="${I}e"><stop offset="0" stop-color="#fffbe8"/><stop offset=".45" stop-color="${c1}"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient>`;
      const ring = mk('circle', { cx, cy, r: 1, fill: 'none', stroke: c1, 'stroke-width': 1.5, opacity: 0 }, g); E.parts.push({ el: ring, ring: 1, circ: 1, dl: 0, d: .5, R: small ? 11 : 22 });
      const nt = small ? 3 : 9, TONG = 'M0 0C-.34-.16-.36-.58 0-1C.36-.58.34-.16 0 0Z';
      const gl = mk('ellipse', { cx, cy: cy + 1, rx: 1, ry: 1, fill: `url(#${I}e)`, opacity: 0 }, g); E.parts.push({ el: gl, glow: 1, d: .7, R: small ? 7 : 12 });
      for (let i = 0; i < nt; i++) { const u = (i - (nt - 1) / 2) / ((nt - 1) / 2 || 1), x = cx + u * (small ? 5 : 8) + (Math.random() - .5) * 2, h = ((small ? 12 : 22) + Math.random() * (small ? 5 : 12)) * (1 - Math.abs(u) * .45), w = h * (.42 + Math.random() * .12);
        const o = mk('path', { d: TONG, fill: `url(#${I}o)`, opacity: 0 }, g), c = mk('path', { d: TONG, fill: `url(#${I}c)`, opacity: 0 }, g);
        E.parts.push({ el: o, core: c, tong: 1, x, y: cy + 3 + Math.abs(u) * 2, h, w, ph: Math.random() * 6, lean: u * 24, dl: Math.abs(u) * .08 + Math.random() * .04, d: .55 + Math.random() * .3 }); }
      const ne = small ? 5 : 16;
      for (let i = 0; i < ne; i++) { const el = mk('circle', { cx, cy, r: 1, fill: `url(#${I}e)`, opacity: 0 }, g); E.parts.push({ el, emb: 1, x: cx + (Math.random() - .5) * 12, y: cy, vx: (Math.random() - .5) * 26, vy: -(30 + Math.random() * 55), r: .7 + Math.random() * 1, ph: Math.random() * 6, dl: Math.random() * .15, d: .7 + Math.random() * .45 }); }
    }
    FXL.add(E); if (!fxRaf) { fxLast = now(); fxRaf = requestAnimationFrame(fxTick); }
  }
  const eo = p => 1 - Math.pow(1 - p, 3);
  function fxTick(t) {
    if (Q.skip('fx', t)) { fxRaf = Q.raf(fxTick); return; }   // lite quality: ~30 fps
    fxRaf = 0; const dt = FZ.on ? 0 : Math.min(.05, Math.max(0, (t - fxLast) / 1000)); fxLast = t;
    FXL.forEach(E => {
      E.t += dt;
      if (E.t >= E.life || !E.s.isConnected) { E.g.remove(); if (--E.s.__n <= 0) E.s.remove(); FXL.delete(E); return; }
      E.parts.forEach(P => {
        const lt = E.t - (P.dl || 0), p = clamp(lt / P.d, 0, 1), el = P.el;
        if (lt < 0) return;
        if (P.ring) { const r = 1 + P.R * eo(p); if (P.circ) el.setAttribute('r', r.toFixed(2)); else { el.setAttribute('rx', r.toFixed(2)); el.setAttribute('ry', (r * .82).toFixed(2)); }
          el.setAttribute('stroke-width', (3 * (1 - p) + .3).toFixed(2)); el.setAttribute('opacity', (Math.pow(1 - p, 1.3) * .9).toFixed(3)); return; }
        if (P.glow) { const r = P.R * (.5 + .5 * eo(Math.min(1, p * 3))); el.setAttribute('rx', r.toFixed(2)); el.setAttribute('ry', (r * .6).toFixed(2)); el.setAttribute('opacity', ((1 - p) * .85).toFixed(3)); return; }
        if (P.flash) { el.setAttribute('r', (1 + 6 * eo(p)).toFixed(2)); el.setAttribute('opacity', ((1 - p) * .75).toFixed(3)); return; }
        if (P.drop) { P.vx *= 1 - dt * 2.8; P.vy = P.vy * (1 - dt * 2.8) + 230 * dt; P.x += P.vx * dt; P.y += P.vy * dt; const ang = Math.atan2(P.vy, P.vx) * 180 / Math.PI + 180, sk = 1 + Math.min(.4, Math.hypot(P.vx, P.vy) / 170);
          el.setAttribute('transform', `translate(${P.x.toFixed(2)} ${P.y.toFixed(2)}) rotate(${ang.toFixed(1)}) scale(${(P.sz * sk).toFixed(3)} ${P.sz.toFixed(3)})`); el.setAttribute('opacity', (p > .7 ? (1 - p) / .3 : 1).toFixed(3)); return; }
        if (P.spray) { P.vy += 170 * dt; P.x += P.vx * dt; P.y += P.vy * dt; el.setAttribute('cx', P.x.toFixed(2)); el.setAttribute('cy', P.y.toFixed(2)); el.setAttribute('r', P.r.toFixed(2)); el.setAttribute('opacity', ((1 - p) * .9).toFixed(3)); return; }
        if (P.bub) { P.y += P.vy * dt; const x = P.x + Math.sin(lt * 7 + P.ph) * 1.6; el.setAttribute('cx', x.toFixed(2)); el.setAttribute('cy', P.y.toFixed(2)); el.setAttribute('r', (P.r * (.6 + .4 * Math.min(1, p * 4))).toFixed(2)); el.setAttribute('opacity', (p > .75 ? (1 - p) / .25 : 1).toFixed(3)); return; }
        if (P.tong) { const k = Math.sin(Math.PI * Math.min(1, p * 1.1)), fl = 1 + .16 * Math.sin(lt * 34 + P.ph), h = P.h * Math.pow(Math.max(0, k), .6) * fl, w = P.w * (.6 + .4 * k), y = P.y - 12 * p, lean = P.lean * (1 - p * .5) + 7 * Math.sin(lt * 11 + P.ph);
          el.setAttribute('transform', `translate(${P.x.toFixed(2)} ${y.toFixed(2)}) rotate(${lean.toFixed(1)}) scale(${Math.max(.01, w).toFixed(2)} ${Math.max(.01, h).toFixed(2)})`); el.setAttribute('opacity', (p > .8 ? (1 - p) / .2 : 1).toFixed(3));
          P.core.setAttribute('transform', `translate(${P.x.toFixed(2)} ${y.toFixed(2)}) rotate(${lean.toFixed(1)}) scale(${Math.max(.01, w * .5).toFixed(2)} ${Math.max(.01, h * .55).toFixed(2)})`); P.core.setAttribute('opacity', (p > .7 ? (1 - p) / .3 : 1).toFixed(3)); return; }
        if (P.emb) { P.vy *= (1 - dt * .6); P.x += (P.vx + Math.sin(lt * 9 + P.ph) * 10) * dt; P.y += P.vy * dt; el.setAttribute('cx', P.x.toFixed(2)); el.setAttribute('cy', P.y.toFixed(2));
          el.setAttribute('r', (P.r * (1 + .3 * Math.sin(lt * 25 + P.ph))).toFixed(2)); el.setAttribute('opacity', (1 - p).toFixed(3)); }
      });
    });
    if (FXL.size) fxRaf = Q.raf(fxTick);
  }
  const avPt = (av, x, y) => { const r = av.getBoundingClientRect(); return { x: (x - r.left) / r.width * 100, y: (y - r.top) / r.height * 100 }; };

  /* ======================= shared pointer handling (passive, document level, cheap) ======================= */
  const DR = { av: null, x: 0, y: 0 };
  function onDown(e) {
    PTR.x = e.clientX; PTR.y = e.clientY; PTR.t = now(); if (EY.size) eyWake();
    if (calm()) return;
    const t = e.target;
    const av = t && t.closest && t.closest('.eco-av');
    if (av && touchKind(av) && av.getBoundingClientRect().width >= 40) { const p = avPt(av, e.clientX, e.clientY); splash(av, p.x, p.y, false); DR.av = av; DR.x = e.clientX; DR.y = e.clientY; }
    if (e.button > 0) return;
    xrEnd(); const h = xrHost(t); if (!h) return;
    XR.av = h.av; XR.pic = h.pic; XR.x = e.clientX; XR.y = e.clientY; XR.t = setTimeout(xrStart, HOLD);
  }
  function onMove(e) {
    PTR.x = e.clientX; PTR.y = e.clientY; PTR.t = now(); if (EY.size) eyWake();
    if (XR.t && !XR.on && Math.hypot(e.clientX - XR.x, e.clientY - XR.y) > 9) xrEnd();
    if (DR.av && e.buttons !== 0 && Math.hypot(e.clientX - DR.x, e.clientY - DR.y) > 18) { const r = DR.av.getBoundingClientRect(); if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { const p = avPt(DR.av, e.clientX, e.clientY); splash(DR.av, p.x, p.y, true); } DR.x = e.clientX; DR.y = e.clientY; }
  }
  function onUp() { DR.av = null; xrEnd(); }
  let wired = false;
  function wire() {
    if (wired) return; wired = true; const o = { passive: true, capture: true };
    document.addEventListener('pointerdown', onDown, o); document.addEventListener('pointermove', onMove, o);
    document.addEventListener('pointerup', onUp, o); document.addEventListener('pointercancel', onUp, o);
    /* after an X-ray hold, the release must not count as a tap (no profile / customize opening) */
    document.addEventListener('click', e => { if (now() < XR.sup) { XR.sup = 0; e.stopPropagation(); e.preventDefault(); } }, true);
    document.addEventListener('contextmenu', e => { if (XR.on || XR.t) e.preventDefault(); }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) xrEnd(); });
  }

  /* ======================= 2. companions: new kinds, moods, collecting ======================= */
  /* Evidence bot (orbit): a round hover-bot with a suction nozzle and an evidence bag. Manta scout (banner): a ray gliding with slow wing beats. */
  Object.assign(COMP, {
    bot: (c, I) => `<defs><radialGradient id="${I}bt" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".55" stop-color="#a7b0bc"/><stop offset="1" stop-color="#3a424d"/></radialGradient></defs>
      <ellipse cx="24" cy="45" rx="9" ry="1.8" fill="#000" opacity=".3"/>
      <g${st('--r1:-6deg;--r2:6deg;transform-origin:0% 0%', a('xa-sway', 1.6, 0, 'ease-in-out', 'alternate'))}><path d="M30 29l5 4" stroke="#5d6672" stroke-width="1.6" stroke-linecap="round"/><rect x="31" y="31" width="10" height="11" rx="1.8" fill="#e9dfc4" stroke="#8a7a52" stroke-width=".7"/><path d="M31 34.2h10" stroke="#c0392b" stroke-width="1.3"/><path d="M33.6 38h5" stroke="#8a7a52" stroke-width=".6"/></g>
      <circle cx="22" cy="22" r="13" fill="url(#${I}bt)" stroke="#2b323b" stroke-width=".7"/><path d="M13 16q9-7 18 0" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/>
      <rect x="14" y="18" width="16" height="8" rx="4" fill="#0b0f14"/><g${st('--x1:-3px;--x2:3px', a('xa-drift', 2.2, 0, 'ease-in-out', 'alternate'))}><g${st('--s1:1;--s2:.1', a('xa-blinkeye', 3.8, 0))}><circle cx="19.4" cy="22" r="1.7" fill="${c}"/><circle cx="24.6" cy="22" r="1.7" fill="${c}"/></g></g>
      <path d="M11 27q-6 3-7 9" fill="none" stroke="#5d6672" stroke-width="2.2" stroke-linecap="round"/><path d="M1.8 35.6l4-2 1.4 4z" fill="#3a424d"/><circle cx="4.4" cy="37.4" r="1.3" fill="${c}"${st('--o:.2', a('xa-blink', 1.1, 0, 'steps(1)'))}/>
      <path d="M22 9V5" stroke="#5d6672" stroke-width="1.1"/><circle cx="22" cy="4.4" r="1.4" fill="${c}"${st('--o:.15', a('xa-blink', .9, 0, 'steps(1)'))}/>`,
    manta: (c, I) => `<defs><linearGradient id="${I}mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34496a"/><stop offset="1" stop-color="#0d1624"/></linearGradient></defs>
      <path d="M24 31Q25 38 32 44" fill="none" stroke="#34496a" stroke-width="1.3" stroke-linecap="round"/>
      <g${st('--s1:1;--s2:.5;transform-origin:50% 60%', a('xa-sy2', 1.3, 0, 'ease-in-out', 'alternate'))}><path d="M24 14C17 14 9 18 1 27C8.6 26 15 28 19 31H29C33 28 39.4 26 47 27C39 18 31 14 24 14Z" fill="url(#${I}mt)" stroke="${c}" stroke-width=".8" stroke-opacity=".85"/>
      <path d="M7 25C12.6 21.6 18 20.6 24 20.6S35.4 21.6 41 25" fill="none" stroke="${c}" stroke-opacity=".45" stroke-width=".7"/></g>
      <path d="M19.6 30Q24 34.4 28.4 30" fill="#16243a"/><path d="M18.4 15.6l-1.4-3.4M29.6 15.6l1.4-3.4" stroke="#34496a" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="20.6" cy="19" r="1.15" fill="#e9fdff"/><circle cx="27.4" cy="19" r="1.15" fill="#e9fdff"/>`
  });
  ['bot', 'manta'].forEach(k => { if (!COMP_K.includes(k)) COMP_K.push(k); });
  MOVE.bot = 'orbit'; MOVE.manta = 'banner';

  const MOODS = {
    record: { ic: 'trophy', t: ['New record!', 'Nouveau record !'] },
    excited: { ic: 'star', t: ['Nice score!', 'Joli score !'] },
    sleepy: { ic: 'zz', t: ['Zzz…', 'Zzz…'] },
    happy: { ic: 'heart', t: ['On a roll!', 'En forme !'] },
    hungry: { ic: 'think', t: ['A mission?', 'Une mission ?'] },
    coffee: { ic: 'cup', t: ['Coffee?', 'Un café ?'] },
    content: { ic: 'note', t: ['La la la', 'La la la'] }
  };
  const EMO_IC = {
    trophy: '<path d="M5 2h8v4a4 4 0 0 1-8 0zM5 3H2.4a2.6 2.6 0 0 0 2.8 3.4M13 3h2.6a2.6 2.6 0 0 1-2.8 3.4M9 10v3M6 15.4h6M7 13h4v2.4H7z" fill="none" stroke="#ffd36b" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>',
    star: '<path d="M9 1.6l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5L1.8 6.8l5-.6z" fill="#ffd36b"/>',
    zz: '<path d="M2 7h5l-5 6h5M9 2h6l-6 7h6" fill="none" stroke="#9fc8ff" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>',
    heart: '<path d="M9 15.4S2 11 2 6.4A3.6 3.6 0 0 1 9 4.6 3.6 3.6 0 0 1 16 6.4C16 11 9 15.4 9 15.4z" fill="#ff6b8a"/>',
    think: '<circle cx="9.5" cy="7" r="5.6" fill="none" stroke="#e8eef5" stroke-width="1.4"/><circle cx="3.6" cy="14.4" r="1.4" fill="#e8eef5"/><path d="M9.5 3.4l1 2.2 2.4.3-1.8 1.6.5 2.4-2.1-1.2-2.1 1.2.5-2.4L6.1 5.9l2.4-.3z" fill="#ffd36b"/>',
    cup: '<path d="M3 7h9v4.5A3.5 3.5 0 0 1 8.5 15h-2A3.5 3.5 0 0 1 3 11.5zM12 8.4h1.4a2 2 0 0 1 0 4H12M6 2.4q-1 1.6 0 3M9 2.4q-1 1.6 0 3" fill="none" stroke="#e0b07a" stroke-width="1.4" stroke-linecap="round"/>',
    note: '<path d="M7 13.4V3.4l8-1.6v10" fill="none" stroke="#7fe3c2" stroke-width="1.5"/><ellipse cx="5.2" cy="13.4" rx="2.2" ry="1.7" fill="#7fe3c2"/><ellipse cx="13.2" cy="11.8" rx="2.2" ry="1.7" fill="#7fe3c2"/>'
  };
  /* mood = real data only (record dates of the owner's scores, daily streak) + the Paris clock. Purely cosmetic, never a penalty. */
  function moodOf(uid) {
    const u = userOf(uid); let rec = null;
    try { if (u && typeof GAMES === 'function' && typeof bestAt === 'function') GAMES().forEach(g => { if (g.soon) return; const at = Date.parse(bestAt(u, g.id) || ''); if (isFinite(at) && (!rec || at > rec.at)) rec = { at, g: g.id }; }); } catch (e) {}
    let w = null; try { w = uid === Eco.uid() ? Eco.wallet() : ((Eco._s.wallets || {})[uid] || null); } catch (e) {}
    const age = rec ? Date.now() - rec.at : 1e13, h = parisHour(), td = day(), yd = day(Date.now() - 864e5);
    const streak = !!(w && (w.lastDaily === td || w.lastDaily === yd) && (+w.streak || 0) > 0);
    if (rec && age >= 0 && age < 864e5) return { m: 'record', rec };
    if (h >= 23 || h < 6) return { m: 'sleepy' };
    if (rec && age < 3 * 864e5) return { m: 'excited', rec };
    if (streak) return { m: 'happy' };
    if (h >= 6 && h < 10) return { m: 'coffee' };
    if (!rec || age > 14 * 864e5) return { m: 'hungry' };
    return { m: 'content' };
  }
  const COLL = { ufo: 'coin', k9: 'bone', jelly: 'bubble', manta: 'bubble', bot: 'evidence', pen: 'spark', orb: 'spark' };
  const COLL_ART = {
    coin: '<svg viewBox="-8 -8 16 16"><circle r="6" fill="#ffcf4a" stroke="#8a5a10" stroke-width="1.2"/><circle r="3.4" fill="none" stroke="#fff2b0" stroke-width=".9"/><path d="M-1.6-3.4l3 1.2" stroke="#fff" stroke-width="1" opacity=".8"/></svg>',
    bone: '<svg viewBox="-10 -6 20 12"><path d="M-5-1.6h10a2.4 2.4 0 1 1 1.6 3.2 2.4 2.4 0 1 1-1.6 3.2H-5a2.4 2.4 0 1 1-1.6-3.2A2.4 2.4 0 1 1-5-1.6z" transform="translate(0 -1.6)" fill="#f1ecdc" stroke="#9a8f74" stroke-width=".8"/></svg>',
    bubble: '<svg viewBox="-7 -7 14 14"><circle r="5.4" fill="rgba(191,239,255,.2)" stroke="#e9fdff" stroke-width="1"/><circle cx="-1.9" cy="-2" r="1.4" fill="#fff"/></svg>',
    evidence: '<svg viewBox="-8 -8 16 16"><rect x="-6" y="-5" width="12" height="10" rx="1.4" fill="#e9dfc4" stroke="#8a7a52" stroke-width=".8"/><path d="M-3.4-2.2c1.6-1.4 5.2-1.4 6.8 0M-2.4 0c1.2-1 3.6-1 4.8 0M-1.4 2.2c.8-.6 2-.6 2.8 0" fill="none" stroke="#5a4a2a" stroke-width=".8"/></svg>',
    spark: '<svg viewBox="-8 -8 16 16"><path d="M0-7Q.9-.9 7 0Q.9.9 0 7Q-.9.9-7 0Q-.9-.9 0-7Z" fill="#fff4c9"/><circle r="2" fill="#fff"/></svg>'
  };
  const MH = new Set(); let ovRaf = 0, ovLast = 0, ovNap = 0;
  function moodHost(hero) {
    hero.dataset.pch = '1';
    if (!hero.dataset.uid) return;
    MH.add({ hero, uid: hero.dataset.uid, next: now() + 1600 + Math.random() * 900, cnext: now() + 7000 + Math.random() * 6000, emo: null, col: null }); ovKick();
  }
  const compOf = H => { const h = H.hero; let host = h.querySelector('.eco-comp'); if (!host) { const root = h.closest('.ag-page, .page.me'); host = root && [...root.querySelectorAll('.eco-comp.mv-page')].find(x => !x.closest('.eco-hero')); } return host || null; };
  const bodyOf = host => host && (host.querySelector('svg[data-on] .fb') || host.querySelector('.eco-csv'));
  const boxOf = (H, host) => (host.classList.contains('mv-page') ? host.parentElement : H.hero);
  function ovLayer(H, host) {
    const par = boxOf(H, host);
    let ov = par.querySelector(':scope > .pc-ov'); if (!ov) { ov = document.createElement('span'); ov.className = 'pc-ov'; ov.setAttribute('aria-hidden', 'true'); par.appendChild(ov); }
    return ov;
  }
  /* position of the companion's body inside the overlay layer (px) */
  function bodyPt(ov, host) { const b = bodyOf(host); if (!b) return null; const r = b.getBoundingClientRect(), o = ov.getBoundingClientRect(); if (r.width < 1) return null; return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, w: r.width, h: r.height }; }
  function showEmote(H, host) {
    const md = moodOf(H.uid);
    if (md.m === 'record') { const k = `pc-rec-${H.uid}-${md.rec.g}-${md.rec.at}`; let seen = false; try { seen = !!sessionStorage.getItem(k); sessionStorage.setItem(k, '1'); } catch (e) {} if (seen) md.m = 'excited'; }
    const M = MOODS[md.m], ov = ovLayer(H, host), live = !calm();
    const el = document.createElement('span'); el.className = `pc-emo m-${md.m}${live ? '' : ' still'}`;
    el.innerHTML = `<svg viewBox="0 0 18 18" aria-hidden="true">${EMO_IC[M.ic]}</svg><b>${esc(TT(...M.t))}</b>`;
    ov.appendChild(el); H.emo = { el, ov, host, t0: now(), dur: live ? 3800 : 6000 };
    if (md.m === 'record' && live) { const p = bodyPt(ov, host); if (p) { let s = ''; const C = ['#ff4d6d', '#ffd36b', '#7fe3c2', '#4dd0ff', '#b48cff'];
      for (let i = 0; i < 18; i++) { const an = i / 18 * 6.283 + Math.random() * .3, d = 26 + Math.random() * 30; s += `<i style="--dx:${Math.round(Math.cos(an) * d)}px;--dy:${Math.round(Math.sin(an) * d - 14)}px;--r:${Math.round(Math.random() * 540 - 270)}deg;--c:${C[i % 5]};animation-delay:${(Math.random() * .12).toFixed(2)}s"></i>`; }
      const cf = document.createElement('span'); cf.className = 'pc-cf'; cf.style.left = p.x + 'px'; cf.style.top = p.y + 'px'; cf.innerHTML = s; ov.appendChild(cf); setTimeout(() => cf.remove(), 1600); vib([8, 40, 8]); } }
    placeEmote(H);
  }
  function placeEmote(H) {
    const E = H.emo; if (!E) return; const p = bodyPt(E.ov, E.host); if (!p) return;
    const w = E.el.offsetWidth || 70, hh = E.el.offsetHeight || 22, box = boxOf(H, E.host).getBoundingClientRect(), o = E.ov.getBoundingClientRect();
    let x = p.x + p.w * .2, y = p.y - p.h * .5 - hh - 2;
    const minY = box.top - o.top + 3; if (y < minY) { y = Math.max(minY, p.y - hh / 2); x = p.x + p.w * .5 + 4; if (x + w > box.right - o.left - 3) x = p.x - p.w * .5 - w - 4; }
    x = clamp(x, box.left - o.left + 3, box.right - o.left - w - 3);
    E.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  function startCollect(H, host) {
    const fly = host.querySelector('svg[data-fly][data-on]'); if (!fly || host.classList.contains('eco-off') || host.closest('.eco-off') || !fly.__fl) return false;
    const ov = ovLayer(H, host), p = bodyPt(ov, host); if (!p) return false;
    const k = fly.dataset.fly, what = COLL[k] || 'spark', beam = k === 'ufo';
    const el = document.createElement('span'); el.className = 'pc-col c-' + what; el.innerHTML = COLL_ART[what]; ov.appendChild(el);
    const box = boxOf(H, host).getBoundingClientRect(), o = ov.getBoundingClientRect(), side = Math.random() < .5 ? -1 : 1;
    let x = beam ? p.x : p.x + side * (30 + Math.random() * 30), y = beam ? p.y + 40 + Math.random() * 10 : p.y + (Math.random() - .3) * 36;
    x = clamp(x, box.left - o.left + 12, box.right - o.left - 12); y = clamp(y, box.top - o.top + 12, box.bottom - o.top - 12);
    let bm = null; if (beam) { bm = document.createElement('span'); bm.className = 'pc-beam'; ov.insertBefore(bm, el); }
    H.col = { el, bm, ov, host, x, y, t0: now(), vx: 0, vy: 0, beam, done: 0 };
    return true;
  }
  function ovKick() { if (!ovRaf) { ovLast = now(); ovRaf = requestAnimationFrame(ovTick); } }
  function ovTick() {
    if (Q.skip('ov', now())) { ovRaf = Q.raf(ovTick); return; }   // lite quality: ~30 fps
    ovRaf = 0; const t = now(), dt = Math.min(.05, Math.max(0, (t - ovLast) / 1000)); ovLast = t; let busy = false, any = false;
    MH.forEach(H => {
      if (!H.hero.isConnected) { if (H.emo) H.emo.el.remove(); if (H.col) { H.col.el.remove(); if (H.col.bm) H.col.bm.remove(); } MH.delete(H); return; }
      any = true; const host = compOf(H); if (!host) return;
      const vis = (() => { if (document.hidden) return false; const r = (bodyOf(host) || host).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; })();
      if (H.emo) { const E = H.emo, fz = Q.lite() && host.closest('.eco-off'); if (!fz) busy = true;   // lite + companion paused: the pill is placed once, checked by the 0.7 s nap
        if (t - E.t0 >= E.dur || !E.el.isConnected) { E.el.remove(); H.emo = null; H.next = t + 13000 + Math.random() * 9000; } else if (!fz || !E.pl) { placeEmote(H); E.pl = 1; } }
      else if (vis && t > H.next) { showEmote(H, host); busy = true; }
      if (H.col) { busy = true; const C = H.col, p = bodyPt(C.ov, C.host), el = C.el, age = (t - C.t0) / 1000;
        if (!p || !el.isConnected || age > 4.5) { el.remove(); if (C.bm) C.bm.remove(); H.col = null; H.cnext = t + 12000; }
        else if (C.done) { const q = Math.min(1, (t - C.done) / 380); el.style.opacity = String(1 - q); el.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y + (C.beam ? 6 : 0)).toFixed(1)}px) scale(${(1 - q * .7).toFixed(2)})`;
          if (C.bm) C.bm.style.opacity = String(Math.max(0, 1 - q * 1.5)); if (q >= 1) { el.remove(); if (C.bm) C.bm.remove(); H.col = null; H.cnext = t + 16000 + Math.random() * 12000; } }
        else {
          if (age > (C.beam ? .55 : .35)) { const tx = p.x, ty = p.y + (C.beam ? 6 : 0), dx = tx - C.x, dy = ty - C.y, d = Math.hypot(dx, dy) || 1;
            if (C.beam) { C.x += dx * Math.min(1, dt * 6); C.y += Math.sign(dy) * Math.min(Math.abs(dy), 46 * dt); }
            else { const sp = 70 + age * 180; C.vx += (dx / d * sp - C.vx) * Math.min(1, dt * 10); C.vy += (dy / d * sp - C.vy) * Math.min(1, dt * 10); C.x += C.vx * dt; C.y += C.vy * dt; }
            if (Math.hypot(tx - C.x, ty - C.y) < 6) { C.done = t; el.classList.add('got'); } }
          const sc = Math.min(1, age * 4), wob = C.beam ? Math.sin(age * 9) * 1.2 : 0;
          el.style.transform = `translate(${(C.x + wob).toFixed(1)}px,${C.y.toFixed(1)}px) scale(${sc.toFixed(2)}) rotate(${C.beam ? (age * 200 % 360).toFixed(0) : 0}deg)`;
          if (C.bm) { const top = p.y + 3, h = Math.max(4, C.y - top + 10); C.bm.style.transform = `translate(${(p.x - 15).toFixed(1)}px,${top.toFixed(1)}px)`; C.bm.style.height = h.toFixed(1) + 'px'; C.bm.style.opacity = String(Math.min(1, age * 4)); }
        } }
      else if (vis && t > H.cnext && !calm()) { if (startCollect(H, host)) busy = true; else H.cnext = t + 2500; }
    });
    if (busy) ovRaf = Q.raf(ovTick);
    else if (any && !ovNap) ovNap = setTimeout(() => { ovNap = 0; ovKick(); }, 700);   // idle: one cheap check per 0.7 s, nothing drawn
  }

  /* ======================= 3. touch trail (family 'trail') ======================= */
  const TRK = ['bubbles', 'stardust', 'ink', 'sparks', 'lightning', 'seahorse'];
  const TDEF = { bubbles: ['#9fe7ff', '#ffffff'], stardust: ['#ffd36b', '#fff4c9'], ink: ['#b48cff', '#5ef2ff'], sparks: ['#7fdcff', '#ffffff'], lightning: ['#8fd3ff', '#ffffff'], seahorse: ['#ffb347', '#9fe7ff'] };
  /* seahorse silhouette, facing right, in a 40×64 box (head at the top, curled tail at the bottom) */
  const SEAH = 'M16 3C21 1.5 26 4 27 8.5L36.5 10C39 10.4 39 14 36.5 14.4L27.5 15.6C27 18 25.5 20 24.5 21.5C31 24 33.5 31 32.5 37.5C31.5 44 27 48 22 50C18 51 15.5 48 15.5 44.5C15.5 40 18.5 37 18 32C17.6 28 14.5 25 14.5 20.5C14.5 17.5 15.5 15.5 15 13.5C13 11.5 12.5 8.5 13 6.5C13.5 4.5 14.5 3.5 16 3Z';
  const SEAT = 'M19.5 48.5C17 53 17.5 58 21.5 59.5C25 60.8 27.5 57.5 25.8 55.3C24.6 53.8 22.4 54.6 22.8 56.4';   // the curled tail (a thick stroke)
  const GLOW = {};
  function glowSprite(c) { if (GLOW[c]) return GLOW[c]; const s = document.createElement('canvas'); s.width = s.height = 64; const x = s.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, rgba(c, .9)); g.addColorStop(.35, rgba(c, .35)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (GLOW[c] = s); }
  const TR = new Set();
  const tKind = k => TRK.includes(k) || EXT.trail[k] ? k : 'stardust', tDef = k => TDEF[k] || (EXT.trail[k] && EXT.trail[k].def) || TDEF.stardust;   // EXT.trail: kinds from 11-season
  function Trail(root, r, box) {
    r = r || {}; const k = tKind(r.kind), c1 = col(r.c1, tDef(k)[0]), c2 = col(r.c2, tDef(k)[1]), XT = EXT.trail[k], bc = k === 'seahorse' ? c2 : c1, bc2 = k === 'seahorse' ? '#ffffff' : c2;
    const T = { root, box, k, cv: null, cx: null, W: 0, H: 0, dpr: 1, P: [], rib: [], last: null, raf: 0, lt: 0, sh: null, seaP: null, dead: false, path: null };
    const MAXP = 110;
    function ensure() { if (T.cv) return true; if (!root.isConnected) return false;
      T.cv = document.createElement('canvas'); T.cv.className = 'pc-tcv' + (box ? ' in' : ''); T.cv.setAttribute('aria-hidden', 'true'); (box ? root : document.body).appendChild(T.cv); size(); return true; }
    /* full-screen canvas: DPR ≤ 1.5 (soft glows do not need more), and 1 if the phone cannot keep up (see tick); lite quality: 0.6 */
    function size() { T.dpr = Q.lite() && !box ? .6 : T.lo ? 1 : Math.min(box ? 2 : 1.5, devicePixelRatio || 1); const q = box ? root.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
      T.W = Math.round(q.width); T.H = Math.round(q.height); T.cv.width = Math.round(T.W * T.dpr); T.cv.height = Math.round(T.H * T.dpr); T.cv.style.width = T.W + 'px'; T.cv.style.height = T.H + 'px'; T.cx = T.cv.getContext('2d'); }
    const pos = (x, y) => { if (box) { const q = root.getBoundingClientRect(); return { x: x - q.left, y: y - q.top }; } return { x, y }; };
    const add = p => { const mx = Q.lite() ? MAXP >> 1 : MAXP; T.P.push(p); if (T.P.length > mx) T.P.splice(0, T.P.length - mx); };   // lite: half the particles
    function bolt(a0, b, depth) { let pts = [a0, b]; for (let i = 0; i < depth; i++) { const n = [pts[0]]; for (let j = 1; j < pts.length; j++) { const p = pts[j - 1], q = pts[j], L = Math.hypot(q.x - p.x, q.y - p.y) || 1, o = (Math.random() - .5) * L * .45; n.push({ x: (p.x + q.x) / 2 - (q.y - p.y) / L * o, y: (p.y + q.y) / 2 + (q.x - p.x) / L * o }, q); } pts = n; } return pts; }
    /* returns false when nothing was emitted (the distance keeps adding up) */
    function emit(p, prev) {
      const first = !prev, dx = prev ? p.x - prev.x : 0, dy = prev ? p.y - prev.y : 0, d = Math.hypot(dx, dy), R = Math.random;
      if (k === 'bubbles') { const n = first ? 5 : Math.min(4, Math.floor(d / 14) + (R() < .4 ? 1 : 0)); for (let i = 0; i < n; i++) add({ t: 'b', x: p.x + (R() - .5) * 10, y: p.y + (R() - .5) * 10, vx: (R() - .5) * 20 - dx * .6, vy: -30 - R() * 50, s: 2.5 + R() * 6, a: 0, life: 1.1 + R() * .8, ph: R() * 6 }); }
      else if (k === 'stardust') { const n = first ? 7 : Math.min(5, Math.floor(d / 10) + 1); for (let i = 0; i < n; i++) add({ t: R() < .45 ? 'd' : 's', x: p.x + (R() - .5) * 12, y: p.y + (R() - .5) * 12, vx: (R() - .5) * 24, vy: 10 + R() * 30, s: 2.5 + R() * 4.5, a: 0, life: .8 + R() * .7, rot: R() * 6, vr: (R() - .5) * 5, ph: R() * 6 }); }
      else if (k === 'sparks') { const n = first ? 18 : Math.min(7, Math.floor(d / 7) + 1); for (let i = 0; i < n; i++) { const an = R() * 6.283, sp = 80 + R() * (first ? 260 : 170); add({ t: 'k', x: p.x, y: p.y, vx: Math.cos(an) * sp + dx * 2, vy: Math.sin(an) * sp + dy * 2, a: 0, life: .4 + R() * .4 }); }
        if (first || R() < .3) add({ t: 'f', x: p.x, y: p.y, s: first ? 34 : 16, a: 0, life: first ? .3 : .16 }); }
      else if (k === 'ink') { T.rib.push({ x: p.x, y: p.y, a: 0, br: first }); if (T.rib.length > 46) T.rib.shift(); if (R() < (first ? 1 : .12)) add({ t: 'i', x: p.x + (R() - .5) * 6, y: p.y, vy: 8 + R() * 20, s: 1.2 + R() * 2.2, a: 0, life: .9 + R() * .5 }); }
      else if (k === 'lightning') { if (!first && d <= 14) return false; add({ t: 'f', x: p.x, y: p.y, s: first ? 30 : 14, a: 0, life: .22 }); const a0 = first ? { x: p.x + (R() - .5) * 60, y: p.y - 40 - R() * 30 } : prev; add({ t: 'l', pts: bolt(a0, p, 4), br: R() < .5 ? bolt(p, { x: p.x + (R() - .5) * 50, y: p.y + (R() - .5) * 50 }, 2) : null, a: 0, life: first ? .45 : .38 }); }
      else if (XT) { if (XT.emit(p, prev, { first, dx, dy, d, add, R, lite: Q.lite() }) === false) return false; }
      else if (k === 'seahorse') { T.seaP = { x: p.x, y: p.y, t: now() }; if (!T.sh) T.sh = { x: p.x - 46, y: p.y + 14, vx: 0, vy: 0, f: 1, al: 0, ph: 0 }; }
      return true;
    }
    function feed(x, y, first) {
      if (T.dead) return; if (!root.isConnected) { kill(); return; } if (calm() || document.hidden) return; if (!ensure()) return;
      if (!box && (innerWidth !== T.W || innerHeight !== T.H)) size();
      const p = pos(x, y); if (first || !T.last) { emit(p, null); T.last = p; } else if (emit(p, T.last) !== false) T.last = p;
      wake();
    }
    const onPM = e => { if (e.pointerType !== 'touch') feed(e.clientX, e.clientY, false); };
    const onPD = e => { if (e.pointerType !== 'touch') feed(e.clientX, e.clientY, true); };
    const onTS = e => { const t = e.touches[0]; if (t) feed(t.clientX, t.clientY, true); };
    const onTM = e => { const t = e.touches[0]; if (t) feed(t.clientX, t.clientY, false); };
    const onLv = () => { T.last = null; };
    const o = { passive: true };
    root.addEventListener('pointermove', onPM, o); root.addEventListener('pointerdown', onPD, o); root.addEventListener('pointerleave', onLv, o);
    root.addEventListener('touchstart', onTS, o); root.addEventListener('touchmove', onTM, o); root.addEventListener('touchend', onLv, o);
    function kill() { T.dead = true; cancelAnimationFrame(T.raf); T.raf = 0; if (T.cv) T.cv.remove(); T.cv = null; TR.delete(T);
      root.removeEventListener('pointermove', onPM, o); root.removeEventListener('pointerdown', onPD, o); root.removeEventListener('pointerleave', onLv, o);
      root.removeEventListener('touchstart', onTS, o); root.removeEventListener('touchmove', onTM, o); root.removeEventListener('touchend', onLv, o); }
    function wake() { if (!T.raf) { T.lt = now(); T.raf = requestAnimationFrame(tick); } }
    function tick(tm) {
      if (Q.skip(T.qk || (T.qk = 'tr' + Math.random()), tm)) { T.raf = Q.raf(tick); return; }   // lite quality: ~30 fps, half the particles, DPR 1
      T.raf = 0; if (T.dead || !T.cv) return; if (!root.isConnected) { kill(); return; }
      if (!box && T.ql !== Q.lite()) { T.ql = Q.lite(); size(); }   // the quality tier changed while the canvas was up
      const gap = tm - T.lt, dt = FZ.on ? 0 : Math.min(.05, Math.max(0, gap / 1000)); T.lt = tm;
      if (gap > 0 && gap < 200) { T.ema = T.ema ? T.ema * .9 + gap * .1 : gap; if (!T.lo && !box && T.ema > 26 && T.dpr > 1) { T.lo = true; size(); } } const x = T.cx; x.setTransform(T.dpr, 0, 0, T.dpr, 0, 0); x.clearRect(0, 0, T.W, T.H);
      if (draw(x, dt)) T.raf = Q.raf(tick); else { x.clearRect(0, 0, T.W, T.H); if (!box) { T.cv.remove(); T.cv = null; } }
    }
    function draw(x, dt) {
      const P = T.P; let live = 0;
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.a += dt; if (p.a >= p.life) { P.splice(i, 1); if (p.t === 'b' && p.s > 3.5) P.push({ t: 'o', x: p.x, y: p.y, s: p.s, a: 0, life: .22 }); } }
      x.save(); x.lineCap = 'round'; x.lineJoin = 'round';
      for (const p of P) { const q = p.a / p.life, al = 1 - q; live++;
        if (p.t === 'b') { p.vy -= 10 * dt; p.x += (p.vx + Math.sin(p.a * 5 + p.ph) * 14) * dt; p.y += p.vy * dt; p.vx *= (1 - dt * 2); const s = p.s * Math.min(1, p.a * 8);
          x.globalAlpha = Math.min(1, al * 1.4); x.beginPath(); x.arc(p.x, p.y, s, 0, 6.283); x.fillStyle = rgba(bc, .14); x.fill(); x.lineWidth = 1.1; x.strokeStyle = rgba(bc, .9); x.stroke();
          x.beginPath(); x.arc(p.x, p.y, s * .62, 3.5, 4.7); x.lineWidth = Math.max(.8, s * .22); x.strokeStyle = rgba(bc2, .85); x.stroke(); }
        else if (p.t === 'o') { x.globalAlpha = al; x.beginPath(); x.arc(p.x, p.y, p.s * (1 + q * .9), 0, 6.283); x.lineWidth = .9; x.strokeStyle = rgba(bc, .8); x.stroke(); }
        else if (p.t === 's' || p.t === 'd') { p.vy += 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; const tw = .55 + .45 * Math.sin(p.a * 14 + p.ph), s = p.s * (q < .15 ? q / .15 : 1);
          x.globalCompositeOperation = 'lighter'; x.globalAlpha = al * tw; const g = glowSprite(c1);
          if (p.t === 'd') x.drawImage(g, p.x - s * 1.4, p.y - s * 1.4, s * 2.8, s * 2.8);
          else { x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.beginPath(); x.moveTo(s, 0); for (let j = 1; j <= 4; j++) { const a1 = j * Math.PI / 2, am = a1 - Math.PI / 4; x.quadraticCurveTo(Math.cos(am) * s * .16, Math.sin(am) * s * .16, Math.cos(a1) * s, Math.sin(a1) * s); }
            x.fillStyle = c2; x.fill(); x.restore(); x.drawImage(g, p.x - s * 1.6, p.y - s * 1.6, s * 3.2, s * 3.2); }
          x.globalCompositeOperation = 'source-over'; }
        else if (p.t === 'k') { p.vy += 260 * dt; p.vx *= (1 - dt * 2.4); p.vy *= (1 - dt * 1.2); p.x += p.vx * dt; p.y += p.vy * dt;
          x.globalCompositeOperation = 'lighter'; x.globalAlpha = al; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * .05, p.y - p.vy * .05); x.lineWidth = 4.2; x.strokeStyle = rgba(c1, .4); x.stroke(); x.lineWidth = 1.6; x.strokeStyle = rgba(c2, 1); x.stroke(); if (p.a < .12) { const g = glowSprite(c1); x.drawImage(g, p.x - 6, p.y - 6, 12, 12); } x.globalCompositeOperation = 'source-over'; }
        else if (p.t === 'f') { x.globalCompositeOperation = 'lighter'; x.globalAlpha = al; const g = glowSprite(c1), s = p.s * (1 + q * .6); x.drawImage(g, p.x - s, p.y - s, s * 2, s * 2); x.globalCompositeOperation = 'source-over'; }
        else if (p.t === 'i') { p.y += p.vy * dt; x.globalCompositeOperation = 'lighter'; x.globalAlpha = al * .9; x.beginPath(); x.ellipse(p.x, p.y, p.s * .8, p.s * (1 + q * .6), 0, 0, 6.283); x.fillStyle = rgba(c1, .85); x.fill(); x.globalCompositeOperation = 'source-over'; }
        else if (p.t === 'x' && XT) { XT.draw(x, p, q, al, dt, { c1, c2, rgba, glow: glowSprite }); x.globalCompositeOperation = 'source-over'; }
        else if (p.t === 'l') { const fl = .55 + .45 * Math.random(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = al * fl;
          [p.pts, p.br].forEach((pts, bi) => { if (!pts) return; x.beginPath(); pts.forEach((v, j) => j ? x.lineTo(v.x, v.y) : x.moveTo(v.x, v.y)); x.lineWidth = bi ? 4 : 7; x.strokeStyle = rgba(c1, .22); x.stroke(); x.lineWidth = bi ? 1.4 : 2.4; x.strokeStyle = rgba(c1, .85); x.stroke(); x.lineWidth = bi ? .6 : 1; x.strokeStyle = c2; x.stroke(); });
          x.globalCompositeOperation = 'source-over'; }
      }
      x.restore();
      /* ink ribbon: tapered, glowing (UV look) */
      if (k === 'ink' && T.rib.length) { const Lr = T.rib; Lr.forEach(v => { v.a += dt; }); while (Lr.length && Lr[0].a > .9) Lr.shift();
        if (Lr.length > 1) { live++; x.save(); x.lineCap = 'round'; x.lineJoin = 'round';
          for (let pass = 0; pass < 2; pass++) { x.globalCompositeOperation = pass ? 'source-over' : 'lighter';
            for (let i = 1; i < Lr.length; i++) { const A = Lr[i - 1], B = Lr[i]; if (B.br) continue; const life = 1 - B.a / .9, w = (pass ? 3 : 9) * Math.max(.05, life) * (.4 + .6 * i / Lr.length);
              const mx0 = i > 1 && !A.br ? (Lr[i - 2].x + A.x) / 2 : A.x, my0 = i > 1 && !A.br ? (Lr[i - 2].y + A.y) / 2 : A.y, mx1 = (A.x + B.x) / 2, my1 = (A.y + B.y) / 2;
              x.beginPath(); x.moveTo(mx0, my0); x.quadraticCurveTo(A.x, A.y, mx1, my1); x.lineTo(B.x, B.y); x.lineWidth = w; x.globalAlpha = pass ? .95 * life : .34 * life; x.strokeStyle = pass ? c2 : c1; x.stroke(); } }
          x.restore(); } }
      /* seahorse: swims after the finger with a lag, faces where it goes, leaves a bubble wake; fades when the finger rests */
      if (k === 'seahorse' && T.sh) { const S = T.sh, tg = T.seaP, idle = tg ? (now() - tg.t) / 1000 : 9;
        if (tg) { const tx = tg.x - S.f * 30, ty = tg.y + 8, ax = (tx - S.x) * 20 - S.vx * 7, ay = (ty - S.y) * 20 - S.vy * 7; S.vx += ax * dt; S.vy += ay * dt; }
        S.x += S.vx * dt; S.y += S.vy * dt; S.ph += dt * (4 + Math.min(10, Math.hypot(S.vx, S.vy) / 30));
        if (S.vx > 30) S.f = 1; else if (S.vx < -30) S.f = -1;
        S.al = clamp(S.al + (idle < 1.4 ? dt * 5 : -dt * 2.2), 0, 1);
        if (Math.hypot(S.vx, S.vy) > 40 && Math.random() < dt * 22) add({ t: 'b', x: S.x - S.f * 10, y: S.y - 8, vx: -S.f * 10, vy: -20 - Math.random() * 30, s: 1.5 + Math.random() * 3, a: 0, life: .9 + Math.random() * .5, ph: Math.random() * 6 });
        if (S.al > 0) { live++; if (!T.path) T.path = new Path2D(SEAH);
          x.save(); x.globalAlpha = S.al; x.translate(S.x, S.y + Math.sin(S.ph * .6) * 2.5); x.rotate(clamp(S.vy / 900, -.35, .35) * S.f); x.scale(S.f * 1.05, 1.05); x.translate(-24, -32);
          const g = x.createLinearGradient(12, 0, 34, 62); g.addColorStop(0, c1); g.addColorStop(1, rgba(c1, .7));
          if (!T.tail) T.tail = new Path2D(SEAT);
          x.shadowColor = rgba(c2, .7); x.shadowBlur = Q.lite() ? 0 : 10; x.lineCap = 'round'; x.lineWidth = 5; x.strokeStyle = 'rgba(40,20,0,.55)'; x.stroke(T.tail); x.lineWidth = 3.4; x.strokeStyle = g; x.stroke(T.tail);
          x.fillStyle = g; x.fill(T.path); x.shadowBlur = 0; x.lineWidth = 1.2; x.strokeStyle = 'rgba(40,20,0,.55)'; x.stroke(T.path);
          x.save(); x.translate(17, 31); x.scale(.55 + .45 * Math.abs(Math.sin(S.ph * 2)), 1); x.beginPath(); x.moveTo(0, -6); x.quadraticCurveTo(-9, -3, -8, 4); x.quadraticCurveTo(-3, 2, 0, 5); x.closePath(); x.fillStyle = rgba(c2, .8); x.fill(); x.restore();
          x.beginPath(); for (let j = 0; j < 5; j++) { x.moveTo(26 + j * .5, 26 + j * 4); x.lineTo(30.6 - j * .1, 27 + j * 4); } x.lineWidth = .9; x.strokeStyle = 'rgba(60,30,0,.45)'; x.stroke();
          x.beginPath(); x.arc(21.4, 9.6, 2.2, 0, 6.283); x.fillStyle = '#fff'; x.fill(); x.beginPath(); x.arc(22, 9.8, 1.2, 0, 6.283); x.fillStyle = '#10202e'; x.fill();
          x.beginPath(); x.moveTo(15, 4); x.lineTo(15.6, -.6); x.lineTo(17.8, 2.4); x.lineTo(19.6, -.4); x.lineTo(21.4, 2.8); x.closePath(); x.fillStyle = c1; x.fill();
          x.restore(); }
        if (S.al <= 0 && idle > 1.4) { T.sh = null; T.seaP = null; } }
      x.globalAlpha = 1;
      return live > 0 || T.P.length > 0 || !!T.sh;
    }
    T.kill = kill; TR.add(T); return T;
  }
  /* tiles: still vector art (kind-specific), with a finger ring where the trail ends */
  function trailTile(r) {
    r = r || {}; const k = tKind(r.kind), c1 = col(r.c1, tDef(k)[0]), c2 = col(r.c2, tDef(k)[1]), I = U();
    if (EXT.trail[k]) return `<svg class="pc-tt" viewBox="0 0 100 70" aria-hidden="true" focusable="false">${EXT.trail[k].tile(c1, c2, I, { rgba, flare })}<circle cx="92" cy="16" r="5.4" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.1"/><circle cx="92" cy="16" r="1.6" fill="#fff" fill-opacity=".8"/></svg>`;
    const path = 'M6 58C22 26 40 64 58 36S84 14 92 16';
    let s = `<defs><radialGradient id="${I}g"><stop offset="0" stop-color="${c1}" stop-opacity=".9"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient><linearGradient id="${I}l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c1}" stop-opacity="0"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs>`;
    if (k === 'bubbles') s += `<path d="${path}" fill="none" stroke="url(#${I}l)" stroke-width="1" stroke-dasharray="1.5 3" opacity=".5"/>` + [[14, 44, 2.4], [26, 38, 3.6], [38, 52, 2.2], [50, 40, 4.4], [62, 30, 3], [72, 22, 5], [84, 26, 3.2], [80, 36, 2]].map(([x, y, q]) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${rgba(c1, .14)}" stroke="${c1}" stroke-width=".9"/><path d="M${f(x - q * .55)} ${f(y - q * .2)}a${f(q * .65)} ${f(q * .65)} 0 0 1 ${f(q * .4)}-${f(q * .45)}" fill="none" stroke="${c2}" stroke-width="${f(Math.max(.7, q * .22))}" stroke-linecap="round"/>`).join('');
    else if (k === 'stardust') s += `<path d="${path}" fill="none" stroke="url(#${I}l)" stroke-width="1.4" stroke-dasharray=".2 4" stroke-linecap="round"/>` + [[20, 44, 3], [36, 54, 2.2], [52, 42, 4], [66, 28, 3], [80, 22, 5.4], [72, 38, 2]].map(([x, y, z]) => `<circle cx="${x}" cy="${y}" r="${f(z * 1.8)}" fill="url(#${I}g)" opacity=".7"/>` + flare(x, y, z, c2)).join('');
    else if (k === 'ink') s += `<path d="${path}" fill="none" stroke="${c1}" stroke-width="7" stroke-linecap="round" opacity=".28"/><path d="${path}" fill="none" stroke="${c1}" stroke-width="3.6" stroke-linecap="round" opacity=".55"/><path d="${path}" fill="none" stroke="${c2}" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="40" cy="62" rx="1.6" ry="2.4" fill="${c1}" opacity=".8"/><ellipse cx="66" cy="44" rx="1.2" ry="1.9" fill="${c1}" opacity=".7"/>`;
    else if (k === 'sparks') s += `<path d="${path}" fill="none" stroke="url(#${I}l)" stroke-width="1" stroke-dasharray="3 3" opacity=".55"/><circle cx="88" cy="17" r="14" fill="url(#${I}g)"/>` + Array.from({ length: 11 }, (_, i) => { const an = i / 11 * 6.283, Ln = 7 + (i * 7 % 5) * 2.4, x0 = 88 + Math.cos(an) * 5, y0 = 17 + Math.sin(an) * 5, x1 = x0 + Math.cos(an) * Ln, y1 = y0 + Math.sin(an) * Ln + Ln * .25; return `<path d="M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}" stroke="${c1}" stroke-width="2.4" stroke-linecap="round" opacity=".45"/><path d="M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}" stroke="${c2}" stroke-width=".9" stroke-linecap="round"/>`; }).join('');
    else if (k === 'lightning') { const b = 'M8 56L20 40L18 50L34 30L33 41L52 26L50 36L70 20L68 28L90 15'; s += `<path d="${b}" fill="none" stroke="${c1}" stroke-width="6" stroke-linejoin="round" opacity=".25"/><path d="${b}" fill="none" stroke="${c1}" stroke-width="2.4" stroke-linejoin="round"/><path d="${b}" fill="none" stroke="${c2}" stroke-width="1" stroke-linejoin="round"/><path d="M34 30L40 44L46 42" fill="none" stroke="${c1}" stroke-width="1.2" stroke-linejoin="round" opacity=".8"/>`; }
    else s += [[10, 58, 1.6], [20, 50, 2.4], [32, 54, 1.8], [42, 44, 3], [50, 36, 2], [36, 40, 1.4]].map(([x, y, q]) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${rgba(c2, .15)}" stroke="${c2}" stroke-width=".8"/>`).join('')
      + `<defs><linearGradient id="${I}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${rgba(c1, .7)}"/></linearGradient></defs><g transform="translate(56 3) scale(.86)"><path d="${SEAT}" fill="none" stroke="rgba(40,20,0,.55)" stroke-width="5" stroke-linecap="round"/><path d="${SEAT}" fill="none" stroke="${c1}" stroke-width="3.4" stroke-linecap="round"/><path d="${SEAH}" fill="url(#${I}s)" stroke="rgba(40,20,0,.55)" stroke-width="1.2"/><path d="M17 25q-9 3-8 10 5-2 8 1z" fill="${rgba(c2, .8)}"/><path d="M26 26l4.6 1M26.5 30l4 1M27 34l3.6 1" stroke="rgba(60,30,0,.45)" stroke-width=".9"/><circle cx="21.4" cy="9.6" r="2.2" fill="#fff"/><circle cx="22" cy="9.8" r="1.2" fill="#10202e"/><path d="M15 4L15.6-.6L17.8 2.4L19.6-.4L21.4 2.8Z" fill="${c1}"/></g>`;
    if (k !== 'seahorse') s += `<circle cx="92" cy="16" r="5.4" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.1"/><circle cx="92" cy="16" r="1.6" fill="#fff" fill-opacity=".8"/>`;
    return `<svg class="pc-tt" viewBox="0 0 100 70" aria-hidden="true" focusable="false">${s}</svg>`;
  }
  /* the inspector preview: a pad to try the trail with your own finger */
  const trailTry = r => { r = r || {}; return `<span class="pc-try" data-trail="${esc(JSON.stringify({ kind: r.kind, c1: r.c1, c2: r.c2 }))}"><span class="pc-th">${calm() ? esc(TT('Calm mode is on: the trail stays hidden.', 'Mode calme activé : la traînée reste cachée.')) : esc(TT('Move your finger here', 'Passe ton doigt ici'))}</span>${trailTile(r)}</span>`; };

  /* ======================= scanner: adopts what the economy draws ======================= */
  function trailFor(hero) {
    const root = hero.closest('.ag-page, .page.me'); if (!root || hero.closest('#sheet, .eco-prev, [data-czprev]') || (root.__pcTrail && !root.__pcTrail.dead)) return;
    const u = userOf(hero.dataset.uid); if (!u || !window.Eco || !Eco.lookOf) return; let c = null; try { c = Eco.lookOf(u); } catch (e) {}
    if (c && c.trail) root.__pcTrail = Trail(root, c.trail, false);
  }
  let scT = 0;
  function scan() {
    scT = 0; if (!document.body) return;
    const still = calm();
    if (!still) document.querySelectorAll('.eco-av img.eco-pimg:not([data-pc]), .bds-ph img:not([data-pc])').forEach(inlinePortrait);
    document.querySelectorAll('svg.bdsP:not([data-pce])').forEach(rigEyes);
    document.querySelectorAll('.eco-hero[data-uid]:not([data-pch])').forEach(h => { moodHost(h); if (!still) trailFor(h); });
    if (!still) document.querySelectorAll('.pc-try:not([data-on])').forEach(b => { b.dataset.on = '1'; let r = {}; try { r = JSON.parse(b.dataset.trail || '{}'); } catch (e) {} Trail(b, r, true); });
    TR.forEach(T => { if (!T.root.isConnected) T.kill(); });
  }
  function boot() {
    if (!document.body) { document.addEventListener('DOMContentLoaded', boot); return; }
    wire(); scan();
    /* our own layers (splash, emotes, X-ray, live banner text) change all the time: they never need a rescan */
    const mine = m => { const t = m.target; return !!(t && t.nodeType === 1 && t.closest && t.closest('.pc-ov, svg.pc-fx, .pc-xr, .lv')); };
    new MutationObserver(ms => { if (!scT && !ms.every(mine)) scT = setTimeout(scan, 120); }).observe(document.body, { childList: true, subtree: true });
  }

  /* ======================= styles ======================= */
  const PCSS = `
.eco-av img,.bds-ph img{-webkit-user-drag:none;-webkit-touch-callout:none}
.pc-eyes .pc-ey{transform-box:view-box;transform-origin:100px 94px;animation:pc-blink 5.6s infinite}
@keyframes pc-blink{0%,94%,100%{transform:scaleY(1)}96.5%{transform:scaleY(.06)}}
.bds-off .pc-eyes .pc-ey,.eco-off .pc-eyes .pc-ey{animation-play-state:paused}
.pc-xr{position:absolute;inset:0;pointer-events:none;border-radius:inherit;overflow:hidden}
.pc-xg,.pc-xf,.pc-xs{position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;clip-path:inset(0 0 100% 0);transition:clip-path .62s cubic-bezier(.45,0,.2,1)}
.pc-xg{background:#7f7f7f;mix-blend-mode:saturation}
.pc-xf{background:radial-gradient(70% 62% at 50% 42%,rgba(18,92,122,.62),rgba(2,12,20,.84))}
.pc-xs{display:block}
.pc-xb{position:absolute;left:-10%;right:-10%;top:0;height:3px;margin-top:-1.5px;background:#bff8ff;box-shadow:0 0 6px 2px rgba(94,242,255,.85),0 0 18px 6px rgba(94,242,255,.35);opacity:0;transition:top .62s cubic-bezier(.45,0,.2,1),opacity .2s}
.pc-xr.on .pc-xg,.pc-xr.on .pc-xf,.pc-xr.on .pc-xs{clip-path:inset(0 0 0 0)}.pc-xr.on .pc-xb{top:100%;opacity:1}
.pc-xr.loop .pc-xb{transition:none;animation:pc-sweep 1.5s ease-in-out infinite alternate}
@keyframes pc-sweep{from{top:100%}to{top:0}}
.pc-xr.off .pc-xg,.pc-xr.off .pc-xf,.pc-xr.off .pc-xs{transition-duration:.34s}.pc-xr.off .pc-xb{transition:top .34s,opacity .34s;top:0;opacity:0}
.pc-xs .pc-blk{animation:xa-blink .8s steps(1) infinite;--o:.25}.pc-xs .pc-stm{animation:pc-stm 1.6s ease-in-out infinite}.pc-xs .pc-wave{transform-box:fill-box;transform-origin:0 100%;animation:pc-wav .5s ease-in-out infinite alternate}
@keyframes pc-stm{50%{transform:translateY(-1.4px);opacity:.3}}@keyframes pc-wav{to{transform:rotate(-28deg)}}
.pc-xl{position:absolute;left:50%;bottom:-6px;z-index:6;transform:translate(-50%,4px);white-space:nowrap;pointer-events:none;font:700 9.5px/1 var(--mono,ui-monospace,monospace);letter-spacing:.06em;color:#bff8ff;background:rgba(3,18,28,.92);border:1px solid rgba(94,242,255,.55);border-radius:99px;padding:4px 8px;box-shadow:0 0 12px rgba(94,242,255,.35);opacity:0;transition:opacity .2s,transform .2s}
.pc-xl.on{opacity:1;transform:translate(-50%,0)}
svg.pc-fx{position:absolute;left:-40%;top:-40%;width:180%;height:180%;z-index:7;pointer-events:none;overflow:visible}
.pc-ov{position:absolute;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:24}
.pc-emo{position:absolute;left:0;top:0;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;padding:3px 8px 3px 5px;border-radius:99px;background:rgba(10,14,20,.92);border:1px solid rgba(255,255,255,.2);color:#e8eef5;font:600 10.5px/1.1 var(--sans,system-ui,sans-serif);box-shadow:0 4px 10px rgba(0,0,0,.45)}
.pc-emo>*{animation:pc-emo 3.8s ease-out both}.pc-emo{animation:pc-emo-o 3.8s ease-out both}
.pc-emo svg{width:15px;height:15px;flex:none;display:block}.pc-emo.m-sleepy svg{animation:pc-zz 1.6s ease-in-out infinite}.pc-emo.m-record{border-color:rgba(255,211,107,.6);color:#ffe7a8}
.pc-emo.still,.pc-emo.still>*{animation:none}
@keyframes pc-emo-o{0%{opacity:0}9%{opacity:1}86%{opacity:1}100%{opacity:0}}
@keyframes pc-emo{0%{transform:scale(.5)}9%{transform:scale(1.08)}14%,100%{transform:scale(1)}}
@keyframes pc-zz{50%{transform:translate(1px,-2px)}}
.pc-cf{position:absolute;width:0;height:0}.pc-cf i{position:absolute;left:-2.5px;top:-4px;width:5px;height:8px;border-radius:1px;background:var(--c);animation:pc-cf 1.3s cubic-bezier(.15,.7,.3,1) both}
@keyframes pc-cf{0%{transform:translate(0,0) rotate(0);opacity:1}70%{opacity:1}100%{transform:translate(var(--dx),calc(var(--dy) + 26px)) rotate(var(--r));opacity:0}}
.pc-col{position:absolute;left:-8px;top:-8px;width:16px;height:16px;filter:drop-shadow(0 0 4px rgba(255,255,255,.35))}.pc-col svg{width:100%;height:100%;display:block}.pc-col.c-bone{width:20px;left:-10px}
.pc-col.got{filter:drop-shadow(0 0 6px #fff)}
.pc-beam{position:absolute;left:0;top:0;width:30px;transform-origin:0 0;background:linear-gradient(180deg,rgba(127,227,194,.6),rgba(127,227,194,.1));clip-path:polygon(36% 0,64% 0,100% 100%,0 100%);opacity:0}
.pc-tcv{position:fixed;left:0;top:0;z-index:35;pointer-events:none}.pc-tcv.in{position:absolute;z-index:1;border-radius:inherit}
.pc-try{position:relative;display:block;width:100%;height:170px;border-radius:14px;overflow:hidden;background:radial-gradient(120% 90% at 50% 20%,#141a24,#07090d);border:1px dashed rgba(255,255,255,.22)}
.pc-try .pc-tt{position:absolute;right:10px;bottom:8px;width:96px;height:68px;opacity:.5;pointer-events:none}
.pc-th{position:absolute;left:0;right:0;top:12px;text-align:center;font:600 12px var(--mono,monospace);letter-spacing:.04em;color:var(--muted,#9aa4b2);pointer-events:none}
.eco-mtrail{display:grid;place-items:center;width:100%;height:100%}.eco-mtrail .pc-tt{width:86%;height:auto;max-height:100%}
@media (prefers-reduced-motion:reduce){.pc-eyes .pc-ey,.pc-emo,.pc-emo *,.pc-xs *{animation:none!important}.pc-xg,.pc-xf,.pc-xs,.pc-xb{transition:none!important}}
`;
  (function inject() { if (document.getElementById('ecofx-pc-css')) return; const s = document.createElement('style'); s.id = 'ecofx-pc-css'; s.textContent = PCSS; document.head.appendChild(s); })();

  const API = { trailTile, trailTry, TRAILS: TRK, trailWhere: () => ['Follows the finger (or mouse) of everyone who visits your profile page.', 'Suit le doigt (ou la souris) de chaque visiteur de ta page de profil.'], moodOf, pcScan: () => scan(), splash, _pc: { EY, MH, TR, FXL, XR, FZ } };
  queueMicrotask(() => { if (window.EcoFX) Object.assign(window.EcoFX, API); });
  boot();
})();
  /* ======================================================================================================================
     10-crates-showroom — crate opening scenes, item showroom (turntable), easter-egg detectors.  (batch C, see ROADMAP-INTERACTIVE.md)
     Same IIFE as 01..07 (helpers U, f, esc, hash, flare… in scope). No network here: economy.js asks the server and passes the result.
     - EcoFX.crate.html(kind, {short}) → the stage of the opening scene (smooth vector, CSS keyframes, ~3 s; short = condensed ×0.32)
       EcoFX.crate.dur(kind, short) → ms until the scene reaches its waiting pose; finDur(kind, short) → ms of the finale;
       EcoFX.crate.lines(kind) → [[seconds, text]] status lines. The finale is started by economy.js with the SERVER's rarity
       (classes "fin r-<rarity>" on .xc): the scene never knows the result before the server answered, it only dramatizes it.
     - EcoFX.showroom(artHTML, {rar, fam, id, calm}) → a turntable stage; EcoFX.showroomArm(root) wires drag-to-turn + mouse / phone tilt.
       One rAF loop per stage, only while something moves; the orientation listener only while the stage is on screen.
     - EcoFX.eggs.on(cb) → ONE capture click listener that spots the hidden interactions and calls cb(eggId); the showroom reports 'spin'.
     Exported onto window.EcoFX in a microtask (07-css.js creates the object at the end of this same IIFE).
     ====================================================================================================================== */
  const LX = (en, fr) => { try { return typeof L === 'function' ? L(en, fr) : en; } catch (e) { return en; } };
  const XC_K = { standard: '#7fe3c2', agent: '#b48cff', classified: '#ff4d6d' };
  /* the rarity finale, shared by the three scenes: rays (epic+), a ring, twinkles (legendary+); the light column comes out of the opening */
  const xcFin = cy => `<g class="xc-rays" transform="translate(150 ${cy})"><g class="xc-rays-r">${Array.from({ length: 16 }, (_, i) => `<path d="M-4 0L0 -150L4 0Z" transform="rotate(${i * 22.5})" opacity="${i % 2 ? .55 : 1}"/>`).join('')}</g></g>
    <circle class="xc-ring" cx="150" cy="${cy}" r="34" fill="none" stroke-width="3"/>
    <g class="xc-tw">${[[70, cy - 60, 8], [232, cy - 74, 10], [96, cy - 112, 6], [214, cy - 18, 7], [60, cy + 6, 5], [246, cy - 128, 5]].map(([x, y, s], i) => `<g style="--d:${(i * .09).toFixed(2)}s">${flare(x, y, s, i % 2 ? '#fff' : 'var(--rc)')}</g>`).join('')}</g>`;
  const colDef = I => `<linearGradient id="${I}col" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="var(--rc)" stop-opacity=".95"/><stop offset=".55" stop-color="var(--rc)" stop-opacity=".35"/><stop offset="1" stop-color="var(--rc)" stop-opacity="0"/></linearGradient>`;
  const colPath = (I, x0, x1, y) => `<path class="xc-col" d="M${x0} ${y}L${x1} ${y}L${x1 + 34} -10L${x0 - 34} -10Z" fill="url(#${I}col)"/>`;
  const XC = {
    /* ---- standard: an isometric hard case, a green laser scan, the lock turns green, the lid lifts ---- */
    standard: I => {
      const g = '#7fe3c2';
      return `<defs>${colDef(I)}
        <linearGradient id="${I}T" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#46505c"/><stop offset="1" stop-color="#1d232b"/></linearGradient>
        <linearGradient id="${I}Lf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a313b"/><stop offset="1" stop-color="#0d1015"/></linearGradient>
        <linearGradient id="${I}R" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#353d48"/><stop offset="1" stop-color="#151a21"/></linearGradient>
        <linearGradient id="${I}fan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${g}" stop-opacity=".02"/><stop offset="1" stop-color="${g}" stop-opacity=".2"/></linearGradient>
        <radialGradient id="${I}hole" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="var(--rc)"/><stop offset="1" stop-color="var(--rc)" stop-opacity=".2"/></radialGradient></defs>
        <ellipse cx="150" cy="232" rx="92" ry="11" fill="#000" opacity=".55"/>
        ${xcFin(112)}
        ${colPath(I, 120, 180, 118)}
        <g class="xc-case"><g transform="translate(150 150) scale(1.75) translate(-60 -62)">
          <path d="M16 52 60 72v34L16 84z" fill="url(#${I}Lf)" stroke="#3b434e" stroke-width=".8" stroke-linejoin="round"/>
          <path d="M60 72 104 52v32L60 106z" fill="url(#${I}R)" stroke="#3b434e" stroke-width=".8" stroke-linejoin="round"/>
          <g stroke="${g}" stroke-width="1" opacity=".45"><path d="M22 62l24 11M22 69l24 11"/></g>
          <path d="M60 72v34" stroke="${g}" stroke-width="1" opacity=".7"/>
          <g fill="#8d97a4"><circle cx="22" cy="80" r="1"/><circle cx="98" cy="80" r="1"/></g>
          <path d="M16 52 60 32 104 52 60 72z" fill="#05070a"/><path class="xc-holeg" d="M16 52 60 32 104 52 60 72z" fill="url(#${I}hole)"/>
          <g class="xc-lock"><rect x="51" y="80" width="18" height="16" rx="3" fill="#0b0e12" stroke="${g}" stroke-width="1.1"/>
            <path class="xc-shk" d="M55.5 86v-2.6a4.5 4.5 0 0 1 9 0V86" fill="none" stroke="${g}" stroke-width="1.3" stroke-linecap="round"/>
            <rect x="54" y="85.5" width="12" height="7.5" rx="1.6" fill="#1b232b" stroke="${g}" stroke-width=".7"/>
            <circle cx="60" cy="89.2" r="1.7" fill="#ff4d6d"/><circle class="xc-ledg" cx="60" cy="89.2" r="1.9" fill="#5dffb0"/></g>
          <g class="xc-lid">
            <path d="M16 38 60 58v14L16 52z" fill="url(#${I}Lf)" stroke="#3b434e" stroke-width=".8" stroke-linejoin="round"/>
            <path d="M60 58 104 38v14L60 72z" fill="url(#${I}R)" stroke="#3b434e" stroke-width=".8" stroke-linejoin="round"/>
            <path d="M60 18 104 38 60 58 16 38z" fill="url(#${I}T)" stroke="${g}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M34 31 60 20 86 31" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1"/>
            <text x="60" y="41" text-anchor="middle" font-family="ui-monospace,monospace" font-size="6.5" font-weight="700" letter-spacing="1.6" fill="${g}" opacity=".9">BIB</text>
            <g fill="#8d97a4"><circle cx="22" cy="44" r="1"/><circle cx="98" cy="44" r="1"/></g>
            <path class="xc-seam" d="M16 52 60 72 104 52" fill="none" stroke="${g}" stroke-width="1.6" stroke-linejoin="round"/></g>
        </g></g>
        <g class="xc-scn"><path class="xc-fan" d="M150 20L52 236H248Z" fill="url(#${I}fan)"/>
          <g class="xc-line"><rect x="52" y="231" width="196" height="8" rx="4" fill="${g}" opacity=".22"/><rect x="52" y="234" width="196" height="2.4" rx="1.2" fill="#c9ffe9"/></g>
          <rect x="135" y="8" width="30" height="11" rx="4" fill="#12171d" stroke="#3b434e"/><circle cx="150" cy="18" r="3" fill="${g}"/></g>
        <text class="xc-ok" x="150" y="44" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" font-weight="700" letter-spacing="2.4" fill="${g}">ACCESS GRANTED</text>
        <g class="xc-pg"><rect x="100" y="250" width="100" height="4" rx="2" fill="#173029"/><rect class="xc-prog" x="100" y="250" width="100" height="4" rx="2" fill="${g}"/></g>`;
    },
    /* ---- agent: a black briefcase, the combination dials B-I-B, latches snap, then a neuralyzer rises and flashes ---- */
    agent: I => {
      const p = '#b48cff', wheel = (x, end, d, sq) => { const gl = sq.split('').concat(end); return `<g class="xc-wh" style="--n:${-(gl.length - 1) * 14}px;--dw:${d}s">${gl.map((c, i) => `<text x="${x}" y="${122 + i * 14}" text-anchor="middle">${c}</text>`).join('')}</g>`; };
      return `<defs>${colDef(I)}
        <linearGradient id="${I}bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2433"/><stop offset="1" stop-color="#0d0b12"/></linearGradient>
        <linearGradient id="${I}ld" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3247"/><stop offset="1" stop-color="#1b1724"/></linearGradient>
        <linearGradient id="${I}nz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6f7782"/><stop offset=".35" stop-color="#f1f4f8"/><stop offset=".7" stop-color="#aab2bd"/><stop offset="1" stop-color="#59606a"/></linearGradient>
        <linearGradient id="${I}hole" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="var(--rc)"/></linearGradient>
        <clipPath id="${I}win"><rect x="125" y="110" width="14" height="16" rx="2"/><rect x="143" y="110" width="14" height="16" rx="2"/><rect x="161" y="110" width="14" height="16" rx="2"/></clipPath>
        <clipPath id="${I}top"><rect x="0" y="-60" width="300" height="190"/></clipPath></defs>
        <ellipse cx="150" cy="224" rx="104" ry="10" fill="#000" opacity=".55"/>
        ${xcFin(96)}
        ${colPath(I, 110, 190, 128)}
        <g class="xc-case">
          <rect class="xc-holeg" x="64" y="121" width="172" height="12" rx="5" fill="url(#${I}hole)"/>
          <g clip-path="url(#${I}top)"><g class="xc-nz"><rect x="143" y="132" width="14" height="78" rx="6" fill="url(#${I}nz)" stroke="#2a2f36" stroke-width=".8"/>
            <rect x="143" y="156" width="14" height="4" fill="#2a2f36"/><rect x="143" y="178" width="14" height="3" fill="#2a2f36"/><circle cx="150" cy="168" r="2" fill="#ff4d6d"/>
            <rect x="140" y="126" width="20" height="10" rx="3" fill="#1a1d22" stroke="#aab2bd" stroke-width=".8"/><rect x="143" y="128" width="14" height="5" rx="2" fill="#dff6ff"/>
            <circle class="xc-nzf" cx="150" cy="130" r="9" fill="#fff"/></g></g>
          <rect x="60" y="128" width="180" height="84" rx="10" fill="url(#${I}bd)" stroke="#3a3150" stroke-width="1.2"/>
          <path d="M68 202H232" stroke="${p}" stroke-opacity=".35" stroke-width="1.2"/><path d="M68 146H232" stroke="#fff" stroke-opacity=".05"/>
          <g transform="translate(150 172)" opacity=".8"><ellipse rx="26" ry="13" fill="#0a090d" stroke="${p}" stroke-opacity=".5"/><ellipse rx="21" ry="9" fill="none" stroke="${p}" stroke-opacity=".25" stroke-dasharray="2 2.5"/><text y="3.6" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" font-weight="800" letter-spacing="2" fill="${p}">BIB</text></g>
          <g fill="none" stroke="#9aa4b2" stroke-width="2.4" stroke-linecap="round" opacity=".8"><path d="M63 194v8q0 7 7 7h9M237 194v8q0 7-7 7h-9"/></g>
          <g class="xc-lid">
            <path d="M123 101v-9q0-9 9-9h36q9 0 9 9v9" fill="none" stroke="#0b0a10" stroke-width="8" stroke-linecap="round"/><path d="M127 99v-7q0-5 5-5h36q5 0 5 5v7" fill="none" stroke="#4b4260" stroke-width="1.4"/>
            <path d="M60 128v-18q0-10 10-10h160q10 0 10 10v18z" fill="url(#${I}ld)" stroke="#3a3150" stroke-width="1.2"/>
            <path d="M70 104h160" stroke="#fff" stroke-opacity=".08"/>
            <text x="92" y="119" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7" font-weight="700" letter-spacing="1.6" fill="${p}" opacity=".75">AGENT</text>
            <rect x="120" y="106" width="60" height="24" rx="4" fill="#0a090d" stroke="${p}" stroke-opacity=".55"/>
            <g clip-path="url(#${I}win)" font-family="ui-monospace,monospace" font-size="12" font-weight="700" fill="#efe7ff">${wheel(132, 'B', .95, '73915284063916')}${wheel(150, 'I', 1.35, '20486137529403')}${wheel(168, 'B', 1.75, '58172940361857')}</g>
            <circle class="xc-led" cx="214" cy="112" r="2.6" fill="${p}"/></g>
          <path class="xc-seam" d="M64 128H236" stroke="${p}" stroke-width="2"/>
          <g class="xc-lat" style="transform-origin:88px 121px"><rect x="80" y="121" width="16" height="15" rx="2.5" fill="#c3cad4" stroke="#59606a" stroke-width=".8"/><rect x="84" y="127" width="8" height="2.4" rx="1" fill="#59606a"/></g>
          <g class="xc-lat" style="transform-origin:212px 121px"><rect x="204" y="121" width="16" height="15" rx="2.5" fill="#c3cad4" stroke="#59606a" stroke-width=".8"/><rect x="208" y="127" width="8" height="2.4" rx="1" fill="#59606a"/></g>
        </g>`;
    },
    /* ---- classified: a red-tabbed dossier under redaction bars; an alarm beacon turns, the bars burn away, DECLASSIFIED is stamped ---- */
    classified: I => {
      const r = '#ff4d6d', rows = [110, 124, 138, 152, 166, 180, 194], lw = [118, 132, 98, 126, 90, 120, 74];
      const bars = [[84, 92, 0], [104, 108, 1], [84, 74, 2], [120, 84, 3], [84, 120, 4], [96, 66, 5]];
      return `<defs>${colDef(I)}
        <linearGradient id="${I}cv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b1a22"/><stop offset="1" stop-color="#1c0d13"/></linearGradient>
        <linearGradient id="${I}fire" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff3b1f" stop-opacity="0"/><stop offset=".5" stop-color="#ffb347"/><stop offset="1" stop-color="#fff3c4"/></linearGradient>
        <linearGradient id="${I}bmL" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#ff2d4d" stop-opacity=".55"/><stop offset="1" stop-color="#ff2d4d" stop-opacity="0"/></linearGradient>
        <radialGradient id="${I}hole" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="var(--rc)"/><stop offset="1" stop-color="var(--rc)" stop-opacity=".15"/></radialGradient></defs>
        <ellipse cx="150" cy="230" rx="96" ry="10" fill="#000" opacity=".55"/>
        <g class="xc-beam"><path d="M150 48L10 12V84Z" fill="url(#${I}bmL)"/><path d="M150 48L232 30V66Z" fill="url(#${I}bmL)" opacity=".35" transform="matrix(-1 0 0 1 300 0)"/></g>
        ${xcFin(140)}
        ${colPath(I, 104, 196, 150)}
        <g class="xc-case">
          <rect x="70" y="70" width="160" height="150" rx="6" fill="#12080b" stroke="${r}" stroke-opacity=".35"/>
          <rect class="xc-holeg" x="74" y="74" width="152" height="142" rx="5" fill="url(#${I}hole)"/>
          <g class="xc-cover">
            <path d="M74 72v-8q0-4 4-4h38l7 8" fill="#2a1218" stroke="${r}" stroke-opacity=".5"/>
            <rect x="70" y="68" width="160" height="152" rx="6" fill="url(#${I}cv)" stroke="${r}" stroke-opacity=".6" stroke-width="1.2"/>
            <text x="150" y="92" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="800" letter-spacing="3" fill="${r}">CLASSIFIED</text>
            <path d="M84 99H216" stroke="${r}" stroke-opacity=".35"/>
            ${rows.map((y, i) => `<rect x="84" y="${y - 2}" width="${lw[i]}" height="4" rx="2" fill="#d9c7cc" opacity=".32"/>`).join('')}
            ${bars.map(([x, w, i]) => { const y = rows[i] - 5, dl = (.55 + i * .3).toFixed(2); return `<g style="--dl:${dl}s;--w:${w}px"><rect class="xc-bar" x="${x}" y="${y}" width="${w}" height="10" rx="1.5" fill="#050506"/>
              <rect class="xc-edge" x="${x - 3}" y="${y - 2}" width="7" height="14" rx="3" fill="url(#${I}fire)"/>
              ${[0, 1, 2].map(j => `<circle class="xc-emb" cx="${x + 2}" cy="${y + 4}" r="${f(1.1 + j * .3)}" fill="${j ? '#ffb347' : '#ff6a3d'}" style="--ex:${f(w * (.3 + j * .3))}px;--ed:${(j * .12).toFixed(2)}s"/>`).join('')}</g>`; }).join('')}
            <g transform="translate(150 152) rotate(-14)"><g class="xc-stp"><rect x="-80" y="-17" width="160" height="34" rx="4" fill="rgba(255,51,85,.06)" stroke="#ff3355" stroke-width="3"/>
              <rect x="-75" y="-12" width="150" height="24" rx="2" fill="none" stroke="#ff3355" stroke-width="1" opacity=".6"/>
              <text x="0" y="6.5" text-anchor="middle" font-family="ui-monospace,monospace" font-size="17" font-weight="800" letter-spacing="1.5" fill="#ff3355">DECLASSIFIED</text></g></g>
          </g></g>
        <g><rect x="134" y="55" width="32" height="9" rx="2.5" fill="#2a2f36" stroke="#59606a" stroke-width=".8"/>
          <path d="M138 56a12 13 0 0 1 24 0z" fill="#ff2d4d"/><path class="xc-dome" d="M138 56a12 13 0 0 1 24 0z" fill="#ffd0d8"/><path d="M142 50q3-6 8-6" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/></g>`;
    }
  };
  /* timings (seconds at --k:1): intro until the waiting pose, then the finale */
  const XC_T = { standard: [2.55, .85], agent: [2.35, 1.2], classified: [2.9, .95] };
  const XC_LINES = {
    standard: [[0, 'Scanning the case…', 'Scan de la caisse…'], [2.1, 'Access granted.', 'Accès autorisé.']],
    agent: [[0, 'Dialing the combination…', 'Composition du code…'], [1.9, 'Code accepted.', 'Code accepté.']],
    classified: [[0, 'Clearance check…', 'Vérification d\'habilitation…'], [.55, 'Burning the redactions…', 'Les caviardages brûlent…'], [2.5, 'Declassified.', 'Déclassifié.']]
  };
  const crate = {
    kinds: Object.keys(XC),
    html(kind, o = {}) { const k = XC[kind] ? kind : 'standard', I = U();
      return `<div class="xc xc-${k}${o.short ? ' short' : ''}" style="--k:${o.short ? .32 : 1};--kc:${XC_K[k]}" aria-hidden="true"><i class="xc-wash"></i><svg viewBox="0 0 300 260" focusable="false">${XC[k](I)}</svg><i class="xc-flash"></i></div>`; },
    dur: (kind, short) => Math.round((XC_T[kind] || XC_T.standard)[0] * (short ? .32 : 1) * 1000),
    finDur: (kind, short) => Math.round((XC_T[kind] || XC_T.standard)[1] * (short ? .32 : 1) * 1000) + (short ? 120 : 0),
    lines: kind => (XC_LINES[kind] || XC_LINES.standard).map(([t, en, fr]) => [t, LX(en, fr)])
  };

  /* ---------- showroom: the item on a turntable under a spotlight; drag = turn, mouse / phone tilt = lean ---------- */
  const SR_FLAT = ['banner', 'theme', 'card', 'title', 'board', 'pieces', 'portrait'];
  /* the phone tilt only works where no permission prompt is needed (Android); iPhone and computers: the hint only says drag */
  const srTilt = () => { try { return 'DeviceOrientationEvent' in window && typeof DeviceOrientationEvent.requestPermission !== 'function' && matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };
  function showroom(art, o = {}) {
    const rar = /^(common|rare|epic|legendary|classified)$/.test(o.rar) ? o.rar : 'common', no = String(hash(String(o.id || 'x')) % 9000 + 1000);
    return `<div class="xs-stage r-${rar}${o.calm ? ' calm' : ''}${SR_FLAT.includes(o.fam) ? ' flat' : ''}" data-xs role="group" aria-label="${esc(LX('Showroom: drag sideways to turn the item', 'Showroom : fais glisser sur le côté pour tourner l\'objet'))}">
      <i class="xs-spot"></i><i class="xs-table"><i></i></i><i class="xs-shadow"></i>
      <div class="xs-wig"><div class="xs-obj">
        <i class="xs-glow"></i><i class="xs-sl" style="--z:-1.6px"></i><i class="xs-sl" style="--z:-3.2px"></i><i class="xs-sl" style="--z:-4.8px"></i><i class="xs-sl" style="--z:-6.4px"></i>
        <div class="xs-back"><svg viewBox="0 0 120 82" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.4" opacity=".55"><circle cx="60" cy="32" r="17"/><circle cx="60" cy="32" r="12" stroke-dasharray="2 3"/></g>
          <text x="60" y="37" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="800" fill="currentColor">BIB</text>
          <text x="60" y="62" text-anchor="middle" font-family="ui-monospace,monospace" font-size="5.6" letter-spacing="1.2" fill="currentColor" opacity=".75">${esc(LX('PROPERTY OF THE AGENCY', 'PROPRIÉTÉ DE L\'AGENCE'))}</text>
          <text x="60" y="72" text-anchor="middle" font-family="ui-monospace,monospace" font-size="5" letter-spacing="1" fill="currentColor" opacity=".5">N° ${no}</text></svg></div>
        <div class="xs-face eco-tile r-${rar}"><span class="eco-art">${art}</span></div>
        <i class="xs-gloss"></i><i class="xs-bezel"></i>
      </div></div>
      <span class="xs-hint">${esc(srTilt() && !o.calm ? LX('Drag to turn · tilt to lean', 'Glisse pour tourner · incline pour pencher') : LX('Drag to turn', 'Glisse pour tourner'))}</span></div>`;
  }
  const SR = { cb: null };
  function showroomArm(root) {
    const st = root && (root.matches && root.matches('[data-xs]') ? root : root.querySelector('[data-xs]')); if (!st || st.__xs) return; st.__xs = 1;
    const obj = st.querySelector('.xs-obj'), still = st.classList.contains('calm');
    let ry = 0, vy = 0, tx = 0, ty = 0, cx = 0, cy = 0, drag = null, raf = 0, spun = 0, base = null, oriOn = false, io = null;
    const paint = () => {
      const a = ry + cx, rad = a * Math.PI / 180;
      obj.style.transform = `rotateX(${f(cy)}deg) rotateY(${f(a)}deg)`;
      st.style.setProperty('--gx', f(50 - Math.sin(rad) * 60) + '%'); st.style.setProperty('--sh', f(.55 + Math.abs(Math.cos(rad)) * .45));
    };
    const spin = () => { if (spun >= 1080) { spun = -1e9; if (SR.cb) try { SR.cb('spin'); } catch (e) {} } };
    const loop = () => {
      raf = 0; let go = !!drag;
      if (!drag) {
        if (Math.abs(vy) > .08 && !still) { ry += vy; spun += Math.abs(vy); vy *= .93; go = true; }
        else { vy = 0; const tg = Math.round(ry / 360) * 360, d = tg - ry; if (Math.abs(d) > .15) { ry += still ? d : d * .14; go = true; } else { ry = tg; if (spun > 0) spun = 0; } }
      }
      const ex = tx - cx, ey = ty - cy; if (Math.abs(ex) > .05 || Math.abs(ey) > .05) { cx += ex * .16; cy += ey * .16; go = true; }
      paint(); spin(); if (go && st.isConnected) raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && st.isConnected) raf = requestAnimationFrame(loop); };
    const ori = e => {
      if (!st.isConnected) { off(); return; } if (e.beta == null || e.gamma == null) return;
      if (!base) base = { b: e.beta, g: e.gamma };
      const nx = Math.max(-14, Math.min(14, (e.gamma - base.g) * .9)), ny = Math.max(-10, Math.min(10, -(e.beta - base.b) * .6));
      if (Math.abs(nx - tx) + Math.abs(ny - ty) < .3) return;   /* sensor noise: no restyle 60×/s while the phone rests */
      tx = nx; ty = ny; kick();
    };
    const on = () => { if (oriOn || still || !('DeviceOrientationEvent' in window)) return; oriOn = true; base = null; window.addEventListener('deviceorientation', ori, { passive: true }); };
    const off = () => { if (oriOn) { window.removeEventListener('deviceorientation', ori); oriOn = false; } if (io && !st.isConnected) { io.disconnect(); io = null; } };
    if ('IntersectionObserver' in window) { io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && st.isConnected) on(); else { off(); tx = ty = 0; kick(); } })); io.observe(st); }
    st.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, id: e.pointerId }; vy = 0; st.classList.add('used'); kick(); }, { passive: true });
    st.addEventListener('pointermove', e => {
      if (drag && e.pointerId === drag.id) { const d = (e.clientX - drag.x) * .6; drag.x = e.clientX; ry += d; spun += Math.abs(d); vy = vy * .4 + d * .6; kick(); return; }
      if (e.pointerType === 'mouse' && !still) { const r = st.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width - .5) * 26; ty = -((e.clientY - r.top) / r.height - .5) * 16; kick(); }
    }, { passive: true });
    const up = e => { if (drag && (!e || e.pointerId === drag.id)) { drag = null; if (Math.abs(vy) > 30) vy = Math.sign(vy) * 30; kick(); } };
    st.addEventListener('pointerup', up, { passive: true }); st.addEventListener('pointercancel', up, { passive: true });
    st.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { tx = ty = 0; if (drag) up(e); kick(); } }, { passive: true });
    paint();
  }

  /* ---------- easter eggs: subtle interactions → cb(eggId). The reward is decided by the server (once per account, capped per day) ---------- */
  const EGGS = [
    { id: 'knock', en: ['Knock, knock', 'Tap the big crate in a crate sheet 5 times.'], fr: ['Toc, toc', 'Toucher 5 fois la grande caisse dans la fiche d\'une caisse.'] },
    { id: 'spin', en: ['Dizzy agent', 'Spin an item three full turns in the showroom.'], fr: ['Agent étourdi', 'Faire faire trois tours complets à un objet dans le showroom.'] },
    { id: 'saucer', en: ['Close encounter', 'Tap a flying saucer 5 times (banner, companion, even in a preview).'], fr: ['Rencontre rapprochée', 'Toucher 5 fois une soucoupe volante (bannière, compagnon, même dans un aperçu).'] },
    { id: 'footer', en: ['Agent in hiding', 'Tap the tiny agent hidden in the footer.'], fr: ['Agent caché', 'Toucher le petit agent caché dans le pied de page.'] }
  ];
  const EG = { cb: null, armed: false, n: {} };
  const eggFire = id => { if (EG.cb) try { EG.cb(id); } catch (e) {} };
  const eggCount = (id, need, ms) => { const now = Date.now(); let s = EG.n[id]; if (!s || now - s.t0 > ms) s = EG.n[id] = { t0: now, c: 0 }; if (++s.c >= need) { EG.n[id] = null; eggFire(id); } };
  const nearSaucer = (host, x, y) => [...host.querySelectorAll('ellipse[fill*="hl)"]')].some(el => { const r = el.getBoundingClientRect(); if (!r.width) return false; return Math.hypot(x - (r.left + r.width / 2), (y - (r.top + r.height / 2)) * 1.3) < Math.max(24, r.width * .75); });
  const bump = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  /* the footer agent is a real button: click (works with the keyboard too). The crate and the saucers are plain drawings: iOS Safari
     sends no click for a tap on a non-clickable element, so those two are spotted from the pointer events (a short, still tap). */
  function eggClick(e) {
    const t = e.target; if (!t || !t.closest) return;
    const ft = t.closest('[data-egg="footer"]'); if (ft) { bump(ft, 'xe-peek'); eggFire('footer'); }
  }
  const EP = { id: null, x: 0, y: 0, t: 0 };
  function eggDown(e) { if (e.button > 0) return; EP.id = e.pointerId; EP.x = e.clientX; EP.y = e.clientY; EP.t = performance.now(); }
  function eggUp(e) {
    if (e.pointerId !== EP.id) return; EP.id = null;
    if (performance.now() - EP.t > 600 || Math.hypot(e.clientX - EP.x, e.clientY - EP.y) > 12) return;   // a hold or a scroll is not a tap
    const t = e.target; if (!t || !t.closest) return;
    const ci = t.closest('.eco-cs-top .eco-cic'); if (ci) { bump(ci, 'xe-knock'); eggCount('knock', 5, 4000); return; }
    const host = t.closest('.eco-hero, .eco-prev, .eco-ban, .eco-mban'); if (host && nearSaucer(host, e.clientX, e.clientY)) eggCount('saucer', 5, 8000);
  }
  const eggs = { list: EGGS, on(cb) { EG.cb = cb; SR.cb = cb; if (!EG.armed) { EG.armed = true; const o = { capture: true, passive: true };
    document.addEventListener('click', eggClick, o); document.addEventListener('pointerdown', eggDown, o); document.addEventListener('pointerup', eggUp, o);
    document.addEventListener('pointercancel', () => { EP.id = null; }, o); } }, off() { EG.cb = null; SR.cb = null; } };

  /* ---------- styles of this file ---------- */
  (function xcCss() {
    if (document.getElementById('ecofx-c')) return;
    const k = s => `calc(var(--k,1)*${s}s)`;
    const css = `
.xc{position:relative;width:min(300px,82vw);aspect-ratio:300/260;--rc:#9aa4b2;isolation:isolate}
.xc>svg{position:relative;display:block;width:100%;height:100%;overflow:visible}
.xc.r-common{--rc:#c3ccd8}.xc.r-rare{--rc:#5aa9ff}.xc.r-epic{--rc:#b48cff}.xc.r-legendary{--rc:#ffd36b}.xc.r-classified{--rc:#ff4d6d}
.xc :is(.xc-case,.xc-lid,.xc-cover,.xc-col,.xc-rays-r,.xc-ring,.xc-tw g,.xc-bar,.xc-edge,.xc-emb,.xc-stp,.xc-nz,.xc-nzf,.xc-ledg,.xc-shk,.xc-prog,.xc-holeg,.xc-dome,.xc-lock,.xc-ok){transform-box:fill-box;transform-origin:50% 50%}
.xc-wash{position:absolute;inset:-30% -40%;z-index:-1;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--kc) 30%,transparent),transparent);opacity:.5;pointer-events:none}
.xc-flash{position:fixed;inset:0;background:radial-gradient(circle at 50% 30%,#fff,rgba(235,250,255,.9) 35%,rgba(235,250,255,.4));opacity:0;pointer-events:none;z-index:5}
.xc-col,.xc-holeg,.xc-rays,.xc-ring,.xc-tw g,.xc-ok,.xc-ledg,.xc-nzf{opacity:0}
.xc-rays{fill:var(--rc)}.xc-ring{stroke:var(--rc)}
.xc-case{animation:xc-in ${k(.42)} cubic-bezier(.2,.9,.3,1.2) both}
@keyframes xc-in{from{transform:translateY(-26px) scale(.92);opacity:0}}
@keyframes xc-on{to{opacity:1}}@keyframes xc-out{to{opacity:0}}@keyframes xc-blink{50%{opacity:.45}}
@keyframes xc-seam{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes xc-tremble{0%,70%,100%{transform:none}74%{transform:translate(-1.2px,0) rotate(-.6deg)}78%{transform:translate(1.2px,0) rotate(.6deg)}82%{transform:translate(-.8px,0)}86%{transform:none}}
/* standard */
.xc-standard .xc-case{animation:xc-in ${k(.42)} cubic-bezier(.2,.9,.3,1.2) both,xc-tremble ${k(1.6)} ${k(2.45)} ease-in-out infinite}
.xc-standard .xc-scn{animation:xc-fade ${k(2.05)} ${k(.25)} linear both}
@keyframes xc-fade{0%{opacity:0}8%,88%{opacity:1}100%{opacity:0}}
.xc-standard .xc-fan{transform-box:view-box;transform-origin:150px 20px;animation:xc-fan ${k(.85)} ${k(.35)} linear 2 alternate both}
.xc-standard .xc-line{animation:xc-line ${k(.85)} ${k(.35)} linear 2 alternate both}
@keyframes xc-fan{from{transform:scaleY(.2)}to{transform:scaleY(1)}}
@keyframes xc-line{from{transform:translateY(-172.8px)}to{transform:translateY(0)}}
.xc-standard .xc-prog{transform-origin:0 50%;animation:xc-prog ${k(1.75)} ${k(.35)} cubic-bezier(.4,.1,.6,1) both}
@keyframes xc-prog{from{transform:scaleX(0)}}
.xc-standard .xc-pg{animation:xc-out ${k(.3)} ${k(2.2)} both}
.xc-standard .xc-ledg{animation:xc-on ${k(.2)} ${k(2.1)} both,xc-blink ${k(1)} ${k(2.6)} ease-in-out infinite}
.xc-standard .xc-shk{animation:xc-shk ${k(.25)} ${k(2.15)} cubic-bezier(.3,1.6,.5,1) both}@keyframes xc-shk{to{transform:translateY(-2.6px)}}
.xc-standard .xc-ok{animation:xc-ok ${k(.35)} ${k(2.15)} both}@keyframes xc-ok{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.xc-standard .xc-seam{animation:xc-seam ${k(1.1)} ${k(2.35)} ease-in-out infinite}
/* agent */
.xc-agent .xc-case{animation:xc-slide ${k(.45)} cubic-bezier(.2,.9,.3,1.1) both,xc-tremble ${k(1.6)} ${k(2.45)} ease-in-out infinite}@keyframes xc-slide{from{transform:translateX(70px) rotate(4deg);opacity:0}}
.xc-agent .xc-wh{animation:xc-wh calc(var(--k,1)*var(--dw)) ${k(.3)} cubic-bezier(.15,.65,.2,1) both}@keyframes xc-wh{from{transform:translateY(0)}to{transform:translateY(var(--n))}}
.xc-agent .xc-lat{animation:xc-lat ${k(.22)} ${k(1.95)} cubic-bezier(.3,1.7,.5,1) both}@keyframes xc-lat{to{transform:rotate(-38deg)}}
.xc-agent .xc-lid{animation:xc-crack ${k(.3)} ${k(2.05)} ease-out both}@keyframes xc-crack{to{transform:translateY(-3px)}}
.xc-agent .xc-seam{opacity:.15;animation:xc-on ${k(.25)} ${k(2)} both,xc-seam ${k(1.1)} ${k(2.4)} ease-in-out infinite}
.xc-agent .xc-led{animation:xc-blink ${k(.5)} ease-in-out infinite}
/* classified */
.xc-classified .xc-wash{background:radial-gradient(closest-side,rgba(255,40,70,.42),transparent);animation:xc-alarm ${k(.9)} ease-in-out infinite}
@keyframes xc-alarm{0%,100%{opacity:.18}50%{opacity:.7}}
.xc-classified .xc-beam{transform-box:view-box;transform-origin:150px 48px;animation:xc-beam ${k(.9)} linear infinite}@keyframes xc-beam{0%{transform:scaleX(1)}50%{transform:scaleX(-1)}100%{transform:scaleX(1)}}
.xc-classified .xc-dome{animation:xc-dome ${k(.45)} ease-in-out infinite alternate}@keyframes xc-dome{from{opacity:0}to{opacity:.75}}
.xc-classified .xc-bar{transform-origin:100% 50%;animation:xc-burn ${k(.5)} calc(var(--k,1)*var(--dl)) linear both}@keyframes xc-burn{to{transform:scaleX(0)}}
.xc-classified .xc-edge{opacity:0;animation:xc-edge ${k(.5)} calc(var(--k,1)*var(--dl)) linear both}@keyframes xc-edge{0%{opacity:0;transform:translateX(0)}4%,92%{opacity:1}100%{opacity:0;transform:translateX(var(--w))}}
.xc-classified .xc-emb{opacity:0;animation:xc-emb ${k(.6)} calc(var(--k,1)*(var(--dl) + var(--ed))) ease-out both}@keyframes xc-emb{0%{opacity:0;transform:translate(var(--ex),0)}6%{opacity:1;transform:translate(var(--ex),0)}100%{opacity:0;transform:translate(calc(var(--ex) + 6px),-20px) scale(.4)}}
.xc-classified .xc-stp{opacity:0;animation:xc-stamp ${k(.26)} ${k(2.45)} cubic-bezier(.5,0,.75,0) both}@keyframes xc-stamp{0%{opacity:0;transform:scale(2.6)}100%{opacity:.95;transform:scale(1)}}
.xc-classified .xc-case{animation:xc-in ${k(.42)} cubic-bezier(.2,.9,.3,1.2) both,xc-hit ${k(.3)} ${k(2.7)} ease-out both}@keyframes xc-hit{0%{transform:none}30%{transform:translate(0,3px) scale(.985)}100%{transform:none}}
/* finale (classes fin + r-<rarity>, added once the server answered) */
.xc.fin .xc-col{transform-origin:50% 100%;animation:xc-col ${k(.45)} ${k(.12)} ease-out both}@keyframes xc-col{from{opacity:0;transform:scaleY(.1)}to{opacity:1;transform:scaleY(1)}}
.xc.fin.r-common .xc-col{animation-name:xc-col2}@keyframes xc-col2{from{opacity:0;transform:scaleY(.1)}to{opacity:.5;transform:scaleY(.8)}}
.xc.fin .xc-holeg{animation:xc-on ${k(.2)} ${k(.08)} both}
.xc.fin .xc-ring{animation:xc-ring ${k(.6)} ${k(.15)} ease-out both}@keyframes xc-ring{0%{opacity:.9;transform:scale(.4)}100%{opacity:0;transform:scale(3.4)}}
.xc.fin:is(.r-epic,.r-legendary,.r-classified) .xc-rays{animation:xc-on ${k(.35)} ${k(.2)} both}
.xc.fin.r-epic .xc-rays-r{opacity:.45}.xc.fin .xc-rays-r{animation:xc-spin 9s linear infinite}@keyframes xc-spin{to{transform:rotate(360deg)}}
.xc.fin:is(.r-legendary,.r-classified) .xc-tw g{animation:xc-tw ${k(.6)} calc(var(--k,1)*.3s + var(--d)) ease-out both}@keyframes xc-tw{0%{opacity:0;transform:scale(.2) rotate(-40deg)}50%{opacity:1}100%{opacity:.85;transform:scale(1) rotate(0)}}
.xc.fin.r-classified>svg{animation:xc-glitch .12s steps(2) ${k(.3)} 3}@keyframes xc-glitch{0%{transform:translate(2px,-1px)}50%{transform:translate(-2px,1px)}100%{transform:none}}
.xc.fin .xc-wash{background:radial-gradient(closest-side,color-mix(in srgb,var(--rc) 45%,transparent),transparent);animation:xc-on ${k(.3)} both}
.xc-standard.fin .xc-lid{animation:xc-lid ${k(.55)} cubic-bezier(.5,0,.8,.4) both}@keyframes xc-lid{to{transform:translate(14px,-80px) rotate(-16deg);opacity:0}}
.xc-standard.fin :is(.xc-lock,.xc-ok){animation:xc-out ${k(.25)} both}
.xc-agent.fin .xc-lid{transform-origin:50% 100%;animation:xc-lidA ${k(.4)} cubic-bezier(.5,0,.6,1) both}@keyframes xc-lidA{from{transform:translateY(-3px)}60%{opacity:.7}to{transform:translateY(-44px) scaleY(.25);opacity:0}}
.xc-agent.fin .xc-lat{animation:none;transform:rotate(-38deg)}
.xc-agent.fin .xc-nz{animation:xc-nz ${k(.45)} ${k(.2)} cubic-bezier(.2,.8,.3,1) both}@keyframes xc-nz{to{transform:translateY(-118px)}}
.xc-agent.fin .xc-nzf{animation:xc-nzf ${k(.4)} ${k(.62)} ease-out both}@keyframes xc-nzf{0%{opacity:1;transform:scale(.3)}100%{opacity:0;transform:scale(4)}}
.xc-agent.fin .xc-flash{animation:xc-flash ${k(.5)} ${k(.64)} ease-out both}@keyframes xc-flash{0%{opacity:0}18%{opacity:.85}100%{opacity:0}}
.xc-agent.fin :is(.xc-col,.xc-ring){animation-delay:${k(.7)}}.xc-agent.fin .xc-rays{animation-delay:${k(.75)}}
.xc-classified.fin .xc-cover{transform-origin:0 50%;animation:xc-cov ${k(.5)} cubic-bezier(.5,0,.7,.3) both}@keyframes xc-cov{to{transform:scaleX(0) skewY(-6deg);opacity:.6}}
.xc-classified.fin .xc-col{animation-delay:${k(.35)}}
.xc.short .xc-flash{display:none}
.xc.calm,.xc.calm *{animation:none!important}
@media (prefers-reduced-motion:reduce){.xc,.xc *{animation:none!important}}
.eco-rev.xc-on .eco-rev-in{gap:6px}.eco-rev.xc-on:not(.done) .eco-rev-st{min-height:1.4em;font-family:var(--mono,ui-monospace,monospace);letter-spacing:.06em;font-size:13px}
/* showroom */
.xs-stage{position:relative;height:216px;margin:2px 0 10px;border-radius:16px;overflow:hidden;touch-action:pan-y;touch-action:pan-y pinch-zoom;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:grab;--rc:#9aa4b2;--gx:50%;--sh:1;
  background:radial-gradient(120% 90% at 50% 0%,color-mix(in srgb,var(--rc) 14%,#151a21),#07090c 70%);border:1px solid color-mix(in srgb,var(--rc) 22%,transparent);perspective:720px}
.xs-stage.r-common{--rc:#9aa4b2}.xs-stage.r-rare{--rc:#5aa9ff}.xs-stage.r-epic{--rc:#b48cff}.xs-stage.r-legendary{--rc:#ffd36b}.xs-stage.r-classified{--rc:#ff4d6d}
.xs-stage:active{cursor:grabbing}
.xs-spot{position:absolute;left:50%;top:-10px;width:250px;height:230px;margin-left:-125px;background:linear-gradient(180deg,color-mix(in srgb,var(--rc) 28%,rgba(255,255,255,.2)),transparent 85%);clip-path:polygon(42% 0,58% 0,100% 100%,0 100%);opacity:.5;pointer-events:none}
.xs-table{position:absolute;left:50%;bottom:16px;width:236px;height:44px;margin-left:-118px;border-radius:50%;background:radial-gradient(closest-side,#2a323d,#141920 70%,#0b0e12);box-shadow:0 0 0 1px rgba(255,255,255,.07),0 10px 22px rgba(0,0,0,.6),inset 0 -3px 0 rgba(0,0,0,.5)}
.xs-table i{position:absolute;inset:6px 18px;border-radius:50%;border:1px solid color-mix(in srgb,var(--rc) 45%,transparent);box-shadow:0 0 14px color-mix(in srgb,var(--rc) 30%,transparent)}
.xs-shadow{position:absolute;left:50%;bottom:30px;width:150px;height:16px;margin-left:-75px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.75),transparent);transform:scaleX(var(--sh));pointer-events:none}
.xs-wig{position:absolute;left:50%;top:22px;width:172px;margin-left:-86px;transform-style:preserve-3d;animation:xs-wig 1.3s .35s ease-in-out both}
@keyframes xs-wig{0%,100%{transform:none}30%{transform:rotateY(-22deg)}70%{transform:rotateY(16deg)}}
.xs-stage.used .xs-wig,.xs-stage.calm .xs-wig{animation:none}
.xs-obj{position:relative;transform-style:preserve-3d;will-change:transform}
.xs-face{position:relative;width:172px;pointer-events:none;transform:translateZ(0);backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 0 0 1px color-mix(in srgb,var(--rc) 40%,transparent),0 18px 30px -12px rgba(0,0,0,.8)}
.xs-face .eco-art{aspect-ratio:16/11;width:100%}
.xs-glow{position:absolute;inset:10%;border-radius:20px;background:var(--rc);opacity:.35;filter:blur(18px);transform:translateZ(-26px);pointer-events:none}
.xs-sl{position:absolute;inset:0;border-radius:14px;pointer-events:none;transform:translateZ(var(--z));background:color-mix(in srgb,var(--rc) 22%,#10141a);border:1px solid color-mix(in srgb,var(--rc) 30%,#000)}
.xs-back{position:absolute;inset:0;border-radius:14px;display:grid;place-items:center;color:color-mix(in srgb,var(--rc) 70%,#cfd6df);background:repeating-linear-gradient(135deg,rgba(255,255,255,.035) 0 6px,transparent 6px 12px),linear-gradient(160deg,#1c232c,#0c0f13);border:1px solid color-mix(in srgb,var(--rc) 40%,#000);transform:translateZ(-8px) rotateY(180deg);backface-visibility:hidden;-webkit-backface-visibility:hidden;pointer-events:none}
.xs-back svg{width:70%;height:auto}
.xs-gloss{position:absolute;inset:0;border-radius:14px;pointer-events:none;transform:translateZ(10px);backface-visibility:hidden;-webkit-backface-visibility:hidden;background:linear-gradient(115deg,transparent calc(var(--gx) - 22%),rgba(255,255,255,.16) var(--gx),transparent calc(var(--gx) + 20%))}
.xs-bezel{position:absolute;inset:-6px;border-radius:18px;border:1.5px solid color-mix(in srgb,var(--rc) 55%,transparent);transform:translateZ(18px);pointer-events:none;backface-visibility:hidden;-webkit-backface-visibility:hidden;opacity:.7}
.xs-stage.flat .xs-bezel{inset:-9px -10px;border-width:2px;border-radius:20px;box-shadow:inset 0 0 0 4px rgba(0,0,0,.25)}
.xs-hint{position:absolute;left:0;right:0;bottom:4px;text-align:center;font:600 10.5px var(--mono,ui-monospace,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--dim,#8a94a3);pointer-events:none;transition:opacity .4s}
.xs-stage.used .xs-hint{opacity:0}
@media (prefers-reduced-motion:reduce){.xs-wig{animation:none}}
/* easter eggs */
.xe-knock svg{animation:xe-knock .32s ease-out}@keyframes xe-knock{30%{transform:translate(-2px,1px) rotate(-3deg)}60%{transform:translate(2px,0) rotate(2deg)}}
.xe-peek svg{animation:xe-peek .6s ease-out}@keyframes xe-peek{40%{transform:translateY(-3px) scale(1.25)}}
@media (prefers-reduced-motion:reduce){.xe-knock svg,.xe-peek svg{animation:none}}
.xe-pop{position:fixed;left:50%;bottom:calc(78px + env(safe-area-inset-bottom,0px));z-index:250;width:min(340px,calc(100vw - 24px));transform:translate(-50%,20px);opacity:0;transition:transform .3s cubic-bezier(.2,.9,.3,1.2),opacity .25s;display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:16px;background:linear-gradient(160deg,#1a2129,#0b0e12);border:1px solid rgba(255,211,107,.45);box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 24px -8px #ffd36b;text-align:left;color:var(--silver,#cfd6df)}
.xe-pop.on{transform:translate(-50%,0);opacity:1}
.xe-pop .xe-ic{flex:0 0 46px;height:46px;display:grid;place-items:center;border-radius:12px;background:radial-gradient(circle,rgba(255,211,107,.25),transparent 70%)}
.xe-pop .xe-ic svg{width:40px;height:40px}
.xe-pop b{display:block;color:var(--white,#fff);font-family:var(--display,inherit);letter-spacing:.04em;text-transform:uppercase;font-size:14px}
.xe-pop small{display:block;font:600 10px var(--mono,ui-monospace,monospace);letter-spacing:.12em;text-transform:uppercase;color:#ffd36b}
.xe-pop p{margin:2px 0 0;font-size:13px;line-height:1.35}
.xe-pop p em{font-style:normal;color:#ffd36b;font-weight:700}
@media (prefers-reduced-motion:reduce){.xe-pop{transition:none}}
`;
    const s = document.createElement('style'); s.id = 'ecofx-c'; s.textContent = css; document.head.appendChild(s);
  })();
  /* export: window.EcoFX is created by 07-css.js at the end of this IIFE, so attach once the IIFE has finished */
  Promise.resolve().then(() => { if (window.EcoFX) Object.assign(window.EcoFX, { crate, showroom, showroomArm, eggs }); });
/* 11-season — "Operation Noël": the Christmas 2026 seasonal collection (catalog: build/fx/catalog_lot5.py, window 1 Dec 2026 → 6 Jan 2027).
   Registers into the shared tables of this IIFE (no other file is edited for the art):
     banners  SC['noel-lights'] (tree-light wire, neuralyzer flash) · SC['noel-rooftops'] (snowy rooftops, Agent Santa's car crossing the moon)
     frames   FK 'wreath' (pine wreath, holly, fairy lights, velvet bow)  · decor 'santa' (Agent Santa's hat on the portrait)
     companions COMP gift (classified gift that peeks) · tree (tree in shades) · santa (Agent Santa + neuralyzer) · sleigh (the agency car on runners, rocket, antlers)
     effects  FXK 'flakes' (crystal snowfall) · 'drop' (supply drop: parachuted gifts, baubles, candy canes)
     trail    'snow' (powder snow + gold glints, canvas) · theme ambient 'noel' (snow + light string) · stickers noel-gift, noel-santa
   Rules kept: every animation is an inline CSS animation (so .sc-still / .eco-off / reduced motion / Lite / Still stop it) and the
   resting pose is a clean still frame; flashes rest at opacity 0; no blur filters; particles halve in Lite (nth-child rule in 01). */
(() => {
  /* ---------- shared drawing helpers ---------- */
  const RED = '#d62839', RED2 = '#8e1020', GOLD = '#ffd36b', PINE = '#1f6b45', PINE2 = '#0e3a26', SNOW = '#f4fbff';
  /* 6-arm snowflake centred on 0,0 (radius s), as one stroke path */
  const flakeD = s => { let d = ''; for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3, c = Math.cos(t), n = Math.sin(t), P = (r, da) => [f(Math.cos(t + da) * r), f(Math.sin(t + da) * r)];
    d += `M0 0L${f(c * s)} ${f(n * s)}`; [.5, .78].forEach((k, j) => { const bx = c * s * k, by = n * s * k, L = s * (j ? .2 : .3); [-.8, .8].forEach(da => { d += `M${f(bx)} ${f(by)}l${f(Math.cos(t + da) * L)} ${f(Math.sin(t + da) * L)}`; }); }); void P; } return d; };
  const flake = (x, y, s, c, w, extra) => `<path d="${flakeD(s)}" transform="translate(${f(x)} ${f(y)})" fill="none" stroke="${c}" stroke-width="${w || .5}" stroke-linecap="round"${extra || ''}/>`;
  /* a seamless falling-snow layer for 400×100 scenes: flakes drawn twice (y and y-100), the group slides down 100 units in a loop */
  function snowLayer(R, n, r0, r1, dur, op, crystal) {
    let s = '';
    for (let i = 0; i < n; i++) { const x = rr(R, 0, 400), y = rr(R, 0, 100), r = rr(R, r0, r1), o = f(rr(R, op * .55, op));
      const one = yy => crystal && R() < crystal ? flake(x, yy, r * 2.2, '#fff', f(Math.max(.35, r * .32)), ` opacity="${o}"`) : `<circle cx="${f(x)}" cy="${f(yy)}" r="${f(r)}" fill="#fff" opacity="${o}"/>`;
      s += one(y) + one(y - 100); }
    return `<g${st('--dx:0px;--dy:100px', a('xa-pan', dur, -rr(R, 0, dur)))}>${s}</g>`;
  }
  /* a glass bauble (radial gradient id g) */
  const bauble = (x, y, r, g, cap) => `<g transform="translate(${f(x)} ${f(y)})"><path d="M0 ${f(-r - 2.4)}v1.6" stroke="#c9b27a" stroke-width=".5"/><rect x="${f(-r * .3)}" y="${f(-r - 1.2)}" width="${f(r * .6)}" height="1.4" rx=".3" fill="${cap || '#d9c27a'}"/><circle r="${r}" fill="url(#${g})"/><ellipse cx="${f(-r * .35)}" cy="${f(-r * .4)}" rx="${f(r * .28)}" ry="${f(r * .18)}" fill="#fff" opacity=".75" transform="rotate(-35 ${f(-r * .35)} ${f(-r * .4)})"/></g>`;
  const bGrad = (id, c, dk) => `<radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".25" stop-color="${c}"/><stop offset="1" stop-color="${dk}"/></radialGradient>`;
  /* a gift box (top-left x,y; w,h), ribbon + bow */
  const gift = (x, y, w, h, box, rib, dk) => `<g transform="translate(${f(x)} ${f(y)})"><rect width="${w}" height="${h}" rx=".8" fill="${box}"/><rect y="${f(h * .55)}" width="${w}" height="${f(h * .45)}" fill="#000" opacity=".18"/>
    <rect x="${f(w / 2 - w * .09)}" width="${f(w * .18)}" height="${h}" fill="${rib}"/><rect x="-.6" y="-1.6" width="${f(w + 1.2)}" height="${f(h * .26)}" rx=".6" fill="${dk || box}" stroke="#000" stroke-opacity=".25" stroke-width=".3"/><rect x="${f(w / 2 - w * .09)}" y="-1.6" width="${f(w * .18)}" height="${f(h * .26)}" fill="${rib}"/>
    <path d="M${f(w / 2)} -1.4c-${f(w * .1)}-${f(h * .3)}-${f(w * .42)}-${f(h * .34)}-${f(w * .3)}-${f(h * .06)}c.4 ${f(h * .14)} ${f(w * .2)} ${f(h * .08)} ${f(w * .3)} ${f(h * .06)}zM${f(w / 2)} -1.4c${f(w * .1)}-${f(h * .3)} ${f(w * .42)}-${f(h * .34)} ${f(w * .3)}-${f(h * .06)}c-.4 ${f(h * .14)}-${f(w * .2)} ${f(h * .08)}-${f(w * .3)} ${f(h * .06)}z" fill="${rib}" stroke="#000" stroke-opacity=".2" stroke-width=".3"/></g>`;
  /* holly: two spiky leaves + three berries, centred on 0,0, rotated */
  const LEAF = 'M0 0C1.2-1.6 2.4-1 3-2.4C3.4-1.2 4.8-1.4 5.4-2.4C5.6-1 7-.8 7.8-1.6C7.6-.4 8.6.4 9.6.2C8.4 1.6 6 2 4.4 1.6C3 1.4 1.2 1.2 0 0Z';
  const holly = (x, y, rot, s) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${s || 1})"><path d="${LEAF}" fill="#1d7a45" stroke="#0b3a20" stroke-width=".35" transform="rotate(-28)"/><path d="${LEAF}" fill="#2a9156" stroke="#0b3a20" stroke-width=".35" transform="rotate(200) scale(1 -1)"/>
    <path d="M.6-.4L7.4-3.6" stroke="#0b3a20" stroke-width=".25" opacity=".6"/>${[[-.6, -.4], [1, .6], [-.2, 1.3]].map(([bx, by]) => `<circle cx="${bx}" cy="${by}" r="1.25" fill="${RED}" stroke="#5a0a12" stroke-width=".3"/><circle cx="${f(bx - .4)}" cy="${f(by - .4)}" r=".38" fill="#fff" opacity=".8"/>`).join('')}</g>`;
  /* a C9 light bulb hanging from a wire at (x,y), angle deg; glow element pulses (rest = lit) */
  const bulb = (x, y, deg, c, I, i) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})"><circle cy="5.4" r="6.2" fill="url(#${I}gw${c.slice(1)})"${st('--o1:.25;--o2:1', a('xa-fade', 1.1 + (i % 3) * .12, -(i % 3) * .55, 'ease-in-out', 'alternate'))}/>
    <rect x="-1.1" y="-.4" width="2.2" height="2.4" rx=".4" fill="#1a3b28"/><path d="M0 1.8C-2.1 2.6-2.4 5.2-1.4 7.2C-.9 8.2-.4 8.8 0 9.2C.4 8.8.9 8.2 1.4 7.2C2.4 5.2 2.1 2.6 0 1.8Z" fill="${c}"/><path d="M-.6 3C-1.2 3.8-1.3 5.4-.8 6.6" fill="none" stroke="#fff" stroke-width=".55" stroke-linecap="round" opacity=".8"/></g>`;
  const glowDefs = (I, cs) => cs.map(c => `<radialGradient id="${I}gw${c.slice(1)}"><stop offset="0" stop-color="${c}" stop-opacity=".85"/><stop offset=".35" stop-color="${c}" stop-opacity=".3"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
  /* catenary-ish wire between two hooks: point + angle at t */
  const sag = (x0, y0, x1, y1, h) => t => { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + h * 4 * t * (1 - t), dy = (y1 - y0) + h * 4 * (1 - 2 * t); return { x, y, deg: Math.atan2(dy, x1 - x0) * 57.3 }; };

  /* ===================== banners ===================== */
  /* Tree-light wire: two drooping wires of bulbs across a winter night, pines on a snowy hill, a soft neuralyzer flash every ~9 s
     (the bulbs blink white with it). Rest = all bulbs lit, flash off. */
  SC['noel-lights'] = { anim: true, d: { a: GOLD, b: RED, c: '#3fbf7f', g1: '#040814', g2: '#0d2a3a' }, f(p, R, I) {
    const CS = [p.b, p.a, p.c, '#4da3ff', '#ff8ad8'];
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}hl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eaf4ff"/><stop offset="1" stop-color="#9fb8d6"/></linearGradient>
      <radialGradient id="${I}fl" cx=".72" cy=".35" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#e8fbff" stop-opacity=".8"/><stop offset="1" stop-color="#bfefff" stop-opacity="0"/></radialGradient>${glowDefs(I, CS)}</defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 40, 400, 60, { tw: .15 })}
      ${snowLayer(R, 34, .3, .7, 22, .55)}
      <path d="M0 80Q70 66 150 74T300 70T400 76V100H0z" fill="url(#${I}hl)" opacity=".28"/>
      <path d="M0 88Q90 76 190 84T400 82V100H0z" fill="url(#${I}hl)" opacity=".9"/>`;
    /* pines on the hill (snow-capped) */
    [[176, 84, 13], [196, 82, 18], [222, 83, 11], [330, 80, 16], [352, 82, 22], [378, 81, 14], [258, 85, 8]].forEach(([x, y, h]) => {
      const w = h * .42; s += `<g transform="translate(${x} ${y})"><path d="M0 ${-h}L${f(w * .55)} ${f(-h * .55)}H${f(w * .3)}L${f(w)} 0H${f(-w)}L${f(-w * .3)} ${f(-h * .55)}H${f(-w * .55)}Z" fill="#0b2a2a"/><path d="M0 ${-h}L${f(w * .4)} ${f(-h * .67)}Q0 ${f(-h * .6)} ${f(-w * .4)} ${f(-h * .67)}Z" fill="#eaf4ff" opacity=".85"/><path d="M${f(-w * .55)} ${f(-h * .55)}Q0 ${f(-h * .42)} ${f(w * .55)} ${f(-h * .55)}" fill="none" stroke="#eaf4ff" stroke-width=".9" opacity=".6"/></g>`; });
    /* two wires of lights */
    const wires = [[sag(-12, 6, 132, 8, 15), 7], [sag(132, 8, 270, 4, 17), 7], [sag(270, 4, 412, 9, 14), 7], [sag(150, 0, 412, 40, 9), 9]];
    let k = 0;
    wires.forEach(([W, n], wi) => { let d = ''; for (let i = 0; i <= 24; i++) { const q = W(i / 24); d += (i ? 'L' : 'M') + f(q.x) + ' ' + f(q.y); }
      s += `<path d="${d}" fill="none" stroke="#10241a" stroke-width="1.1"/><path d="${d}" fill="none" stroke="#3b5a45" stroke-width=".35" opacity=".8"/>`;
      if (wi === 3) return;
      for (let i = 1; i < n; i++) { const q = W(i / n); s += bulb(q.x, q.y, q.deg * .35, CS[k % CS.length], I, k); k++; } });
    { const W = wires[3][0]; for (let i = 1; i < 9; i++) { const q = W(i / 9); s += bulb(q.x, q.y, q.deg * .5, CS[(k + 2) % CS.length], I, k); k++; } }
    /* hooks + a pine bough in the top corners */
    [[-4, -2, 0], [404, -2, 180]].forEach(([x, y, r]) => { s += `<g transform="translate(${x} ${y}) rotate(${r}) scale(1 ${r ? -1 : 1})">${Array.from({ length: 16 }, (_, i) => { const t = i / 15, bx = t * 46, by = 4 + t * 7; return `<path d="M${f(bx)} ${f(by)}l${f(-3 + R() * 2)} ${f(6 + R() * 3)}M${f(bx)} ${f(by)}l${f(4 + R() * 2)} ${f(5 + R() * 3)}" stroke="${i % 2 ? PINE : PINE2}" stroke-width="1.3" stroke-linecap="round"/>`; }).join('')}<path d="M0 3Q24 6 46 11" stroke="#3b2a1a" stroke-width="1.4" fill="none"/>${holly(38, 12, 20, .9)}</g>`; });
    /* the neuralyzer: a soft radial flash, the bulbs go white with it (rest: off) */
    s += `<rect width="400" height="100" fill="url(#${I}fl)" opacity="0"${st('', a('xa-flash', 9, -4))}/>`;
    s += snowLayer(R, 16, .6, 1.3, 13, .9, .35);
    return s;
  } };

  /* Rooftops on Christmas Eve: moon, stars, a row of snowy roofs with warm windows and garlands, a chimney smoking, a tiny tree on the
     agency HQ roof, and Agent Santa's black car on runners crossing the sky (rest: in front of the moon). */
  SC['noel-rooftops'] = { anim: true, d: { a: GOLD, b: '#16203a', c: RED, g1: '#050818', g2: '#1f3466' }, f(p, R, I) {
    const mx = 318, my = 30;
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <radialGradient id="${I}mn" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#fffbe9"/><stop offset=".7" stop-color="#f1e6c4"/><stop offset="1" stop-color="#d9c99a"/></radialGradient>
      <radialGradient id="${I}mh"><stop offset="0" stop-color="#fff6d6" stop-opacity=".45"/><stop offset=".5" stop-color="#bcd2ff" stop-opacity=".12"/><stop offset="1" stop-color="#bcd2ff" stop-opacity="0"/></radialGradient>
      <linearGradient id="${I}wl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a6"/><stop offset="1" stop-color="#ffab4a"/></linearGradient>
      <radialGradient id="${I}wg"><stop offset="0" stop-color="#ffc768" stop-opacity=".55"/><stop offset="1" stop-color="#ffc768" stop-opacity="0"/></radialGradient>${glowDefs(I, [RED, GOLD, '#3fbf7f', '#4da3ff'])}</defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>${stars(R, 70, 400, 62, { tw: .18 })}
      <circle cx="${mx}" cy="${my}" r="46" fill="url(#${I}mh)"/><circle cx="${mx}" cy="${my}" r="21" fill="url(#${I}mn)"/>
      <g fill="#c9b98c" opacity=".45"><circle cx="${mx - 7}" cy="${my - 5}" r="3.4"/><circle cx="${mx + 6}" cy="${my + 6}" r="4.4"/><circle cx="${mx + 8}" cy="${my - 8}" r="2"/><circle cx="${mx - 9}" cy="${my + 8}" r="1.6"/></g>
      ${snowLayer(R, 30, .25, .6, 26, .5)}`;
    /* Agent Santa's car crossing the sky (silhouette + red nose + rocket glow), resting in front of the moon */
    s += `<g transform="translate(${mx - 2} ${my + 3})"><g${st('--x0:-380px;--x1:140px', a('xa-cross', 17, -9.4))}><g${st('--dy:-2.2px', a('xa-bob', 1.6, 0, 'ease-in-out'))}><g transform="scale(.62)">${carSil(I)}</g></g></g></g>`;
    /* far roofs */
    s += `<path d="M0 64h22l8-7 8 7h18v-6h14l10-9 10 9h12v4h22l6-6 6 6h30v-8h16l9-7 9 7h20v5h26l7-8 7 8h30l12-10 12 10h20v-4h16l10-8 10 8h18V100H0z" fill="#101a33"/>
      <path d="M0 64h22l8-7 8 7h18M70 58l10-9 10 9M138 64l6-6 6 6M180 58l9-7 9 7M234 63l7-8 7 8M278 63l12-10 12 10M338 59l10-8 10 8" fill="none" stroke="#dfeaf8" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>`;
    [[32, 66], [84, 60], [196, 62], [292, 64], [350, 62], [120, 66], [252, 66]].forEach(([x, y], i) => { s += `<rect x="${x}" y="${y}" width="2.4" height="3" fill="#ffd98a" opacity="${i % 3 ? .55 : .8}"${i % 2 ? st('--o1:.25;--o2:.85', a('xa-fade', 3 + i * .7, -i, 'ease-in-out', 'alternate')) : ''}/>`; });
    /* near roofs: three houses + the agency HQ with a tree on its roof */
    const house = (x, w, h, roof, ch) => { const y = 100 - h; let o = `<path d="M${x} ${y}L${x + w / 2} ${y - roof}L${x + w} ${y}V100H${x}Z" fill="#0b1226"/>`;
      if (ch) o += `<rect x="${x + w * .68}" y="${y - roof * .78}" width="7" height="${f(roof * .6)}" fill="#171f38"/><rect x="${x + w * .68 - 1}" y="${f(y - roof * .78 - 2.6)}" width="9" height="3" rx="1.2" fill="${SNOW}"/>`;
      o += `<path d="M${x - 1.5} ${y + 1}L${x + w / 2} ${f(y - roof - 1.4)}L${x + w + 1.5} ${y + 1}" fill="none" stroke="${SNOW}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><path d="M${x + 3} ${y + 1.4}q4 3.4 8 0t8 0" fill="none" stroke="${SNOW}" stroke-width="1" opacity=".7"/>`;
      return o; };
    s += house(150, 46, 22, 14, 1) + house(206, 40, 18, 12, 0) + house(352, 52, 24, 15, 1);
    /* smoke from the first chimney */
    s += [0, 1, 2].map(i => `<circle cx="${f(150 + 46 * .68 + 3.5)}" cy="${f(100 - 22 - 14 * .78 - 6)}" r="${2.4 + i}" fill="#cfd8e8" opacity=".25"${st('--y1:2px;--y2:-14px', a('xa-steam', 3.6, -i * 1.2, 'ease-out'))}/>`).join('');
    /* windows with a warm glow and garland on house 1 */
    [[160, 84], [176, 84], [214, 86], [226, 86], [364, 82], [382, 82]].forEach(([x, y]) => { s += `<circle cx="${x + 3}" cy="${y + 4}" r="9" fill="url(#${I}wg)"/><rect x="${x}" y="${y}" width="6" height="8" rx=".6" fill="url(#${I}wl)"/><path d="M${x + 3} ${y}v8M${x} ${y + 4}h6" stroke="#3a2a14" stroke-width=".6"/><rect x="${x - .6}" y="${y + 7.6}" width="7.2" height="1.4" rx=".6" fill="${SNOW}"/>`; });
    const G = sag(150, 79, 196, 79, 4); for (let i = 1; i < 8; i++) { const q = G(i / 8), c = [RED, GOLD, '#3fbf7f', '#4da3ff'][i % 4]; s += `<circle cx="${f(q.x)}" cy="${f(q.y + 1)}" r="3" fill="url(#${I}gw${c.slice(1)})"${st('--o1:.3;--o2:1', a('xa-fade', .9, -(i % 2) * .45, 'ease-in-out', 'alternate'))}/><circle cx="${f(q.x)}" cy="${f(q.y + 1)}" r=".9" fill="${c}"/>`; }
    s += `<path d="${Array.from({ length: 9 }, (_, i) => { const q = G(i / 8); return (i ? 'L' : 'M') + f(q.x) + ' ' + f(q.y); }).join('')}" fill="none" stroke="#10241a" stroke-width=".5"/>`;
    /* agency HQ: flat roof with a dish under snow and a little lit tree; a wreath on the door */
    s += `<path d="M252 72h62v28h-62z" fill="#0d1530"/><rect x="250" y="70" width="66" height="3.2" rx="1.4" fill="${SNOW}"/>
      <g fill="#ffd98a">${[258, 270, 282, 294, 304].map((x, i) => `<rect x="${x}" y="78" width="5" height="6" opacity="${i === 2 ? .95 : .55}"/>`).join('')}</g>
      <rect x="278" y="88" width="10" height="12" fill="#1c2747"/>${holly(283, 87, 0, .5)}<circle cx="283" cy="91.6" r="3.2" fill="none" stroke="#1d7a45" stroke-width="1.5"/><circle cx="283" cy="94.6" r=".9" fill="${RED}"/>
      <g transform="translate(262 70)"><path d="M0 0l-3-5M0 0l3-5" stroke="#5d6672" stroke-width=".8"/><path d="M-6-9Q0 -1 6-9Z" fill="#cfd4db" stroke="#5d6672" stroke-width=".5"/><path d="M-6.4-9.4Q0-11.6 6.4-9.4" fill="none" stroke="${SNOW}" stroke-width="1.4" stroke-linecap="round"/></g>
      <g transform="translate(302 70)"><path d="M0-15L5-5H3L7 0H-7L-3-5H-5Z" fill="${PINE}"/><path d="M0-15L3-9Q0-8-3-9Z" fill="${SNOW}" opacity=".85"/>${flare(0, -16, 2.2, GOLD, a('xa-sc', 1.3, 0, 'ease-in-out', 'alternate'))}${[[-2, -7, RED], [2, -5, GOLD], [-3.6, -2, '#4da3ff'], [3.4, -1.6, RED], [0, -3, '#3fbf7f']].map(([x, y, c], i) => `<circle cx="${x}" cy="${y}" r=".8" fill="${c}"${i % 2 ? st('--o:.2', a('xa-blink', .9, -i * .3, 'steps(1)')) : ''}/>`).join('')}</g>`;
    /* ground snow */
    s += `<path d="M0 98Q100 94 200 97T400 96V100H0z" fill="${SNOW}" opacity=".9"/>`;
    s += snowLayer(R, 18, .6, 1.25, 12, .9, .3);
    return s;
  } };
  /* Agent Santa's car (side view, facing right, ~80×30 around 0,0): black agency sedan on gold sleigh runners, antlers on the roof,
     gift sack on the rack, red nose lamp, rocket booster. Used as a silhouette in the banner and in colour as the companion. */
  function carArt(I, lit) {
    return `<defs><linearGradient id="${I}cb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4250"/><stop offset=".35" stop-color="#141821"/><stop offset="1" stop-color="#07090d"/></linearGradient>
      <linearGradient id="${I}cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="#9a6a14"/></linearGradient>
      <linearGradient id="${I}cw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fc4e8"/><stop offset=".5" stop-color="#2a3a52"/><stop offset="1" stop-color="#0e1522"/></linearGradient>
      <radialGradient id="${I}cn"><stop offset="0" stop-color="#ff6b6b" stop-opacity=".9"/><stop offset="1" stop-color="#ff2a2a" stop-opacity="0"/></radialGradient>
      <linearGradient id="${I}cf" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff4c9"/><stop offset=".4" stop-color="#ffb347"/><stop offset="1" stop-color="#ff5a2a" stop-opacity="0"/></linearGradient>
      <linearGradient id="${I}cs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0434f"/><stop offset="1" stop-color="${RED2}"/></linearGradient></defs>
      <g transform="translate(-40 -16)">
      <g${st('--s1:.55;--s2:1.1;transform-origin:100% 50%', a('xa-sx', .14, 0, 'ease-in-out', 'alternate'))}><path d="M4 18Q-10 19.5-16 20Q-10 20.5 4 22Z" fill="url(#${I}cf)"/></g>
      <rect x="2" y="16.4" width="5" height="7" rx="1.4" fill="#5d6672" stroke="#2b323b" stroke-width=".4"/><rect x="1" y="17.2" width="1.6" height="5.4" rx=".6" fill="#2b323b"/>
      <path d="M24 9.6l4.4-4.4M24.6 7.4l-2.4-2.4M27 6.6l0-3M58 9.6l-4.4-4.4M57.4 7.4l2.4-2.4M55 6.6l0-3" stroke="#8a5a2a" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M33 9.4h16" stroke="#6b737d" stroke-width="1"/><path d="M35 9.4c-1-5 2-7.6 6-7.6s7 2.6 6 7.6z" fill="url(#${I}cs)"/><path d="M38.6 2.6q2.4 1.6 4.8 0" fill="none" stroke="${GOLD}" stroke-width="1"/><path d="M38 4.6c1.2.8 3.6.8 6 0" fill="none" stroke="#5a0a12" stroke-width=".5" opacity=".6"/>
      <path d="M8 22V17.4Q9 15.6 14 15.2L22 14.6L28.4 9.6Q30 8.6 33 8.6H50Q53 8.6 55 10L61.6 14.6L72 15.8Q77.6 16.6 78 19.4V22.6Q78 24 76.6 24H9.4Q8 24 8 22Z" fill="url(#${I}cb)" stroke="#000" stroke-width=".5"/>
      <path d="M24.4 14.6L29.6 10.4Q30.6 9.8 32 9.8H40V14.6ZM42 14.6V9.8H49.6Q51.4 9.8 52.8 10.8L58.6 14.6Z" fill="url(#${I}cw)"/>
      <path d="M44 14.4c-.4-1.8.6-3.2 2.4-3.2s2.6 1.4 2.2 3.2z" fill="#f2c9a5"/><path d="M43.8 12.4c.2-2.6 1.8-3.6 3.2-3.4 1.6.2 2.6 1.6 4.4 1.4l-.8 1.6c-.6.4-1.2.4-1.8.4z" fill="${RED}"/><circle cx="51.6" cy="10.6" r=".9" fill="#fff"/><path d="M44 11.8h4.6" stroke="#fff" stroke-width="1" stroke-linecap="round"/><path d="M45.6 12.8h2.4" stroke="#05070a" stroke-width=".9" stroke-linecap="round"/>
      <path d="M10 18.6H76" stroke="${GOLD}" stroke-width=".5" opacity=".85"/><path d="M40.6 15v8.6" stroke="#000" stroke-width=".45" opacity=".7"/><rect x="34" y="16.6" width="3" height=".8" rx=".4" fill="#9aa4b2"/><rect x="52" y="16.6" width="3" height=".8" rx=".4" fill="#9aa4b2"/>
      <circle cx="78.6" cy="18.4" r="${lit ? 5.4 : 3}" fill="url(#${I}cn)"${lit ? st('--o1:.45;--o2:1', a('xa-fade', .8, 0, 'ease-in-out', 'alternate')) : ''}/><circle cx="78.2" cy="18.4" r="1.7" fill="#ff3a3a" stroke="#7a0c0c" stroke-width=".4"/><circle cx="77.7" cy="17.8" r=".5" fill="#fff"/>
      <path d="M14 24v3.4M30 24v3.4M56 24v3.4M70 24v3.4" stroke="url(#${I}cg)" stroke-width="1.3"/><path d="M8 28.2H74Q80 28.2 81 24.2" fill="none" stroke="url(#${I}cg)" stroke-width="1.8" stroke-linecap="round"/><path d="M8 28.2Q5 28.2 5 26" fill="none" stroke="url(#${I}cg)" stroke-width="1.8" stroke-linecap="round"/></g>`;
  }
  /* banner silhouette: the same car, dark, with only the nose lamp and the booster lit */
  const carSil = I => `<g fill="#05070c"><path d="M-36 6V1.4Q-35 -.4-30 -.8L-22-1.4L-15.6-6.4Q-14-7.4-11-7.4H6Q9-7.4 11-6L17.6-1.4L28-.2Q33.6.6 34 3.4V6.6Q34 8-32.6 8Z"/><path d="M-11-7.4c-1-5 2-7.6 6-7.6s7 2.6 6 7.6z"/></g>
    <path d="M-16-6.4l4.4-4.4M-15.4-8.6l-2.4-2.4M18-6.4l-4.4-4.4M17.4-8.6l2.4-2.4" stroke="#05070c" stroke-width="1.5" stroke-linecap="round"/><path d="M-32 12.2H30Q36 12.2 37 8.2M-30 8v4M-14 8v4M12 8v4M26 8v4" fill="none" stroke="#05070c" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="34.6" cy="2.4" r="3.6" fill="#ff3a3a" opacity=".35"/><circle cx="34.4" cy="2.4" r="1.5" fill="#ff4a4a"/><path d="M-36 2Q-48 3.4-54 4Q-48 4.6-36 6Z" fill="#ffb347" opacity=".8"/>
    <g fill="#05070c"><path d="M-62 4c-4 0-6-2-6-4l3-1 2-5h3l1 4 6-2c4-1 6 0 7 1l3-4 1 1-1 5c2 1 2 3 1 4l-4 1 1 6h-2l-2-5h-6l-2 5h-2l1-6z"/><path d="M-50-7l2-4M-48-9l3-1" stroke="#05070c" stroke-width="1" fill="none"/></g>
    <path d="M-44 0L-36 2" stroke="#05070c" stroke-width=".6"/><circle cx="-43.4" cy="-3.6" r=".9" fill="#ff3a3a"/>`;

  /* ===================== frames ===================== */
  /* 'wreath': pine needles all around (3 greens, one path each), a snow dusting on the top half, holly clusters, a string of
     fairy lights that twinkle, a red velvet bow at the bottom. Round + square via perim(). */
  FK.push('wreath');
  EXT.frame.wreath = (sh, c1, c2, I) => {
    const P = perim(sh, 48.6), R = rng(hash('wreath' + sh)), G = ['#0e3a26', '#1f6b45', '#2e8a58'], D = ['', '', ''];
    for (let i = 0; i < 150; i++) { const t = i / 150, q = P(t), tx = -q.ny, ty = q.nx;
      for (let j = 0; j < 3; j++) { const o = rr(R, -4.6, 4.6), L = rr(R, 3.4, 6.2), sp = rr(R, -.9, .9), x0 = q.x + q.nx * o, y0 = q.y + q.ny * o;
        D[(i + j) % 3] += `M${f(x0)} ${f(y0)}l${f((tx + q.nx * sp) * L)} ${f((ty + q.ny * sp) * L)}`; } }
    let s = ring(sh, 48.6, `stroke="#0a2a1b" stroke-width="10.5"`) + D.map((d, i) => `<path d="${d}" stroke="${G[i]}" stroke-width="${[1.5, 1.2, .9][i]}" stroke-linecap="round" fill="none"/>`).join('');
    /* snow on the upper half (outer side) */
    for (let i = 0; i < 46; i++) { const t = (i / 46 + .75) % 1, q = P(t); if (q.y > 44) continue; const o = rr(R, 1, 5);
      s += `<circle cx="${f(q.x + q.nx * o)}" cy="${f(q.y + q.ny * o - .6)}" r="${f(rr(R, .9, 2))}" fill="${SNOW}" opacity="${f(rr(R, .7, .95))}"/>`; }
    /* pine cones + holly */
    [.15, .36, .64, .85].forEach((t, i) => { const q = P(t), ang = Math.atan2(q.ny, q.nx) * 57.3 + 90;
      s += `<ellipse cx="${f(q.x + q.nx * 2)}" cy="${f(q.y + q.ny * 2)}" rx="2.2" ry="3.4" fill="#6b4220" stroke="#3a220e" stroke-width=".5" transform="rotate(${f(ang + 40)} ${f(q.x + q.nx * 2)} ${f(q.y + q.ny * 2)})"/>` + holly(q.x - q.nx * 1, q.y - q.ny * 1, ang + (i % 2 ? 170 : -10), 1.15); });
    /* fairy lights: a wire wound around, bulbs alternately outside / inside */
    let wd = ''; const LC = [GOLD, '#fff1c9', c2 || RED];
    for (let i = 0; i <= 160; i++) { const q = P(i / 160), w = 3.8 * Math.sin(i / 160 * Math.PI * 2 * 11); wd += (i ? 'L' : 'M') + f(q.x + q.nx * w) + ' ' + f(q.y + q.ny * w); }
    s += `<path d="${wd}" fill="none" stroke="#2b2416" stroke-width=".45" opacity=".8"/>`;
    for (let i = 0; i < 22; i++) { const tt = (i + .25) / 22, q = P(tt), w = 3.8 * Math.sin(tt * Math.PI * 2 * 11), x = q.x + q.nx * w, y = q.y + q.ny * w, c = LC[i % 3];
      s += `<g${i % 2 ? st('--o:.25', a('xa-blink', 1.3 + (i % 4) * .35, -i * .27, 'ease-in-out')) : ''}><circle cx="${f(x)}" cy="${f(y)}" r="3.6" fill="url(#${I}lg${i % 3})"/><circle cx="${f(x)}" cy="${f(y)}" r="1.15" fill="${c}"/><circle cx="${f(x - .35)}" cy="${f(y - .35)}" r=".4" fill="#fff"/></g>`; }
    /* the bow (bottom centre) */
    const b = P(.5), bx = f(b.x), by = f(b.y + 1.5);
    s += `<g transform="translate(${bx} ${by})"><path d="M-1 1L-7 13L-3.6 12.4L-2 15ZM1 1L7 13L3.6 12.4L2 15Z" fill="url(#${I}bw)" stroke="#5a0a12" stroke-width=".5"/>
      <path d="M0 0C-4-6-14-7-14-1S-4 3 0 0ZM0 0C4-6 14-7 14-1S4 3 0 0Z" fill="url(#${I}bw)" stroke="#5a0a12" stroke-width=".6"/><path d="M-2.4-1.2C-5-3.6-9.6-4.2-11-1.6M2.4-1.2C5-3.6 9.6-4.2 11-1.6" fill="none" stroke="#ff9aa2" stroke-width=".7" opacity=".6"/>
      <rect x="-3" y="-2.6" width="6" height="5.4" rx="1.6" fill="${RED}" stroke="#5a0a12" stroke-width=".6"/><path d="M-1.6-1.6h2" stroke="#ffb3b9" stroke-width=".7" stroke-linecap="round"/></g>`;
    const defs = `<linearGradient id="${I}bw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a66"/><stop offset=".5" stop-color="${RED}"/><stop offset="1" stop-color="${RED2}"/></linearGradient>`
      + LC.map((c, i) => `<radialGradient id="${I}lg${i}"><stop offset="0" stop-color="${c}" stop-opacity=".9"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
    return { s, defs };
  };
  /* decor 'santa': Agent Santa's hat worn on the portrait, the pompom swings; a small gold agency pin on the brim */
  DECOR.push('santa');
  EXT.decor.santa = (r, I) => ({ defs: `<linearGradient id="${I}ht" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a66"/><stop offset=".55" stop-color="${RED}"/><stop offset="1" stop-color="${RED2}"/></linearGradient>
      <radialGradient id="${I}pm" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9e4ef"/></radialGradient>`,
    s: `<g transform="rotate(-14 50 4)"><path d="M26 6C27-12 40-24 56-24C68-24 78-18 84-6L88 4L72 2Z" fill="url(#${I}ht)" stroke="#5a0a12" stroke-width=".8"/>
      <path d="M38-14Q50-20 62-18" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2" stroke-linecap="round"/>
      <g${st('--r1:-10deg;--r2:12deg;transform-origin:84px -6px', a('xa-sway', 1.5, 0, 'ease-in-out', 'alternate'))}><path d="M84-6Q93 0 94 10" fill="none" stroke="${RED}" stroke-width="6.5" stroke-linecap="round"/><circle cx="94" cy="13" r="6.4" fill="url(#${I}pm)" stroke="#b8c6d6" stroke-width=".6"/><circle cx="92" cy="11" r="1.6" fill="#fff"/></g>
      <path d="M22 9C22 3 26 1 30 2C33 -1 38 1 40 1C43 -1 47 0 50 0C53 -1 57 0 60 1C63 -1 67 1 70 1C73 0 78 2 78 6C80 8 79 12 76 13C70 15 60 14 50 14C40 14 30 15 25 13C22 12 21 11 22 9Z" fill="url(#${I}pm)" stroke="#b8c6d6" stroke-width=".7"/>
      <circle cx="68" cy="7.6" r="2.6" fill="${GOLD}" stroke="#8a5a12" stroke-width=".6"/><path d="M66.6 7.6h2.8" stroke="#8a5a12" stroke-width=".7"/></g>` });

  /* ===================== companions (48×48) ===================== */
  Object.assign(COMP, {
    /* classified gift: black box, red velvet ribbon, the lid hops and two eyes peek out */
    gift: (c, I) => `<defs><linearGradient id="${I}gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b323c"/><stop offset="1" stop-color="#0b0e13"/></linearGradient><linearGradient id="${I}gr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${RED2}"/><stop offset=".5" stop-color="#ff4a58"/><stop offset="1" stop-color="${RED2}"/></linearGradient></defs>
      <ellipse cx="24" cy="45" rx="12" ry="2" fill="#000" opacity=".3"/>
      <rect x="12" y="24" width="24" height="19" rx="1.6" fill="url(#${I}gb)" stroke="#3b434d" stroke-width=".6"/><rect x="21.6" y="24" width="4.8" height="19" fill="url(#${I}gr)"/>
      <g transform="rotate(-8 22 36)"><rect x="13.6" y="33.4" width="7.6" height="4.6" rx=".6" fill="#f1ece0"/><text x="17.4" y="36.9" font-size="2.3" font-family="monospace" font-weight="900" text-anchor="middle" fill="${RED}">TOP</text></g>
      <rect x="27.6" y="27" width="6" height="1.2" rx=".6" fill="${c}" opacity=".85"${st('--o:.2', a('xa-blink', 1.2, 0, 'steps(1)'))}/>
      <g${st('--s1:1;--s2:.1', a('xa-blinkeye', 3.4, 0))}><ellipse cx="20" cy="22.4" rx="1.5" ry="1.8" fill="#fff"/><ellipse cx="28" cy="22.4" rx="1.5" ry="1.8" fill="#fff"/><circle cx="20.4" cy="22.8" r=".8" fill="#05070a"/><circle cx="28.4" cy="22.8" r=".8" fill="#05070a"/></g>
      <g${st('--dy:-4px', a('xa-bob', 1.5, 0, 'ease-in-out'))}><rect x="10.4" y="18" width="27.2" height="6.4" rx="1.4" fill="url(#${I}gb)" stroke="#3b434d" stroke-width=".6"/><rect x="21.6" y="18" width="4.8" height="6.4" fill="url(#${I}gr)"/><path d="M12 19.2h24" stroke="#fff" stroke-opacity=".18"/>
        <path d="M24 18C21 12 14 11 15 15.4S22 18 24 18ZM24 18C27 12 34 11 33 15.4S26 18 24 18Z" fill="url(#${I}gr)" stroke="#5a0a12" stroke-width=".5"/><circle cx="24" cy="17.4" r="2" fill="${RED}" stroke="#5a0a12" stroke-width=".5"/></g>`,
    /* a little tree in black shades: snow on the tiers, blinking lights, baubles, a star that pulses */
    tree: (c, I) => `<defs>${bGrad(I + 'b1', RED, '#5a0a12')}${bGrad(I + 'b2', GOLD, '#8a5a12')}<linearGradient id="${I}tr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3aa56a"/><stop offset="1" stop-color="#0e3a26"/></linearGradient></defs>
      <ellipse cx="24" cy="45" rx="10" ry="1.8" fill="#000" opacity=".3"/>
      <path d="M17 38h14l-2 7h-10z" fill="#8a2a1a" stroke="#4a140a" stroke-width=".5"/><rect x="16" y="37" width="16" height="2.4" rx=".8" fill="${GOLD}"/>
      <g${st('--r1:-3deg;--r2:3deg;transform-origin:50% 90%', a('xa-sway', 2.2, 0, 'ease-in-out', 'alternate'))}>
      <path d="M24 6L33 18H29L36 28H31L39 37H9L17 28H12L19 18H15Z" fill="url(#${I}tr)" stroke="#0b2a1b" stroke-width=".6" stroke-linejoin="round"/>
      <path d="M15 18Q24 21 33 18M12 28Q24 31.5 36 28M9 37Q24 40 39 37" fill="none" stroke="${SNOW}" stroke-width="1.5" stroke-linecap="round" opacity=".9"/>
      <rect x="15.6" y="22.2" width="16.8" height="3.6" rx="1.8" fill="#05070a"/><path d="M15.6 23.2h16.8" stroke="#05070a" stroke-width="1.2"/><rect x="16.6" y="22.8" width="5.4" height="1" rx=".5" fill="#fff" opacity=".35"/><path d="M21.6 31q2.4 1.6 4.8 0" fill="none" stroke="#0b2a1b" stroke-width=".9" stroke-linecap="round"/>
      ${bauble(14.4, 33.6, 1.8, I + 'b1')}${bauble(34, 33.2, 1.8, I + 'b2')}${bauble(29.4, 15.6, 1.4, I + 'b1')}
      ${[[19, 14, GOLD], [26, 19.6, '#4da3ff'], [18, 30, RED], [30, 29.6, GOLD], [24, 34.6, c], [12.6, 36, '#4da3ff'], [35.4, 36.2, RED]].map(([x, y, cc], i) => `<circle cx="${x}" cy="${y}" r="1" fill="${cc}"${st('--o:.2', a('xa-blink', .9 + (i % 3) * .25, -i * .3, 'steps(1)'))}/>`).join('')}
      <g transform="translate(24 5.6)"><g${st('--s1:.8;--s2:1.15', a('xa-sc', 1.2, 0, 'ease-in-out', 'alternate'))}><circle r="4.2" fill="${GOLD}" opacity=".25"/><path d="M0-4L1.2-1.2L4.2-1.2L1.8.7L2.7 3.6L0 1.9L-2.7 3.6L-1.8.7L-4.2-1.2L-1.2-1.2Z" fill="${GOLD}" stroke="#8a5a12" stroke-width=".4"/></g></g></g>`,
    /* Agent Santa: black suit, white beard, black shades, red hat; the neuralyzer flashes now and then */
    santa: (c, I) => `<defs><linearGradient id="${I}su" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b323c"/><stop offset="1" stop-color="#0b0e13"/></linearGradient><linearGradient id="${I}ht" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a66"/><stop offset="1" stop-color="${RED2}"/></linearGradient>
      <linearGradient id="${I}ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".5" stop-color="#7f8a97"/><stop offset="1" stop-color="#d5dbe2"/></linearGradient><radialGradient id="${I}fl"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="24" cy="46" rx="10" ry="1.6" fill="#000" opacity=".3"/>
      <path d="M17.6 44.6h5v-4h-4.4zM25.4 44.6h5l-.6-4h-4.4z" fill="#05070a"/>
      <path d="M14 40Q13 29 18 27H30Q35 29 34 40Q24 42.6 14 40Z" fill="url(#${I}su)" stroke="#3b434d" stroke-width=".5"/><path d="M21 27L24 33L27 27Z" fill="#f4f7fa"/><path d="M23.3 28.6h1.4l.5 6-1.2 1.4-1.2-1.4z" fill="#05070a"/><path d="M20.6 27.6L23 34M27.4 27.6L25 34" stroke="#05070a" stroke-width=".7"/>
      <path d="M15 31Q11 33 12 37" fill="none" stroke="#141821" stroke-width="3.2" stroke-linecap="round"/><circle cx="12.2" cy="37.6" r="1.8" fill="#f4f7fa"/>
      <g${st('--r1:-8deg;--r2:6deg;transform-origin:33px 31px', a('xa-sway', 2.4, 0, 'ease-in-out', 'alternate'))}><path d="M33 31Q38 28 38 23" fill="none" stroke="#141821" stroke-width="3.2" stroke-linecap="round"/><circle cx="38" cy="22.4" r="1.8" fill="#f4f7fa"/>
        <g transform="rotate(-18 38 18)"><rect x="36.8" y="12" width="2.6" height="10" rx="1.2" fill="url(#${I}ch)" stroke="#3b434d" stroke-width=".3"/><circle cx="38.1" cy="12.6" r="1" fill="#0a1a20" stroke="#cfe8ef" stroke-width=".3"/></g>
        <circle cx="36.6" cy="12" r="9" fill="url(#${I}fl)" opacity="0"${st('--s0:.2;--s:1.7;--o:1', a('xa-pop', 5.5, -4.8, 'ease-out'))}/></g>
      <circle cx="24" cy="18.6" r="8" fill="#f2c9a5"/><circle cx="18.6" cy="20.4" r="1.6" fill="#f08a8a" opacity=".5"/><circle cx="29.4" cy="20.4" r="1.6" fill="#f08a8a" opacity=".5"/>
      <path d="M15.6 20Q15 28.6 20 30.6Q24 32.6 28 30.6Q33 28.6 32.4 20Q30 24 24 24.4Q18 24 15.6 20Z" fill="#f4f7fa" stroke="#c9d4e0" stroke-width=".5"/><path d="M19 22.4Q21.6 21 24 22.6Q26.4 21 29 22.4Q27 24.4 24 23.4Q21 24.4 19 22.4Z" fill="#fff" stroke="#c9d4e0" stroke-width=".4"/>
      <rect x="17.4" y="16.6" width="13.2" height="3.4" rx="1.6" fill="#05070a"/><path d="M17 17.2h14" stroke="#05070a" stroke-width="1"/><rect x="18.4" y="17.2" width="3.6" height=".8" rx=".4" fill="#fff" opacity=".4"/>
      <path d="M15.4 14.4C15.4 6 20 2.6 26 3.4C31 4 34 8 35.6 11.6L37.4 15.6L32.6 13Z" fill="url(#${I}ht)" stroke="#5a0a12" stroke-width=".5"/>
      <g${st('--r1:-12deg;--r2:10deg;transform-origin:35.6px 11.6px', a('xa-sway', 1.4, 0, 'ease-in-out', 'alternate'))}><circle cx="38.6" cy="16.4" r="2.6" fill="#fff" stroke="#c9d4e0" stroke-width=".4"/></g>
      <path d="M14.4 14.6Q14 11.6 17 12Q24 10.6 31 12Q34 11.6 33.6 14.6Q34 16.6 31.6 16.2Q24 15 16.4 16.2Q14 16.6 14.4 14.6Z" fill="#fff" stroke="#c9d4e0" stroke-width=".5"/>`,
    /* the agency's "sleigh": the car (facing right, centred), small enough for the 48 box */
    sleigh: (c, I) => `<g transform="translate(25 24) scale(.56)">${carArt(I, true)}</g>`
  });
  ['gift', 'tree', 'santa', 'sleigh'].forEach(k => { if (!COMP_K.includes(k)) COMP_K.push(k); });
  MOVE.gift = 'orbit'; MOVE.tree = 'orbit'; MOVE.santa = 'orbit'; MOVE.sleigh = 'page';
  EXT.flip.sleigh = 1;                                                   // turns around (mirrors) instead of flying backwards
  TRAIL.sleigh = { life: 1.2, K: 5, lines: [{ c: GOLD, w: 1.8, op: .75, dash: '.2 3.4', at: 'tail' }, { c: '#ffffff', w: .7, op: .4, at: 'tail' }] };

  /* ===================== stickers (64×64, die-cut) ===================== */
  STK['noel-gift'] = { o: 'M7 24c0-2 1-4 4-4h10c-5-6-3-14 4-14 3 0 6 3 7 7 1-4 4-7 7-7 7 0 9 8 4 14h10c3 0 4 2 4 4v32c0 3-2 4-4 4H11c-2 0-4-1-4-4z',
    art: (c, I) => `<defs><linearGradient id="${I}gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b323c"/><stop offset="1" stop-color="#0b0e13"/></linearGradient><linearGradient id="${I}gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a66"/><stop offset="1" stop-color="${RED2}"/></linearGradient></defs>
      <rect x="11" y="28" width="42" height="29" rx="2" fill="url(#${I}gb)"/><rect x="9" y="21" width="46" height="9" rx="2" fill="#20262f"/><rect x="28" y="21" width="8" height="36" fill="url(#${I}gr)"/>
      <path d="M32 21C27 11 16 9 18 16S29 21 32 21ZM32 21C37 11 48 9 46 16S35 21 32 21Z" fill="url(#${I}gr)" stroke="#5a0a12" stroke-width=".8"/><circle cx="32" cy="20" r="3" fill="${RED}" stroke="#5a0a12" stroke-width=".8"/>
      <g transform="rotate(-14 32 44)"><rect x="10" y="39" width="44" height="10" rx="1.6" fill="none" stroke="#ff4d5d" stroke-width="1.6"/><text x="32" y="46.2" font-size="6.3" font-family="monospace" font-weight="900" text-anchor="middle" fill="#ff4d5d" textLength="38" lengthAdjust="spacingAndGlyphs">CLASSIFIED</text></g>
      ${flake(52, 11, 4, '#fff', .7)}` };
  STK['noel-santa'] = { o: 'M32 3a29 29 0 1 1 0 58a29 29 0 1 1 0-58z',
    art: (c, I) => `<defs><linearGradient id="${I}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1b3a"/><stop offset="1" stop-color="#1f3466"/></linearGradient><linearGradient id="${I}ht" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a66"/><stop offset="1" stop-color="${RED2}"/></linearGradient></defs>
      <circle cx="32" cy="32" r="29" fill="url(#${I}bg)"/>${[[10, 22], [52, 18], [48, 40], [14, 44], [22, 12]].map(([x, y], i) => flake(x, y, i % 2 ? 2 : 2.8, '#fff', .5, ' opacity=".7"')).join('')}
      <path d="M14 60Q16 46 32 46Q48 46 50 60Z" fill="#141821"/><path d="M28 46L32 54L36 46Z" fill="#f4f7fa"/><path d="M31 48h2l.6 8h-3.2z" fill="#05070a"/>
      <circle cx="32" cy="32" r="13" fill="#f2c9a5"/><path d="M18 32Q17 47 26 50Q32 53 38 50Q47 47 46 32Q42 39 32 39Q22 39 18 32Z" fill="#f4f7fa" stroke="#c9d4e0" stroke-width=".7"/>
      <path d="M23 36Q27.6 33.6 32 36.4Q36.4 33.6 41 36Q37.6 39.4 32 37.8Q26.4 39.4 23 36Z" fill="#fff" stroke="#c9d4e0" stroke-width=".6"/><circle cx="23" cy="34" r="2.2" fill="#f08a8a" opacity=".45"/><circle cx="41" cy="34" r="2.2" fill="#f08a8a" opacity=".45"/>
      <rect x="20.6" y="26.6" width="22.8" height="5.6" rx="2.6" fill="#05070a"/><path d="M20 27.6h24" stroke="#05070a" stroke-width="1.6"/><rect x="22.6" y="27.6" width="6" height="1.4" rx=".7" fill="#fff" opacity=".45"/>
      <path d="M17 23C17 10 25 5 34 6C42 7 47 13 49 19L51 26L44 22Z" fill="url(#${I}ht)" stroke="#5a0a12" stroke-width=".7"/><circle cx="52" cy="27" r="4.2" fill="#fff" stroke="#c9d4e0" stroke-width=".6"/>
      <path d="M15.6 23.6Q15 19 19.6 19.6Q32 17.6 44.4 19.6Q49 19 48.4 23.6Q49 26.4 45 26Q32 24.4 19 26Q15 26.4 15.6 23.6Z" fill="#fff" stroke="#c9d4e0" stroke-width=".7"/>` };
  STK_K.push('noel-gift', 'noel-santa');

  /* ===================== profile effects ===================== */
  /* 'flakes': crystal snowflakes + soft flakes falling over the profile; 'drop': the supply drop (gifts under little parachutes,
     baubles, candy canes, stars, a few flakes). HTML <i> particles (composited transforms); Lite stops every other one (01). */
  const fxSvg = (vb, body) => `<svg viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
  const P_FLAKE = (c, w) => fxSvg('-10 -10 20 20', `<path d="${flakeD(8.4)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`);
  const P_DOT = c => fxSvg('-10 -10 20 20', `<circle r="5" fill="${c}" opacity=".9"/><circle r="9" fill="${c}" opacity=".18"/>`);
  FXK.push('flakes', 'drop');
  EXT.effect.flakes = (r, animate) => {
    const n = Math.round(num(r.count, 4, 22, 16)), c1 = col(r.c1, '#ffffff'), c2 = col(r.c2, '#bfe6ff'), R = rng(hash('flakes' + c1)); let s = '';
    for (let i = 0; i < n; i++) { const cr = i % 3 !== 2, sz = cr ? rr(R, 9, 17) : rr(R, 4, 7);
      s += `<i style="--x:${f(rr(R, 1, 96))}%;--y:${f(rr(R, 4, 88))}%;--s:${f(sz)}px;--d:${f(-rr(R, 0, 9))}s;--t:${f(rr(R, 6, 11))}s;--r:${Math.round(rr(R, 90, 260))}deg;--dx:${f(rr(R, -30, 30))}px">${cr ? P_FLAKE(i % 2 ? c1 : c2, i % 2 ? 1.5 : 1.2) : P_DOT(c1)}</i>`; }
    return `<span class="eco-fx k-flakes${animate ? ' an-fx eco-anim' : ''}" style="--c1:${c1};--c2:${c2}" aria-hidden="true">${s}</span>`;
  };
  const chute = (box, rib) => fxSvg('-12 -14 24 30', `<path d="M-11-3Q-11-13 0-13Q11-13 11-3Q8.2-5 5.5-3Q2.8-5 0-3Q-2.8-5-5.5-3Q-8.2-5-11-3Z" fill="#f4f7fa" stroke="#9aa4b2" stroke-width=".5"/><path d="M-5.5-3Q-4-10 0-13M5.5-3Q4-10 0-13" fill="none" stroke="#c9d1db" stroke-width=".5"/><path d="M-11-3L-4 6M11-3L4 6M-5.5-3L-2 6M5.5-3L2 6" stroke="#c9d1db" stroke-width=".4"/>
    <rect x="-5" y="6" width="10" height="8" rx=".6" fill="${box}"/><rect x="-1" y="6" width="2" height="8" fill="${rib}"/><rect x="-5.6" y="5" width="11.2" height="2.4" rx=".5" fill="${box}" stroke="#000" stroke-opacity=".25" stroke-width=".3"/><path d="M0 5C-1.6 2.6-4 2.6-3.4 4.2S-1 5 0 5ZM0 5C1.6 2.6 4 2.6 3.4 4.2S1 5 0 5Z" fill="${rib}"/>`);
  const P_BAUBLE = (c, dk, id) => fxSvg('-10 -12 20 22', `<defs>${bGrad(id, c, dk)}</defs><rect x="-2" y="-10" width="4" height="2.6" rx=".6" fill="#d9c27a"/><circle r="8" fill="url(#${id})"/><path d="M-8 0Q0 3 8 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/><ellipse cx="-3" cy="-3.4" rx="2" ry="1.2" fill="#fff" opacity=".75" transform="rotate(-35 -3 -3.4)"/>`);
  const P_CANE = fxSvg('-8 -12 16 24', `<path d="M3 11V-4A4.2 4.2 0 0 0-5.4-4" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M3 11V-4A4.2 4.2 0 0 0-5.4-4" fill="none" stroke="${RED}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="2 2.2"/>`);
  const P_STAR = fxSvg('-10 -10 20 20', `<circle r="9" fill="${GOLD}" opacity=".18"/><path d="M0-8L2.3-2.4L8.4-2.4L3.5 1.3L5.3 7.4L0 3.8L-5.3 7.4L-3.5 1.3L-8.4-2.4L-2.3-2.4Z" fill="${GOLD}" stroke="#8a5a12" stroke-width=".6"/>`);
  EXT.effect.drop = (r, animate) => {
    const n = Math.round(num(r.count, 6, 22, 16)), R = rng(hash('drop')), U0 = U(); let s = '';
    const kinds = ['chute', 'bauble', 'flake', 'cane', 'chute', 'star', 'bauble', 'flake'];
    const BX = [['#14181f', RED], [RED, GOLD], ['#1f6b45', '#f4f7fa']], BB = [[RED, '#5a0a12'], [GOLD, '#8a5a12'], ['#3fb6ff', '#0d3a66'], ['#3fbf7f', '#0e3a26']];
    for (let i = 0; i < n; i++) { const k = kinds[i % kinds.length], sz = { chute: rr(R, 20, 26), bauble: rr(R, 11, 15), flake: rr(R, 9, 13), cane: rr(R, 12, 15), star: rr(R, 10, 13) }[k];
      const art = k === 'chute' ? chute(...BX[i % 3]) : k === 'bauble' ? P_BAUBLE(...BB[i % 4], U0 + 'b' + i) : k === 'cane' ? P_CANE : k === 'star' ? P_STAR : P_FLAKE('#fff', 1.4);
      s += `<i class="${k === 'chute' ? 'pc' : ''}" style="--x:${f(rr(R, 2, 92))}%;--y:${f(rr(R, 2, 84))}%;--s:${f(sz)}px;--d:${f(-rr(R, 0, 10))}s;--t:${f(k === 'chute' ? rr(R, 9, 13) : rr(R, 5.5, 9))}s;--r:${Math.round(rr(R, -200, 200))}deg;--dx:${f(rr(R, -26, 26))}px">${art}</i>`; }
    return `<span class="eco-fx k-drop${animate ? ' an-fx eco-anim' : ''}" aria-hidden="true">${s}</span>`;
  };

  /* ===================== touch trail 'snow' (09 engine, canvas) ===================== */
  const FLK = [];                                                             // unit snowflake segments, cached
  for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; FLK.push([0, 0, Math.cos(t), Math.sin(t)]); [.5, .78].forEach((k, j) => [-.8, .8].forEach(da => { const L = j ? .2 : .3; FLK.push([Math.cos(t) * k, Math.sin(t) * k, Math.cos(t) * k + Math.cos(t + da) * L, Math.sin(t) * k + Math.sin(t + da) * L]); })); }
  EXT.trail.snow = {
    def: ['#bfe6ff', '#ffffff'],
    emit(p, prev, o) { const n = o.first ? 9 : Math.min(5, Math.floor(o.d / 9) + 1); if (!o.first && o.d < 4) return false;
      for (let i = 0; i < n; i++) { const R = o.R, k = R() < .38 ? 'c' : R() < .22 ? 'g' : 'd';
        o.add({ t: 'x', k, x: p.x + (R() - .5) * 14, y: p.y + (R() - .5) * 14, vx: (R() - .5) * 40 - o.dx * .4, vy: -10 - R() * 30, s: k === 'c' ? 4 + R() * 5 : k === 'g' ? 2 + R() * 2.4 : 1.2 + R() * 2, rot: R() * 6.3, vr: (R() - .5) * 3, ph: R() * 6.3, a: 0, life: 1.1 + R() * .9 }); } },
    draw(x, p, q, al, dt, h) {
      p.vy += 30 * dt; p.vy = Math.min(p.vy, 46); p.vx *= (1 - dt * 1.8); p.x += (p.vx + Math.sin(p.a * 3 + p.ph) * 12) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const s = p.s * (q < .1 ? q / .1 : 1);
      if (p.k === 'c') { x.globalCompositeOperation = 'lighter'; x.globalAlpha = al * .5; const g = h.glow(h.c1); x.drawImage(g, p.x - s * 1.5, p.y - s * 1.5, s * 3, s * 3);
        x.globalCompositeOperation = 'source-over'; x.globalAlpha = Math.min(1, al * 1.3); x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.beginPath();
        for (const sg of FLK) { x.moveTo(sg[0] * s, sg[1] * s); x.lineTo(sg[2] * s, sg[3] * s); } x.lineWidth = Math.max(.8, s * .14); x.strokeStyle = h.c2; x.lineCap = 'round'; x.stroke(); x.restore(); }
      else if (p.k === 'g') { x.globalCompositeOperation = 'lighter'; x.globalAlpha = al * (.55 + .45 * Math.sin(p.a * 16 + p.ph)); const g = h.glow('#ffd36b'); x.drawImage(g, p.x - s * 2.2, p.y - s * 2.2, s * 4.4, s * 4.4);
        x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.beginPath(); x.moveTo(0, -s); x.quadraticCurveTo(s * .14, -s * .14, s, 0); x.quadraticCurveTo(s * .14, s * .14, 0, s); x.quadraticCurveTo(-s * .14, s * .14, -s, 0); x.quadraticCurveTo(-s * .14, -s * .14, 0, -s); x.fillStyle = '#fff4c9'; x.fill(); x.restore(); }
      else { x.globalAlpha = al * .9; x.beginPath(); x.arc(p.x, p.y, s, 0, 6.283); x.fillStyle = h.c2; x.fill(); x.globalAlpha = al * .25; x.beginPath(); x.arc(p.x, p.y, s * 2.2, 0, 6.283); x.fillStyle = h.c1; x.fill(); }
    },
    tile: (c1, c2, I, h) => `<defs><radialGradient id="${I}g"><stop offset="0" stop-color="${c1}" stop-opacity=".8"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient></defs>
      <path d="M6 58C22 26 40 64 58 36S84 14 92 16" fill="none" stroke="${c1}" stroke-width="1.2" stroke-dasharray=".2 4" stroke-linecap="round" opacity=".8"/>
      ${[[16, 48, 4.4], [34, 54, 3], [50, 40, 6], [70, 28, 4.6], [82, 22, 3]].map(([x, y, z]) => `<circle cx="${x}" cy="${y}" r="${f(z * 1.6)}" fill="url(#${I}g)" opacity=".7"/>${flake(x, y, z, c2, f(Math.max(.7, z * .16)))}`).join('')}
      ${[[26, 40], [44, 60], [62, 46], [60, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="${c2}" opacity=".85"/>`).join('')}${h.flare(42, 46, 2.6, '#ffd36b')}${h.flare(76, 36, 2, '#ffd36b')}`
  };

  /* ===================== theme ambient 'noel' ===================== */
  AMB.push('noel');
  const LIGHTS = encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='132' height='30'><path d='M0 4Q33 16 66 4T132 4' fill='none' stroke='#16301f' stroke-width='1.4'/>`
    + [[14, 9, '#ff4a58'], [36, 12.2, '#ffd36b'], [58, 7, '#3fbf7f'], [80, 8.4, '#4da3ff'], [102, 12.2, '#ff8ad8'], [122, 7.6, '#ffd36b']].map(([x, y, c]) => `<circle cx='${x}' cy='${y + 5}' r='7' fill='${c}' fill-opacity='.18'/><rect x='${x - 1.2}' y='${y - 1}' width='2.4' height='2.4' fill='#1a3b28'/><path d='M${x} ${y + 1}c-2.2 1-2.4 4-1.2 6 .5 1 .9 1.4 1.2 1.8.3-.4.7-.8 1.2-1.8 1.2-2 1-5-1.2-6z' fill='${c}'/>`).join('') + '</svg>');
  const SNOWT = (w, h, pts) => encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${pts.map(([x, y, r, o]) => `<circle cx='${x}' cy='${y}' r='${r}' fill='#fff' fill-opacity='${o}'/>`).join('')}</svg>`);
  const SN1 = SNOWT(140, 140, [[12, 18, 1.4, .8], [64, 40, 1, .6], [110, 12, 1.6, .7], [30, 92, 1.2, .55], [92, 74, 1.8, .75], [128, 118, 1, .5], [54, 128, 1.4, .65], [8, 60, .9, .45]]);
  const SN2 = SNOWT(220, 220, [[30, 40, 2.4, .5], [150, 22, 2, .45], [96, 120, 2.8, .4], [196, 150, 2.2, .45], [44, 190, 2.6, .4], [170, 210, 1.8, .35]]);
  const CSS = `.amb-noel{background-image:url("data:image/svg+xml,${LIGHTS}"),url("data:image/svg+xml,${SN1}"),url("data:image/svg+xml,${SN2}"),radial-gradient(80% 35% at 50% 0%,rgba(255,196,110,.16),transparent 70%),radial-gradient(70% 45% at 50% 105%,rgba(214,40,57,.18),transparent 70%),linear-gradient(170deg,var(--tb1),var(--tb2) 45%,var(--ts) 80%);background-size:132px 30px,140px 140px,220px 220px,auto,auto,auto;background-repeat:repeat-x,repeat,repeat,no-repeat,no-repeat,no-repeat;background-position:0 0,0 0,0 0,0 0,0 0,0 0}
.amb-anim.amb-noel{animation:xs-amb 28s linear infinite}@keyframes xs-amb{to{background-position:0 0,0 140px,0 220px,0 0,0 0,0 0}}
.eco-mth.amb-noel{background-size:66px 15px,70px 70px,110px 110px,auto,auto,auto}
.eco-av.fr-wreath .eco-ring{border:0;background:none}.eco-av.fr-wreath .eco-glow{inset:-8px;background:radial-gradient(closest-side,transparent 72%,rgba(255,211,107,.35) 86%,transparent 100%);opacity:.7}.eco-av.fr-wreath.shp-sq .eco-glow{border-radius:28%}
.eco-fx:is(.k-flakes,.k-drop) i{background:none!important;box-shadow:none!important;border-radius:0;border:0;opacity:.92;width:var(--s);height:var(--s);left:var(--x);top:var(--y);position:absolute}
.eco-fx:is(.k-flakes,.k-drop) i svg{display:block;width:100%;height:100%;overflow:visible}
.eco-fx.k-drop i.pc{height:calc(var(--s) * 1.25)}
.an-fx:is(.k-flakes,.k-drop) i{top:-28px;animation:xs-fall var(--t) linear var(--d) infinite}
.an-fx.k-drop i.pc{animation-name:xs-chute;transform-origin:50% 0}
@keyframes xs-fall{0%{transform:translate(0,0) rotate(0deg);opacity:0}8%{opacity:.95}50%{transform:translate(calc(var(--dx) * -.4),130px) rotate(calc(var(--r) * .5))}100%{transform:translate(var(--dx),270px) rotate(var(--r));opacity:0}}
@keyframes xs-chute{0%{transform:translate(0,0) rotate(-9deg);opacity:0}8%{opacity:1}25%{transform:translate(calc(var(--dx) * .3),66px) rotate(9deg)}50%{transform:translate(calc(var(--dx) * .5),134px) rotate(-9deg)}75%{transform:translate(calc(var(--dx) * .8),200px) rotate(9deg)}100%{transform:translate(var(--dx),268px) rotate(-6deg);opacity:0}}
.eco-mfx .eco-fx:is(.k-flakes,.k-drop) i{opacity:.95}
@media (prefers-reduced-motion:reduce){.amb-anim.amb-noel,.an-fx:is(.k-flakes,.k-drop) i{animation:none!important}}`;
  (function inject() { if (document.getElementById('ecofx-season-css')) return; const el = document.createElement('style'); el.id = 'ecofx-season-css'; el.textContent = CSS; document.head.appendChild(el); })();
})();
/* 12-skisub — "Ski sous-marin": the event gifts of the movie night (catalog: build/fx/catalog_lot8.py, src ['drop'], souvenirs).
   An agent in a black suit skis down an underwater snow slope, between the seaweed; the neuralyzer flashes now and then.
   Registers into the shared tables of this IIFE (like 11-season):
     banner     SC['skisub']   (light rays, marine snow, fish, a snowy slope with seaweed gates, the agent carving down it, flash)
     frame      FK 'skisub'    (ice ring with a powder cap, seaweed growing up both sides, crossed skis, bubbles, a glint running round)
     companion  COMP skiagent  (the instructor: black suit, shades, skis, snow spray; the neuralyzer pops a flash)
     title      TFX 'skisub'   (ice letters, a neuralyzer flash behind them, bubbles rising at the end)
   The skier is the same drawing as the cinema's waiting screen (BIB-Cinema-v2/screens/waiting.html), so the screen and the items match.
   Rules kept: inline CSS animations only (.sc-still / .eco-off / reduced motion / Lite / Still stop them); the resting pose is a good
   still frame (skier mid-slope, flashes at opacity 0, bubbles visible); no blur filters; ids unique per render (I / § prefix). */
(() => {
  const SNOW = '#f4fbff', ICE = '#bfeeff', KELP = ['#0f5a46', '#1f8a6a', '#2fb380'], SUIT = '#101317', SUIT2 = '#14171c';
  /* the agent on skis, facing left, skis on y = 0..3, head at y ≈ -50 (≈ 60 × 60 around 0,0). id prefix I for the flash gradient. */
  const SKIER = (I, flash) => `<path d="M25 0H-20Q-29 0-31-7" fill="none" stroke="#06080b" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M28 3H-16Q-25 3-27-4" fill="none" stroke="#1e232b" stroke-width="3" stroke-linecap="round"/><path d="M25 0H-18" stroke="#38d6c4" stroke-width=".6" opacity=".6"/>
    <path d="M4-24L-6-13L1-2M7-24L-1-12L6-1" fill="none" stroke="${SUIT}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="-3" y="-4" width="9" height="5" rx="1.5" fill="#05070a"/><rect x="2" y="-3" width="9" height="5" rx="1.5" fill="#05070a"/>
    <path d="M12-6L-4-28" stroke="#aab4bf" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="-6" r="2.3" fill="none" stroke="#aab4bf" stroke-width="1.2"/>
    <path d="M10-22Q2-38-7-44L-13-40Q-4-30 0-20Z" fill="${SUIT2}"/>
    <path d="M-7-44L-3-30L-11-39Z" fill="#f4f7fa"/><path d="M-6-42L-4-33" stroke="#05070a" stroke-width="1.6"/>
    <path d="M-4-40L-4-28" stroke="${SUIT2}" stroke-width="5" stroke-linecap="round"/>
    <path d="M-9-41L-22-35" stroke="${SUIT2}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="-23" cy="-34.5" r="2.6" fill="#e2a982"/>
    <rect x="-34" y="-37" width="10" height="3.6" rx="1.4" fill="#dfe6ee"/><circle cx="-29" cy="-35.2" r=".9" fill="#ff4d5e"/>
    <circle cx="-11" cy="-50" r="7.2" fill="#e7b48f"/>
    <path d="M-18-51Q-17-59-10-58Q-4-58-4-52Q-7-55-12-55Q-16-55-18-51Z" fill="#0d0f12"/>
    <rect x="-19.5" y="-52" width="10" height="4.2" rx="1.8" fill="#000"/><path d="M-17.5-51.2h3.5" stroke="#9fe6ff" stroke-width=".9" stroke-linecap="round"/>
    <path d="M-15-45.6q2 1 4 0" stroke="#8a4b3a" stroke-width="1" fill="none" stroke-linecap="round"/>
    ${flash ? `<circle cx="-34" cy="-35.5" r="16" fill="url(#${I}nf)" opacity="0"${flash}/>` : ''}`;
  const nfDefs = I => `<radialGradient id="${I}nf"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#e9fbff" stop-opacity=".9"/><stop offset="1" stop-color="#bff3ff" stop-opacity="0"/></radialGradient>`;
  /* a blade of seaweed growing from (x,y), height h, leaning; sways from its base */
  const kelp = (x, y, h, c, i, lean) => { const w = Math.max(1.8, h * .12), L = lean || 0;
    const d = `M${f(x - w)} ${f(y)}C${f(x - w * 2 + L * .3)} ${f(y - h * .35)} ${f(x + w * 1.6 + L * .6)} ${f(y - h * .6)} ${f(x + L)} ${f(y - h)}C${f(x + w * .4 + L * .6)} ${f(y - h * .62)} ${f(x - w * .2 + L * .3)} ${f(y - h * .36)} ${f(x + w)} ${f(y)}Z`;
    return `<g${st(`--r1:${-5 - i % 3}deg;--r2:${5 + i % 2 * 2}deg;transform-origin:50% 100%`, a('xa-sway', 2.6 + (i % 4) * .45, -i * .7, 'ease-in-out', 'alternate'))}><path d="${d}" fill="${c}"/><path d="M${f(x)} ${f(y - 1)}Q${f(x + L * .4 + w * .4)} ${f(y - h * .5)} ${f(x + L)} ${f(y - h + 1)}" fill="none" stroke="#7fe3c2" stroke-width=".5" opacity=".45"/>
      ${[.35, .62].map((k, j) => `<path d="M${f(x + L * k)} ${f(y - h * k)}q${j ? -w * 2.2 : w * 2.4} ${f(-h * .08)} ${j ? -w * 2.8 : w * 3} ${f(-h * .2)}q${j ? w * .8 : -w * .6} ${f(h * .14)} ${j ? w * 2.8 : -w * 3} ${f(h * .2)}z" fill="${c}" opacity=".9"/>`).join('')}</g>`; };
  const bubble = (I, x, y, r, dy, dur, dl, dx) => `<g${st(`--dy:${dy}px;--dx:${dx || 0}px;--o:.9`, a('xa-rise', dur, dl, 'ease-in'))}><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${I}bb)" stroke="#e9fbff" stroke-width="${f(Math.max(.3, r * .22))}"/><circle cx="${f(x - r * .35)}" cy="${f(y - r * .38)}" r="${f(r * .3)}" fill="#fff"/></g>`;
  const bbDefs = I => `<radialGradient id="${I}bb" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#dff8ff" stop-opacity=".2"/><stop offset="1" stop-color="#bfefff" stop-opacity=".55"/></radialGradient>`;

  /* ===================== banner ===================== */
  /* The slope is a straight run from top-right (420,8) to bottom-left (80,104) with mogul bumps; the skier rests at 40 % of it
     (x ≈ 284, under the subject zone on the right) and runs the whole slope every 7 s (custom keyframes xs-ski below). */
  const RIM = t => [420 - 340 * t, 8 + 96 * t], SLOPE = Math.atan2(96, -340) * 180 / Math.PI - 180;   // ≈ -15.8°
  SC['skisub'] = { anim: true, d: { a: '#38d6c4', b: '#ff4d6d', c: SNOW, g1: '#0d5a6e', g2: '#041026' }, f(p, R, I) {
    const [rx, ry] = RIM(.4);
    let s = `<defs><linearGradient id="${I}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.g1}"/><stop offset="1" stop-color="${p.g2}"/></linearGradient>
      <linearGradient id="${I}sn" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${p.c}"/><stop offset=".45" stop-color="#cfeaf6"/><stop offset="1" stop-color="#6fa6c6"/></linearGradient>
      <linearGradient id="${I}ry" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9fdff" stop-opacity=".55"/><stop offset="1" stop-color="#e9fdff" stop-opacity="0"/></linearGradient>
      <radialGradient id="${I}fl" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".5" stop-color="#dffbff" stop-opacity=".25"/><stop offset="1" stop-color="#bff3ff" stop-opacity="0"/></radialGradient>
      ${bbDefs(I)}${nfDefs(I)}</defs>
      <rect width="400" height="100" fill="url(#${I}sk)"/>`;
    /* light rays from the surface + caustic ripples */
    [[150, 34, 120, 60, 0], [228, 22, 214, 50, 1], [300, 40, 300, 80, 2], [372, 18, 382, 44, 3]].forEach(([x0, w0, x1, w1, i]) => {
      s += `<path d="M${x0} -2h${w0}L${x1 + w1} 102H${x1}Z" fill="url(#${I}ry)" opacity=".5"${st('--o1:.25;--o2:.75', a('xa-fade', 3.4 + i * .7, -i * 1.3, 'ease-in-out', 'alternate'))}/>`; });
    s += `<path d="M110 6q10-4 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0M96 14q10-4 20 0t20 0 20 0 20 0 20 0 20 0 20 0" fill="none" stroke="#e9fdff" stroke-width=".7" opacity=".3"${st('--x1:-10px;--x2:10px', a('xa-drift', 4.6, 0, 'ease-in-out', 'alternate'))}/>`;
    /* far rocks + a school of fish crossing */
    s += `<path d="M0 100V84Q30 70 58 80T120 74T190 86V100Z" fill="#06223a" opacity=".85"/><path d="M130 100V90Q170 78 210 88V100Z" fill="#082a44" opacity=".8"/>`;
    let fish = ''; [[0, 0, 1], [9, 4, .8], [5, -5, .7], [16, -1, .75], [-8, 5, .65]].forEach(([x, y, k]) => { fish += `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0Q6-3.4 11 0Q6 3.4 0 0ZM11 0L15-3V3Z" fill="#9fe7ff" opacity=".55"/></g>`; });
    s += `<g${st('--x0:180px;--x1:-120px', a('xa-cross', 16, -6))}><g transform="translate(150 28) scale(-1 1)">${fish}</g></g>`;
    /* marine snow drifting down (seamless: drawn twice) */
    let ms = ''; for (let i = 0; i < 40; i++) { const x = rr(R, 0, 400), y = rr(R, 0, 100), r = rr(R, .3, .8), o = f(rr(R, .25, .7)); ms += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fff" opacity="${o}"/><circle cx="${f(x)}" cy="${f(y - 100)}" r="${f(r)}" fill="#fff" opacity="${o}"/>`; }
    s += `<g${st('--dx:-14px;--dy:100px', a('xa-pan', 26, -rr(R, 0, 26)))}>${ms}</g>`;
    /* the slope: snow body under a mogul rim, ski tracks, shading */
    let rim = ''; for (let i = 0; i <= 40; i++) { const t = -.06 + i / 40 * 1.12, [x, y] = RIM(t), bump = Math.sin(i * .9) * 1.1 + (i % 7 === 3 ? -1.6 : 0); rim += (i ? 'L' : 'M') + f(x) + ' ' + f(y + bump); }
    s += `<path d="${rim}L40 112L440 112Z" fill="url(#${I}sn)"/>`
      + `<path d="${rim}" fill="none" stroke="#ffffff" stroke-width="1.4" opacity=".9"/>`
      + [[6, .5, '2 3'], [11, .35, '3 4']].map(([o, op, da]) => { const [x0, y0] = RIM(-.05), [x1, y1] = RIM(1.05); return `<path d="M${f(x0)} ${f(y0 + o)}L${f(x1)} ${f(y1 + o)}" stroke="#7fb3cf" stroke-width=".7" stroke-dasharray="${da}" opacity="${op}"/>`; }).join('')
      + [.15, .32, .55, .78].map((t, i) => { const [x, y] = RIM(t); return `<ellipse cx="${f(x + 6)}" cy="${f(y + 9 + i)}" rx="${f(9 + i * 2)}" ry="2.2" fill="#ffffff" opacity=".35"/>`; }).join('');
    /* slalom gates: seaweed pairs with a tiny flag (red / gold) on the slope; the back ones behind the skier */
    const gate = (t, i, front) => { const [x, y] = RIM(t), h = 15 + (i % 3) * 4; return kelp(x + (front ? 4 : -2), y + (front ? 5 : 1.5), h, KELP[(i + (front ? 1 : 0)) % 3], i + (front ? 5 : 0), front ? -3 : 3)
      + `<path d="M${f(x + (front ? 9 : 3))} ${f(y + (front ? 5 : 1.5))}v${-h * .75}" stroke="#d9e2ea" stroke-width=".7"/><path d="M${f(x + (front ? 9 : 3))} ${f(y + (front ? 5 : 1.5) - h * .75)}l6 2-6 2z" fill="${i % 2 ? '#ffd36b' : p.b}"/>`; };
    s += [.12, .3, .62, .86].map((t, i) => gate(t, i, false)).join('');
    /* the skier: rest at RIM(.4), runs the slope (xs-ski), carves (sway around the feet), snow spray + bubbles behind, flash */
    const spray = [0, 1, 2, 3].map(i => `<circle cx="${30 + i * 5}" cy="${-2 - i * 2.2}" r="${2.6 + i * .7}" fill="#fff" opacity=".85"${st('--s0:.4;--s:1.8;--o:.9', a('xa-burst', .9, -i * .22, 'ease-out'))}/>`).join('')
      + bubble(I, 36, -6, 1.8, -40, 2.2, 0, 6) + bubble(I, 44, -2, 1.2, -34, 1.8, -.9, 3);
    s += `<g transform="translate(${f(rx)} ${f(ry)})"><g${st('', a('xs-ski', 7, 0))}><g transform="rotate(${f(SLOPE * .85)}) scale(.42)">
      <g${st('--r1:-5deg;--r2:4deg;transform-origin:50% 100%', a('xa-sway', .8, 0, 'ease-in-out', 'alternate'))}>${spray}${SKIER(I, st('--o:1', a('xa-flash', 7, -3.82)))}</g></g></g></g>`;
    s += [.22, .47, .72].map((t, i) => gate(t, i + 1, true)).join('');
    /* foreground seaweed (right edge) + rising bubbles */
    s += kelp(392, 104, 50, KELP[0], 1, -6) + kelp(380, 104, 34, KELP[2], 2, 4) + kelp(398, 104, 26, KELP[1], 3, -2) + kelp(214, 104, 20, KELP[1], 4, 3);
    s += [[340, 96, 2.2, 14, 6.2, 0], [356, 100, 1.4, 12, 5, -2], [250, 102, 1.8, 12, 7, -3.4], [196, 98, 1.2, 10, 5.6, -1.2], [300, 104, 1, 9, 4.4, -4]].map(([x, y, r, dx, d, dl]) => bubble(I, x, y, r, -112, d, dl, dx)).join('');
    /* the whole sea lights up for a blink when the neuralyzer fires (same clock as the skier's flash) */
    s += `<rect width="400" height="100" fill="#dffbff" opacity="0"${st('--o:.3', a('xa-flash', 7, -3.82))}/>`;
    return s;
  } };

  /* ===================== frame ===================== */
  /* 'skisub': an ice ring (powder cap on the top half), seaweed growing up both sides, crossed skis at the bottom, bubbles rising
     inside and outside, a glint running round the ice and a neuralyzer sparkle at the top right. Round and square via perim(). */
  FK.push('skisub');
  EXT.frame.skisub = (sh, c1, c2, I) => {
    const P = perim(sh, 48.4), R = rng(hash('skisub' + sh));
    let defs = `<linearGradient id="${I}ic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="${c1}"/><stop offset=".7" stop-color="${c2}"/><stop offset="1" stop-color="#0b4a5e"/></linearGradient>
      <clipPath id="${I}in"><path d="${shapeD(sh, 44)}"/></clipPath>${bbDefs(I)}${nfDefs(I)}`;
    let s = ring(sh, 55.5, `stroke="${c2}" stroke-width="3.5" opacity=".22"`)
      + ring(sh, 48.4, `stroke="#06223a" stroke-width="10"`) + ring(sh, 48.4, `stroke="url(#${I}ic)" stroke-width="8"`)
      + ring(sh, 44.6, `stroke="#0b4a5e" stroke-width="1.2" opacity=".8"`) + ring(sh, 52.2, `stroke="#ffffff" stroke-width=".8" opacity=".7"`);
    /* ice cracks / facets */
    for (let i = 0; i < 18; i++) { const q = P(i / 18 + .013), o = rr(R, -2.6, 2.6); s += `<path d="M${f(q.x + q.nx * (o - 2))} ${f(q.y + q.ny * (o - 2))}l${f(q.nx * 3.6 - q.ny * 2)} ${f(q.ny * 3.6 + q.nx * 2)}" stroke="#ffffff" stroke-width=".55" opacity=".55"/>`; }
    /* glint running round the ice (pathLength 100) */
    s += `<g${st('--do:-100', a('xa-dash', 4.2, 0))}>${ring(sh, 48.4, `stroke="#ffffff" stroke-width="3" stroke-dasharray="5 95" stroke-linecap="round" opacity=".9"`)}</g>`;
    /* powder cap: lumps on the top half, outside */
    for (let i = 0; i < 40; i++) { const t = (.78 + i / 40 * .44) % 1, q = P(t); const k = 1 - Math.abs(i / 40 - .5) * 1.6, o = 3.2 + k * 2.6;
      s += `<circle cx="${f(q.x + q.nx * o)}" cy="${f(q.y + q.ny * o)}" r="${f(1.6 + k * 2.4 + rr(R, 0, .8))}" fill="${SNOW}"/>`; }
    s += [[.86, 1], [.92, .8], [.1, .9], [.15, .7]].map(([t, k]) => { const q = P(t); return `<circle cx="${f(q.x + q.nx * 6 - .8)}" cy="${f(q.y + q.ny * 6 - .8)}" r="${f(1.1 * k)}" fill="#fff"/>`; }).join('');
    /* seaweed growing up both sides from the bottom */
    const side = (t, sd) => { const q = P(t); return [0, 1, 2].map(i => kelp(q.x + q.nx * (5 + i * 2.6), q.y + q.ny * (5 + i * 2.6) + 4, 16 + i * 5 - (i === 2 ? 6 : 0), KELP[(i + (sd > 0 ? 1 : 0)) % 3], i + (sd > 0 ? 3 : 0), sd * (5 + i * 3))).join(''); };
    s += side(.6, -1) + side(.4, 1);
    /* crossed skis + poles at the bottom centre */
    const b = P(.5), bx = b.x, by = b.y + 4.5;
    s += `<g transform="translate(${f(bx)} ${f(by)})"><g transform="rotate(-24)"><rect x="-17" y="-1.5" width="34" height="3" rx="1.5" fill="#0b0e13" stroke="${c2}" stroke-width=".6"/><path d="M-17 -1.5q-4-.2-4.4-3.2" fill="none" stroke="#0b0e13" stroke-width="2.6" stroke-linecap="round"/></g>
      <g transform="rotate(24)"><rect x="-17" y="-1.5" width="34" height="3" rx="1.5" fill="#1e232b" stroke="${c2}" stroke-width=".6"/><path d="M17 -1.5q4-.2 4.4-3.2" fill="none" stroke="#1e232b" stroke-width="2.6" stroke-linecap="round"/></g>
      <circle r="2.4" fill="#dfe6ee" stroke="#0b0e13" stroke-width=".6"/><circle r=".9" fill="#ff4d5e"/></g>`;
    /* bubbles: inside (clipped, near the edge) and outside */
    s += `<g clip-path="url(#${I}in)">${bubble(I, 18, 86, 2.2, -64, 4.8, 0, 3)}${bubble(I, 82, 88, 1.8, -66, 5.4, -2.2, -3)}${bubble(I, 26, 92, 1.2, -58, 4, -1.4, 2)}</g>`
      + bubble(I, 106, 78, 2.6, -90, 5.6, -1, 4) + bubble(I, -6, 82, 2, -86, 5, -2.6, -4) + bubble(I, 110, 54, 1.4, -64, 4.2, -3.4, -2);
    /* neuralyzer sparkle (top right), rest = off */
    const q = P(.125); s += `<g transform="translate(${f(q.x + q.nx * 6)} ${f(q.y + q.ny * 6)})"><circle r="14" fill="url(#${I}nf)" opacity="0"${st('--o:1', a('xa-flash', 6.5, -1))}/>${flare(0, 0, 5, '#ffffff', a('xa-sc', 1.6, 0, 'ease-in-out', 'alternate'))}</g>`;
    return { s, defs };
  };

  /* ===================== companion (48×48) ===================== */
  Object.assign(COMP, {
    /* the deep-slope instructor: the same agent on skis, on a little powder ridge, snow spray behind; the neuralyzer pops a flash */
    skiagent: (c, I) => `<defs>${nfDefs(I)}${bbDefs(I)}</defs><ellipse cx="25" cy="45.4" rx="15" ry="1.8" fill="#000" opacity=".3"/>
      <path d="M4 44Q14 40.6 25 42T46 41.6V46H4Z" fill="${SNOW}" opacity=".95"/><path d="M4 44Q14 40.6 25 42T46 41.6" fill="none" stroke="${c}" stroke-width=".6" opacity=".7"/>
      <g${st('--dy:-1.6px', a('xa-bob', .9, 0, 'ease-in-out'))}><g transform="translate(25 41.6) rotate(-8) scale(.6)">
        ${[0, 1, 2].map(i => `<circle cx="${31 + i * 5}" cy="${-2 - i * 2.4}" r="${3 + i}" fill="#fff" opacity=".9"${st('--s0:.4;--s:1.7;--o:.9', a('xa-burst', 1, -i * .3, 'ease-out'))}/>`).join('')}
        ${SKIER(I, st('--s0:.3;--s:1.25;--o:1', a('xa-pop', 4.8, -3.9, 'ease-out')))}</g></g>
      ${bubble(I, 42, 30, 1.4, -26, 2.6, 0, 2)}${bubble(I, 38, 36, 1, -22, 2.1, -1.1, -1)}`
  });
  if (!COMP_K.includes('skiagent')) COMP_K.push('skiagent');
  MOVE.skiagent = 'orbit';

  /* ===================== title ===================== */
  TFX.push('skisub');
  const K = [0, .16, .32, .464, .62, .8, 1].map(t => { const [x, y] = RIM(t), [x0, y0] = RIM(.4); return [Math.round(t * 100), f(x - x0), f(y - y0)]; });
  const XCSS = `@keyframes xs-ski{${K.map(([pc, x, y]) => `${pc}%{transform:translate(${x}px,${y}px);opacity:${pc === 0 || pc === 100 ? 0 : 1}}`).join('')}}
.tf-skisub{padding:0 .12em}
.tf-skisub .ti{position:relative;background-image:linear-gradient(100deg,transparent 42%,rgba(255,255,255,.95) 50%,transparent 58%),linear-gradient(180deg,#ffffff 0%,var(--tc) 50%,var(--tc2) 100%);background-size:320% 100%,100% 100%;background-repeat:no-repeat;background-position:130% 0,0 0;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;filter:drop-shadow(0 0 2px rgba(56,214,196,.55));animation:tf-xsk 5.5s ease-in-out infinite}
@keyframes tf-xsk{0%,60%{background-position:130% 0,0 0}80%,100%{background-position:-30% 0,0 0}}
.tf-skisub::before{content:'';position:absolute;left:-12%;right:-12%;top:-45%;bottom:-45%;background:radial-gradient(closest-side,rgba(255,255,255,.85),rgba(200,250,255,.3) 50%,transparent 72%);opacity:0;pointer-events:none;animation:tf-xfl 5.5s ease-out infinite}
@keyframes tf-xfl{0%,58%{opacity:0;transform:scale(.4)}61%{opacity:.8;transform:scale(1)}74%,100%{opacity:0;transform:scale(1.25)}}
.tf-skisub::after{content:'';position:absolute;right:-.5em;bottom:.05em;width:.42em;height:1.2em;pointer-events:none;background:radial-gradient(circle at 30% 88%,transparent .07em,rgba(223,250,255,.9) .08em,transparent .11em),radial-gradient(circle at 70% 55%,transparent .05em,rgba(223,250,255,.8) .06em,transparent .085em),radial-gradient(circle at 40% 20%,transparent .035em,rgba(223,250,255,.7) .045em,transparent .07em);animation:tf-xbub 2.8s linear infinite}
@keyframes tf-xbub{0%{transform:translateY(.25em);opacity:0}20%{opacity:1}100%{transform:translateY(-.45em);opacity:0}}
.tf-still.tf-skisub::after{opacity:.8}`;
  (function () { if (document.getElementById('ecofx-skisub-css')) return; const el = document.createElement('style'); el.id = 'ecofx-skisub-css'; el.textContent = XCSS; (document.head || document.documentElement).appendChild(el); })();
})();
  /* ---------- styles ---------- */
  const CSS = `
/* generic motions used by the art (custom properties tune each element; resting pose = the element's own geometry) */
@keyframes xa-pan{to{transform:translate(var(--dx,-400px),var(--dy,0px))}}
@keyframes xa-cross{from{transform:translateX(var(--x0,-300px))}to{transform:translateX(var(--x1,200px))}}
@keyframes xa-bob{50%{transform:translate(var(--bx,0px),var(--dy,-3px))}}
@keyframes xa-blink{50%{opacity:var(--o,.15)}}
@keyframes xa-sway{from{transform:rotate(var(--r1,-6deg))}to{transform:rotate(var(--r2,6deg))}}
@keyframes xa-spin{to{transform:rotate(var(--r,360deg))}}
@keyframes xa-rise{0%{transform:translate(0,0);opacity:0}12%{opacity:var(--o,1)}100%{transform:translate(var(--dx,0px),var(--dy,-110px));opacity:0}}
@keyframes xa-flash{0%,100%{opacity:0}1%{opacity:1}3%{opacity:.25}5%{opacity:.95}9%{opacity:0}}
@keyframes xa-dash{to{stroke-dashoffset:var(--do,-100)}}
@keyframes xa-warp{from{stroke-dashoffset:var(--d0);opacity:0}25%{opacity:1}to{stroke-dashoffset:var(--do);opacity:1}}
@keyframes xa-sy{from{transform:scaleY(var(--s1,.2))}to{transform:scaleY(1)}}
@keyframes xa-sy2{from{transform:scaleY(var(--s1,1))}to{transform:scaleY(var(--s2,-1))}}
@keyframes xa-sx{from{transform:scaleX(var(--s1,1))}to{transform:scaleX(var(--s2,-1))}}
@keyframes xa-fade{from{opacity:var(--o1,.2)}to{opacity:var(--o2,1)}}
@keyframes xa-ty{from{transform:translateY(var(--y1,-20px))}to{transform:translateY(var(--y2,20px))}}
@keyframes xa-sc{from{transform:scale(var(--s1,.6))}to{transform:scale(var(--s2,1.2))}}
@keyframes xa-blip{0%{opacity:1;transform:scale(1.6)}10%{transform:scale(1)}75%,100%{opacity:.12;transform:scale(1)}}
@keyframes xa-beam{0%{transform:translateY(0) scale(1);opacity:.9}100%{transform:translateY(var(--dy,50px)) scale(var(--s,2));opacity:0}}
@keyframes xa-grid{from{transform:translateY(0)}to{transform:translateY(37px)}}
@keyframes xa-road{from{transform:translateY(0) scale(.4)}to{transform:translateY(39px) scale(2.6)}}
@keyframes xa-drift{from{transform:translateX(var(--x1,-10px))}to{transform:translateX(var(--x2,10px))}}
@keyframes xa-burst{0%{transform:scale(var(--s0,.2));opacity:var(--o,1)}100%{transform:scale(var(--s,3));opacity:0}}
@keyframes xa-pop{0%{transform:scale(var(--s0,.2));opacity:var(--o,1)}14%{transform:scale(var(--s,2.5));opacity:0}100%{transform:scale(var(--s,2.5));opacity:0}}
@keyframes xa-redact{0%,10%{transform:scaleX(0)}22%,84%{transform:scaleX(1)}94%,100%{transform:scaleX(0)}}
@keyframes xa-stamp{0%{transform:scale(2.4);opacity:0}7%{transform:scale(.96);opacity:.95}10%,86%{transform:scale(1);opacity:.95}96%,100%{transform:scale(1);opacity:0}}
@keyframes xa-steam{0%{transform:translateY(var(--y1,4px));opacity:0}40%{opacity:.35}100%{transform:translateY(var(--y2,-6px));opacity:0}}
@keyframes xa-shoot{0%,70%{opacity:0;transform:translate(0,0)}72%{opacity:1}100%{opacity:0;transform:translate(200px,70px)}}
@keyframes xa-glint{0%{transform:translateX(var(--x1,0px));opacity:0}8%{opacity:1}40%,100%{transform:translateX(var(--x2,60px));opacity:0}}
@keyframes xa-blinkeye{0%,90%,100%{transform:scaleY(var(--s1,1))}94%{transform:scaleY(var(--s2,.1))}}
:is(.eco-sc,.eco-fsv,.eco-csv,.eco-ssv,.eco-bsv) [style*="animation"]{transform-box:fill-box;transform-origin:50% 50%}
.sc-still [style*="animation"],.sc-still[style*="animation"]{animation:none!important}
/* banner scenes */
.eco-ban.eco-scb{background:var(--g1,#0b0f14)}
.eco-hero:has(.eco-scb) .eco-nm b,.eco-hero:has(.eco-scb) .eco-id>.eco-ttl{text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 10px rgba(0,0,0,.6)}
.eco-ban .eco-sc,.eco-mban .eco-sc{position:absolute;inset:0;width:100%;height:100%;display:block}
.eco-ban.eco-scb::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,transparent 55%,rgba(5,7,10,.38));z-index:1}
@media (min-width:640px){.eco-hero:not(.small) .eco-ban.eco-scb{height:118px;background:linear-gradient(120deg,var(--g1),var(--g2))}.eco-hero:not(.small) .eco-scb .eco-sc{left:auto;right:0;width:min(100%,520px);-webkit-mask-image:linear-gradient(90deg,transparent,#000 28%);mask-image:linear-gradient(90deg,transparent,#000 28%)}}
@media (min-width:640px) and (max-width:700px){.eco-hero:not(.small) .eco-scb .eco-sc{-webkit-mask-image:none;mask-image:none;width:100%}}
.eco-mban:has(.eco-sc){inset:16% 4%}
/* titles */
.tf{position:relative;display:inline-block;max-width:100%;line-height:1.25}
.tf .ti{display:inline-block}.tf .tw{display:inline-block;white-space:nowrap}.tf .tl{display:inline-block}.tf-type,.tf-slice{white-space:nowrap}.tf-still .tt{white-space:normal}.eco-mttl.tf-slice{white-space:normal}.eco-mttl.tf-slice::before,.eco-mttl.tf-slice::after{display:none}
.eco-mttl.tf{text-align:center;padding:0 6px}
.tf-still,.tf-still *,.tf-still::before,.tf-still::after,.tf-still *::before,.tf-still *::after{animation:none!important}
.tf-wave .tl{animation:tf-wave 1.8s ease-in-out infinite;animation-delay:calc(var(--i) * .08s)}
@keyframes tf-wave{0%,55%,100%{transform:translateY(0)}25%{transform:translateY(-.38em);color:var(--tc2)}}
.tf-foil .ti,.tf-rainbow .ti,.tf-chrome .ti,.tf-fire .ti,.tf-ice .ti{-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
.tf-foil .ti{background-image:linear-gradient(100deg,var(--tc) 0%,#ff7ad9 18%,#ffd36b 34%,#7fe3c2 50%,#6bc6ff 66%,#c58bff 82%,var(--tc) 100%);background-size:260% 100%;animation:tf-foil 3.6s ease-in-out infinite alternate;filter:drop-shadow(0 0 3px rgba(255,255,255,.25))}
@keyframes tf-foil{from{background-position:0 0}to{background-position:100% 0}}
.tf-neon{color:var(--tc);text-shadow:0 0 3px var(--tc),0 0 9px var(--tc),0 0 18px var(--tc2)}.tf-neon .bk{animation:tf-neon 3.4s steps(1) infinite}
@keyframes tf-neon{0%,100%{opacity:1}3%{opacity:.15;text-shadow:none}5%{opacity:1}7%{opacity:.3;text-shadow:none}9%{opacity:1}58%{opacity:1}60%{opacity:.12;text-shadow:none}63%{opacity:1}}
.tf-type .tt{display:inline-block;overflow:hidden;vertical-align:bottom;animation:tf-type 6s infinite;animation-timing-function:steps(var(--n),end)}
.tf-type::after{content:'';display:inline-block;width:.55em;height:.15em;margin-left:1px;background:var(--tc2);vertical-align:baseline;animation:xa-blink .9s steps(1) infinite;--o:0}
@keyframes tf-type{0%{width:0}45%,82%{width:calc(var(--n) * (1ch + .12em))}100%{width:0}}
.tf-decode .dc{display:inline-block;height:1.25em;overflow:hidden;vertical-align:bottom}.tf-decode .dr{display:flex;flex-direction:column;transform:translateY(-7.5em);animation:tf-dec 5s infinite;animation-timing-function:steps(6,end);animation-delay:calc(var(--i) * .06s)}
.tf-decode .dr b{display:block;height:1.25em;line-height:1.25em;font-weight:inherit;text-align:center}.tf-decode .dr b:not(:last-child){color:var(--tc2);opacity:.85}
@keyframes tf-dec{0%{transform:translateY(0)}36%,100%{transform:translateY(-7.5em)}}
.tf-redact{padding:0 2px}.tf-redact::after{content:'';position:absolute;inset:-1px -2px;background:#0a0a0b;border:1px solid rgba(255,255,255,.12);transform-origin:100% 50%;transform:scaleX(0);animation:tf-red 5.5s cubic-bezier(.7,0,.3,1) infinite}
@keyframes tf-red{0%,14%{transform:scaleX(1)}30%,82%{transform:scaleX(0)}94%,100%{transform:scaleX(1)}}
.tf-chrome .ti{background-image:linear-gradient(100deg,transparent 40%,rgba(255,255,255,.95) 50%,transparent 60%),linear-gradient(180deg,#ffffff 0%,var(--tc) 42%,#3b434d 52%,#c3c9d2 64%,#ffffff 100%);background-size:300% 100%,100% 100%;background-repeat:no-repeat;animation:tf-chr 3.2s ease-in-out infinite}
@keyframes tf-chr{0%{background-position:120% 0,0 0}60%,100%{background-position:-20% 0,0 0}}
.tf-fire .ti{background-image:linear-gradient(0deg,var(--tc2) 0%,#ff9a1f 35%,var(--tc) 70%,#fff8d0 100%);background-size:100% 220%;background-position:0 100%;animation:tf-fire 1.1s ease-in-out infinite alternate;filter:drop-shadow(0 0 3px rgba(255,106,0,.7))}
@keyframes tf-fire{to{background-position:0 0;filter:drop-shadow(0 -2px 6px rgba(255,80,0,.95))}}
.tf-ice .ti{background-image:linear-gradient(180deg,#ffffff,var(--tc) 50%,var(--tc2));filter:drop-shadow(0 0 3px rgba(150,230,255,.6))}.tf-ice::after{content:'✦';position:absolute;right:-.7em;top:-.55em;font-size:.9em;color:#fff;text-shadow:0 0 6px var(--tc);animation:tf-tw 1.6s ease-in-out infinite alternate}
@keyframes tf-tw{from{opacity:.2;transform:scale(.6) rotate(0)}to{opacity:1;transform:scale(1.1) rotate(45deg)}}
.tf-laser{color:var(--tc)}.tf-laser .ti{animation:tf-cut 4.4s cubic-bezier(.4,0,.6,1) infinite}.tf-laser::after{content:'';position:absolute;top:50%;left:100%;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:#fff;box-shadow:0 0 4px 2px var(--tc2),0 0 12px 3px var(--tc2);opacity:0;animation:tf-spark 4.4s cubic-bezier(.4,0,.6,1) infinite}
@keyframes tf-cut{0%{clip-path:inset(-20% 100% -20% 0);text-shadow:0 0 6px var(--tc2)}42%{clip-path:inset(-20% 0 -20% 0);text-shadow:0 0 6px var(--tc2)}60%,100%{clip-path:inset(-20% 0 -20% 0);text-shadow:none}}
@keyframes tf-spark{0%{left:0;opacity:1}42%{left:100%;opacity:1}44%,100%{left:100%;opacity:0}}
.tf-stamp{color:var(--tc);border:1.5px solid currentColor;padding:1px 6px;border-radius:3px;transform:rotate(-3deg);text-shadow:0 0 1px var(--tc),.5px .5px 0 color-mix(in srgb,var(--tc) 50%,transparent);animation:tf-stamp 6s cubic-bezier(.2,.9,.3,1.2) infinite;margin:2px 0}
@keyframes tf-stamp{0%{transform:scale(2.2) rotate(-14deg);opacity:0}7%{transform:scale(.94) rotate(-3deg);opacity:1}10%,100%{transform:scale(1) rotate(-3deg);opacity:1}}
.tf-orbit{padding:2px 8px;margin:2px 0}.tf-orbit::before{content:'';position:absolute;inset:0;border:1px dashed color-mix(in srgb,var(--tc2) 45%,transparent);border-radius:6px}
.tf-orbit::after{content:'';position:absolute;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:var(--tc2);box-shadow:0 0 6px 1px var(--tc2);left:0;top:0;animation:tf-orb 3.2s linear infinite}
@keyframes tf-orb{0%{left:0;top:0}35%{left:100%;top:0}50%{left:100%;top:100%}85%{left:0;top:100%}100%{left:0;top:0}}
.tf-slice{color:var(--tc)}.tf-slice::before,.tf-slice::after{content:attr(data-t);position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap}
.tf-slice::before{color:#4dd0ff;clip-path:inset(0 0 60% 0);transform:translateX(-2px);animation:tf-sl1 2.6s steps(1) infinite;opacity:.9}.tf-slice::after{color:#ff4d6d;clip-path:inset(55% 0 0 0);transform:translateX(2px);animation:tf-sl2 2.6s steps(1) infinite;opacity:.9}
@keyframes tf-sl1{0%,100%{transform:translateX(0);clip-path:inset(0 0 100% 0)}10%{transform:translateX(-3px);clip-path:inset(10% 0 55% 0)}14%{transform:translateX(2px);clip-path:inset(60% 0 10% 0)}18%{clip-path:inset(0 0 100% 0)}62%{transform:translateX(-2px);clip-path:inset(30% 0 40% 0)}65%{clip-path:inset(0 0 100% 0)}}
@keyframes tf-sl2{0%,100%{transform:translateX(0);clip-path:inset(100% 0 0 0)}11%{transform:translateX(3px);clip-path:inset(50% 0 20% 0)}15%{transform:translateX(-2px);clip-path:inset(5% 0 70% 0)}19%{clip-path:inset(100% 0 0 0)}63%{transform:translateX(2px);clip-path:inset(65% 0 5% 0)}66%{clip-path:inset(100% 0 0 0)}}
.tf-scan{color:var(--tc)}.tf-scan::after{content:'';position:absolute;top:-2px;bottom:-2px;left:0;width:2px;background:var(--tc2);box-shadow:0 0 8px 2px var(--tc2);opacity:0;animation:tf-scan 2.8s ease-in-out infinite}
@keyframes tf-scan{0%{left:0;opacity:0}10%{opacity:1}50%{left:100%;opacity:1}60%,100%{left:100%;opacity:0}}
.tf-scan .ti{animation:tf-lit 2.8s ease-in-out infinite}@keyframes tf-lit{0%,60%,100%{text-shadow:none}35%{text-shadow:0 0 8px var(--tc2)}}
.tf-morse{color:var(--tc)}.tf-morse .tl{animation:tf-mo 2.6s steps(1) infinite;animation-delay:calc(var(--i) * .11s)}.tf-morse::before{content:'';display:inline-block;width:.45em;height:.45em;margin-right:.4em;border-radius:50%;background:var(--tc2);box-shadow:0 0 6px var(--tc2);vertical-align:.05em;animation:xa-blink .55s steps(1) infinite;--o:.15}
@keyframes tf-mo{0%{color:var(--tc2);text-shadow:0 0 7px var(--tc2);opacity:1}9%{color:var(--tc);text-shadow:none;opacity:1}40%,100%{opacity:.55}}
.tf-rainbow .ti{background-image:linear-gradient(90deg,var(--tc),var(--tc2),var(--tc));background-size:200% 100%;animation:tf-hue 5s linear infinite}
@keyframes tf-hue{from{filter:hue-rotate(0)}to{filter:hue-rotate(360deg)}}
/* frames: shapes and overlays */
.eco-art>.eco-av.sm.dec{width:40px;height:40px;margin-top:14px}
.eco-fsv{position:absolute;left:-30%;top:-30%;width:160%;height:160%;z-index:3;pointer-events:none;overflow:visible}
.eco-av.shp-sq .eco-pic{border-radius:22%}.eco-av.shp-sq .eco-ring,.eco-av.shp-sq .eco-glow{border-radius:25%}
.eco-av:is(.fr-gear,.fr-circuit,.fr-dna,.fr-pixel,.fr-film,.fr-perf,.fr-hud,.fr-ripple,.fr-flame,.fr-bolt,.fr-orbit,.fr-bds) .eco-ring{border:0;background:none}
.eco-av.fr-bds .eco-glow{inset:-8px;background:radial-gradient(closest-side,transparent 74%,color-mix(in srgb,var(--c2) 45%,transparent) 86%,transparent 100%);opacity:.55}.eco-av.fr-bds.shp-sq .eco-glow{border-radius:28%}
.eco-av.fr-flame .eco-glow,.eco-av.fr-bolt .eco-glow{inset:-6px;background:radial-gradient(closest-side,transparent 72%,color-mix(in srgb,var(--c1) 55%,transparent) 84%,transparent);opacity:.7}
/* companions */
.eco-comp{position:absolute;left:84px;top:-36px;width:44px;height:44px;z-index:4;filter:drop-shadow(0 5px 6px rgba(0,0,0,.55));animation:xa-bob 3.2s ease-in-out infinite;--dy:-5px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.eco-comp .eco-csv{width:100%;height:100%;display:block;overflow:visible;transition:transform .2s cubic-bezier(.3,1.6,.5,1)}.eco-comp:active .eco-csv,.eco-comp.poke .eco-csv{transform:scale(1.25) rotate(-10deg) translateY(-4px)}
.eco-comp.still{animation:none}.eco-hero.small .eco-comp{top:-30px;width:38px;height:38px}
.eco-mcomp{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(circle at 50% 60%,color-mix(in srgb,var(--rc,#9aa4b2) 22%,transparent),transparent 62%)}.eco-mcomp .eco-csv{width:52%;height:auto;max-height:86%;filter:drop-shadow(0 4px 5px rgba(0,0,0,.5));overflow:visible}
/* ===== moving companions (flight engine in 06-companions-stickers.js): orbit layer by the portrait, roam layer in the banner, page layer ===== */
.eco-hero .eco-comp.mv-orbit,.eco-hero.small .eco-comp.mv-orbit{left:0;top:-34px;width:184px;height:calc(100% + 34px);animation:none;filter:drop-shadow(0 4px 4px rgba(0,0,0,.45));pointer-events:none;cursor:default}
.eco-comp.mv-orbit .eco-csv,.eco-comp.mv-page .eco-csv{width:100%;height:100%;overflow:visible;transition:none}
.eco-comp.mv-orbit .fb,.eco-comp.mv-page .fb{pointer-events:auto;cursor:pointer}
.eco-hero .eco-comp.mv-roam,.eco-hero.small .eco-comp.mv-roam{left:0;top:0;width:100%;height:86px;overflow:hidden;animation:none;filter:none;pointer-events:none;z-index:2;cursor:default}.eco-hero.small .eco-comp.mv-roam{height:64px}
@media (min-width:640px){.eco-hero:not(.small)>.eco-ban.eco-scb+.eco-comp.mv-roam{height:118px}}
.eco-comp.mv-roam .eco-csv{width:100%;height:100%;overflow:hidden;transition:none}
.eco-comp.mv-page{position:absolute;z-index:20;width:0;height:0;animation:none;filter:none;pointer-events:none;cursor:default}
.eco-comp.poke .eco-csv.k-fly,.eco-comp:active .eco-csv.k-fly{transform:none}
.eco-mcomp .eco-csv.k-tile{width:100%;height:100%;max-height:none;overflow:hidden}
/* ===== end moving companions ===== */
/* stickers */
.eco-stk{position:relative;z-index:2;display:flex;flex-wrap:wrap;gap:4px 2px;padding:0 14px 12px;margin-top:-6px}
.eco-st{display:block;width:44px;height:44px;transform:rotate(var(--tilt,0deg));transition:transform .2s}.eco-st:active{transform:rotate(0) scale(1.15)}.eco-st .eco-ssv{width:100%;height:100%;display:block;overflow:visible}
.eco-mstk{position:absolute;inset:0;display:grid;place-items:center}.eco-mstk .eco-ssv{width:58%;height:auto;max-height:88%;transform:rotate(-6deg);overflow:visible}
/* badges as medals */
.eco-bdg.svgb{background:none;border:0;overflow:visible}.eco-bdg.svgb .eco-bsv{width:100%;height:100%;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}.eco-bdg.svgb b{display:none}
/* profile effects */
.eco-fx[class*=" k-"] i{left:var(--x);top:var(--y);width:var(--s);height:var(--s);background:var(--c);box-shadow:0 0 6px var(--c);opacity:.55}
.eco-fx.k-snow i{background:#fff;box-shadow:0 0 4px rgba(255,255,255,.8)}
.eco-fx.k-bubbles i{background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.8),transparent 45%);border:1px solid var(--c);box-shadow:none;width:calc(var(--s) * 1.8);height:calc(var(--s) * 1.8)}
.eco-fx.k-binary i{background:none;box-shadow:none;width:auto;height:auto;border-radius:0;font:700 11px var(--mono,monospace);color:var(--c);text-shadow:0 0 6px var(--c)}
.eco-fx.k-stars i{border-radius:0;clip-path:polygon(50% 0,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 39%);width:calc(var(--s) * 2.2);height:calc(var(--s) * 2.2);box-shadow:none}
.eco-fx.k-sparks i{border-radius:2px;width:2px;height:calc(var(--s) * 3);transform:rotate(var(--r))}
.eco-fx.k-confetti i{border-radius:1px;height:calc(var(--s) * .55);box-shadow:none;transform:rotate(var(--r))}
.eco-fx.k-pixels i{border-radius:0;box-shadow:none;opacity:.7}
.eco-fx.k-pings i{background:none;border:1.5px solid var(--c);width:calc(var(--s) * 3);height:calc(var(--s) * 3)}
.eco-fx.k-rain i{border-radius:1px;width:1.2px;height:calc(var(--s) * 3);transform:rotate(14deg);box-shadow:none;opacity:.45}
.eco-fx.k-petals i{border-radius:80% 0 80% 0;box-shadow:none;width:calc(var(--s) * 1.6);transform:rotate(var(--r));opacity:.75}
.an-fx:is(.k-embers,.k-bubbles,.k-sparks) i{top:auto;bottom:0;animation:xf-rise var(--t) ease-out var(--d) infinite}
.an-fx:is(.k-snow,.k-confetti,.k-petals) i{top:-14px;animation:xf-fall var(--t) linear var(--d) infinite}
.an-fx.k-binary i{top:-14px;animation:xf-drop var(--t) linear var(--d) infinite}
.an-fx.k-rain i{top:-14px;animation:xf-rain calc(var(--t) * .3) linear var(--d) infinite}
.an-fx.k-stars i{animation:xf-tw calc(var(--t) * .6) ease-in-out var(--d) infinite alternate}
.an-fx.k-pixels i{animation:xa-blink calc(var(--t) * .4) steps(1) var(--d) infinite;--o:0}
.an-fx.k-pings i{animation:xf-ping var(--t) ease-out var(--d) infinite}
@keyframes xf-rise{0%{transform:translate(0,0) rotate(var(--r,0)) scale(1);opacity:0}15%{opacity:.95}100%{transform:translate(var(--dx),-130px) rotate(var(--r,0)) scale(.35);opacity:0}}
@keyframes xf-rain{0%{transform:translate(0,0) rotate(14deg);opacity:0}10%{opacity:.6}100%{transform:translate(-52px,210px) rotate(14deg);opacity:0}}
@keyframes xf-drop{0%{transform:translate(0,0);opacity:0}10%{opacity:.85}100%{transform:translate(var(--dx),210px);opacity:0}}
@keyframes xf-fall{0%{transform:translate(0,0) rotate(var(--r,0));opacity:0}10%{opacity:.85}100%{transform:translate(var(--dx),210px) rotate(calc(var(--r,0deg) + 300deg));opacity:0}}
@keyframes xf-tw{from{transform:scale(.3);opacity:.2}to{transform:scale(1.1);opacity:1}}
@keyframes xf-ping{0%{transform:scale(.2);opacity:.9}100%{transform:scale(2.4);opacity:0}}
.eco-mfx .eco-fx[class*=" k-"] i{opacity:.8}
/* theme ambients (static layers; amb-anim moves them when the budget allows) */
.eco-theme[class*=" amb-"]{background-color:var(--ts)}
.amb-stars{background-image:radial-gradient(1.2px 1.2px at 20px 30px,#fff,transparent),radial-gradient(1px 1px at 90px 80px,rgba(255,255,255,.7),transparent),radial-gradient(1.4px 1.4px at 150px 20px,color-mix(in srgb,var(--ta) 80%,#fff),transparent),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%);background-size:180px 120px,180px 120px,180px 120px,auto}
.amb-grid{background-image:linear-gradient(color-mix(in srgb,var(--ta) 12%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--ta) 12%,transparent) 1px,transparent 1px),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%);background-size:22px 22px,22px 22px,auto}
.amb-scan{background-image:repeating-linear-gradient(0deg,color-mix(in srgb,var(--ta) 7%,transparent) 0 1px,transparent 1px 4px),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%)}
.amb-aurora{background-image:radial-gradient(120% 40% at 20% 0%,color-mix(in srgb,var(--ta) 35%,transparent),transparent 60%),radial-gradient(90% 35% at 80% 6%,rgba(122,125,255,.3),transparent 60%),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%);background-size:200% 100%,200% 100%,auto}
.amb-embers{background-image:radial-gradient(2px 2px at 30px 90px,#ffb347,transparent),radial-gradient(1.5px 1.5px at 120px 40px,#ff7a3c,transparent),radial-gradient(1.8px 1.8px at 200px 140px,#ffd36b,transparent),radial-gradient(120% 50% at 50% 100%,rgba(255,90,42,.25),transparent 60%),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%);background-size:240px 180px,240px 180px,240px 180px,auto,auto}
.amb-rain{background-image:repeating-linear-gradient(104deg,transparent 0 14px,color-mix(in srgb,var(--ta) 10%,transparent) 14px 15px),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%)}
.amb-hex{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='48'%3E%3Cpath d='M14 0l14 8v16l-14 8-14-8V8zM14 32v16' fill='none' stroke='%23ffffff' stroke-opacity='.06'/%3E%3C/svg%3E"),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%)}
.amb-circuit{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='.07' stroke-width='1.4'%3E%3Cpath d='M0 20h40l10 10h30M60 0v40l10 10v70M120 80H90l-10 10H20M30 120V90'/%3E%3C/g%3E%3Cg fill='%23ffffff' fill-opacity='.1'%3E%3Ccircle cx='80' cy='30' r='3'/%3E%3Ccircle cx='20' cy='90' r='3'/%3E%3Ccircle cx='70' cy='50' r='2'/%3E%3C/g%3E%3C/svg%3E"),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%)}
.amb-nebula{background-image:radial-gradient(60% 40% at 15% 10%,rgba(199,125,255,.28),transparent 70%),radial-gradient(50% 40% at 90% 30%,rgba(77,208,255,.22),transparent 70%),radial-gradient(1.2px 1.2px at 40px 50px,#fff,transparent),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%);background-size:auto,auto,140px 110px,auto}
.amb-topo{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='.06'%3E%3Cpath d='M80 30c30 0 50 20 46 48s-30 46-56 40-40-30-34-56 14-32 44-32z'/%3E%3Cpath d='M80 50c18 0 30 12 28 30s-20 28-34 24-24-18-20-34 8-20 26-20z'/%3E%3Cpath d='M80 68c8 0 12 6 11 13s-8 11-14 9-9-7-7-13 3-9 10-9z'/%3E%3C/g%3E%3C/svg%3E"),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%)}
.amb-noir{background-image:repeating-linear-gradient(115deg,rgba(255,255,255,.025) 0 30px,transparent 30px 60px),radial-gradient(120% 60% at 70% 0%,rgba(255,255,255,.08),transparent 60%),linear-gradient(170deg,var(--tb1),var(--tb2) 40%,var(--ts) 75%)}
.amb-anim.amb-aurora{animation:xt-aur 14s ease-in-out infinite alternate}@keyframes xt-aur{to{background-position:100% 0,0 0,0 0}}
.amb-anim.amb-rain{animation:xt-rain 1.2s linear infinite}@keyframes xt-rain{to{background-position:-15px 60px,0 0}}
.amb-anim.amb-stars{animation:xt-stars 40s linear infinite}@keyframes xt-stars{to{background-position:-180px 0,-180px 0,-180px 0,0 0}}
.amb-anim.amb-scan{animation:xt-scan 2s linear infinite}@keyframes xt-scan{to{background-position:0 4px,0 0}}
/* card patterns (card skins, banners' base pattern) */
.pat-hex{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='24'%3E%3Cpath d='M7 0l7 4v8l-7 4-7-4V4zM7 16v8' fill='none' stroke='%23ffffff' stroke-opacity='.16'/%3E%3C/svg%3E")}
.pat-circuit{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='.2' stroke-width='1.2'%3E%3Cpath d='M0 14h26l8 8h22M46 0v22M80 54H58l-8 8H14M24 80V62'/%3E%3C/g%3E%3Cg fill='%23ffffff' fill-opacity='.3'%3E%3Ccircle cx='56' cy='22' r='2.4'/%3E%3Ccircle cx='14' cy='62' r='2.4'/%3E%3Ccircle cx='46' cy='22' r='1.6'/%3E%3C/g%3E%3C/svg%3E")}
.pat-blueprint{background:linear-gradient(rgba(255,255,255,.08) 1px,transparent 1px) 0 0/6px 6px,linear-gradient(90deg,rgba(255,255,255,.08) 1px,transparent 1px) 0 0/6px 6px,linear-gradient(rgba(255,255,255,.18) 1px,transparent 1px) 0 0/30px 30px,linear-gradient(90deg,rgba(255,255,255,.18) 1px,transparent 1px) 0 0/30px 30px}
.pat-holo{background:linear-gradient(125deg,rgba(255,122,217,.4),rgba(255,211,107,.3),rgba(127,227,194,.35),rgba(107,198,255,.4),rgba(197,139,255,.35),rgba(255,122,217,.4)) 0 0/300% 300%}
.pat-brushed{background:repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 1px,transparent 1px 2px,rgba(0,0,0,.06) 2px 3px),linear-gradient(100deg,transparent 30%,rgba(255,255,255,.14) 45%,transparent 60%)}
.pat-kraft{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Cg stroke='%23000' stroke-opacity='.18' stroke-width='.6'%3E%3Cpath d='M3 5l5 1M20 12l4-1M30 30l6 1M8 28l3 2M26 20l5 0M14 36l4-1'/%3E%3C/g%3E%3Cg stroke='%23fff' stroke-opacity='.12' stroke-width='.6'%3E%3Cpath d='M12 8l4 1M34 6l3 2M4 18l5-1M22 32l4 1'/%3E%3C/g%3E%3C/svg%3E")}
.pat-topo{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='.16'%3E%3Cpath d='M60 18c26 0 40 18 36 40s-24 38-46 32-32-24-28-46 12-26 38-26z'/%3E%3Cpath d='M60 36c14 0 22 10 20 24s-14 22-26 18-18-14-16-26 6-16 22-16z'/%3E%3Cpath d='M60 52c5 0 8 4 7 9s-6 8-10 6-6-5-5-9 2-6 8-6z'/%3E%3C/g%3E%3C/svg%3E")}
.pat-rivets{background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.4) 1.3px,rgba(0,0,0,.45) 1.9px,transparent 2.6px) 0 0/22px 22px,repeating-linear-gradient(0deg,rgba(255,255,255,.04) 0 1px,transparent 1px 3px)}
.pat-camo{background:radial-gradient(30% 22% at 20% 30%,rgba(0,0,0,.28),transparent 70%),radial-gradient(26% 20% at 70% 60%,rgba(255,255,255,.08),transparent 70%),radial-gradient(22% 30% at 45% 85%,rgba(0,0,0,.25),transparent 70%),radial-gradient(20% 18% at 85% 15%,rgba(0,0,0,.2),transparent 70%)}
.pat-redact{background:linear-gradient(90deg,rgba(0,0,0,.6) 0 46%,transparent 46%) 14px 22px/120px 6px no-repeat,linear-gradient(90deg,rgba(0,0,0,.6) 0 70%,transparent 70%) 40px 40px/90px 6px no-repeat,linear-gradient(90deg,rgba(0,0,0,.6) 0 60%,transparent 60%) 20px 70%/110px 6px no-repeat,repeating-linear-gradient(0deg,transparent 0 9px,rgba(255,255,255,.05) 9px 10px)}
.pat-nebula{background:radial-gradient(60% 50% at 25% 30%,rgba(199,125,255,.35),transparent 70%),radial-gradient(50% 50% at 80% 70%,rgba(77,208,255,.3),transparent 70%),radial-gradient(1.2px 1.2px at 12px 10px,#fff,transparent) 0 0/40px 34px}
.pat-perf{background:radial-gradient(circle,rgba(0,0,0,.5) 1.8px,transparent 2.3px) 0 0/9px 9px}
.an-holo>.eco-ov[class*=pat-],.eco-mcard.an-holo .eco-pat{animation:xk-holo 6s ease-in-out infinite alternate}@keyframes xk-holo{to{background-position:100% 100%}}
.an-scan .eco-shine{opacity:1;background:linear-gradient(180deg,transparent 45%,color-mix(in srgb,var(--ac) 45%,transparent) 50%,transparent 55%);transform:none;animation:xk-scan 3s linear infinite}@keyframes xk-scan{from{background-position:0 -120px}to{background-position:0 220px}}
.an-scan .eco-shine{background-size:100% 120px;background-repeat:no-repeat}
/* chess boards with a texture */
.eco-mbd i{background:var(--ctx,none),var(--cl)}.eco-mbd i.d{background:var(--ctx,none),var(--cd)}
@media (prefers-reduced-motion:reduce){:is(.eco-sc,.eco-fsv,.eco-csv,.eco-ssv,.eco-bsv) *,.tf,.tf *,.tf::before,.tf::after,.eco-comp,.an-fx i,.amb-anim{animation:none!important}}
`;
  (function inject() { if (document.getElementById('ecofx-css')) return; const s = document.createElement('style'); s.id = 'ecofx-css'; s.textContent = CSS; document.head.appendChild(s); })();
  window.EcoFX = { scene, sceneAnim, scenes: () => Object.keys(SC), title, TFX, frame, FK, DECOR, companion, compHost, compWhere, compMove: moveOf, COMP: COMP_K, sticker, STK: STK_K, badge, effect, FXK, AMB, boardTex, TEX: Object.keys(TEX), version: 1 };
})();
