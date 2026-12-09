/* BIB Cinema v2 · deep-sea background shared by waiting.html, outro.html and outro-pip.html.
   One <canvas> for the animation (+ one static canvas for the dithered water gradient), drawn with
   requestAnimationFrame, paused when the page is hidden, and with an automatic quality fallback.
   World units = the 1920×1080 #stage of each scene, so things placed here line up with the HUD
   at any screen ratio (16:9, 4:3, 21:9): the water simply continues into the extra borders.

   Usage (in a scene):  const sea = BibSea.start({ stage: el, floorY: 912, chestPref: 1000 });
                        sea.avoid(BibSea.rectsIn(activeSceneEl, stageEl));   // keeps the chest / fish off the text
   URL: ?lite=1 forces the light mode, ?quality=0|1|2 forces a level, ?seastats=1 shows the fps counter. */
(function () {
  'use strict';
  var SW = 1920, SH = 1080, P = 2400;          // P = period of the tiling sea-floor layers (world px)
  var TAU = Math.PI * 2;

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function hex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function mixc(a, b, t) { a = hex(a); b = hex(b); return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  var LEVELS = [
    { scale: 1.00, snow: 1.00, rays: 7, seg: 8, cap: 0 },
    { scale: 0.80, snow: 0.55, rays: 5, seg: 6, cap: 0 },
    { scale: 0.62, snow: 0.30, rays: 3, seg: 5, cap: 30 }
  ];

  function start(opt) {
    opt = opt || {};
    var q = new URLSearchParams(location.search);
    var level = q.get('lite') === '1' ? 2 : 0;
    if (q.get('quality') != null && q.get('quality') !== '') level = clamp(+q.get('quality') | 0, 0, 2);
    var adaptive = q.get('quality') == null;          // a forced level never changes by itself
    var floorY = opt.floorY || 912;                     // world y of the front sea-floor line
    var chestPref = opt.chestPref != null ? opt.chestPref : 1000;
    var chestOn = opt.chest !== false;
    var tint = opt.tint || 'waiting'; var DBG = q.get('seadbg') || '';
    var CHEST_SC = opt.chestScale || 0.82, CHEST_CLEAR = opt.chestClear || 140;   // chest size / free height needed above the floor

    // ---------- DOM: two fixed canvases behind the stage ----------
    var bg = document.createElement('canvas'), cv = document.createElement('canvas');
    [bg, cv].forEach(function (c, i) {
      c.className = 'bib-sea-' + (i ? 'fx' : 'bg');
      c.setAttribute('aria-hidden', 'true');
      c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:0;display:block';
      document.body.insertBefore(c, document.body.firstChild);
    });
    document.body.insertBefore(bg, cv);
    var bx = bg.getContext('2d', { willReadFrequently: true }), cx = cv.getContext('2d');

    var W = 0, H = 0, k = 1, ox = 0, oy = 0, s = 1, ps = 1, x0 = 0, x1 = SW, y0 = 0, y1 = SH;
    var sprites = {}, layers = [], snow = [], bubbles = [], fish = [], sparks = [];
    var avoidRects = [];
    var chest = { x: chestPref, target: chestPref, a: 1, hidden: false };

    // ---------- static water: gradient + glows + dither (drawn once per resize) ----------
    function drawWater() {
      bg.width = Math.max(1, Math.round(W)); bg.height = Math.max(1, Math.round(H));
      var g = bx.createLinearGradient(0, 0, 0, H);
      var stops = tint === 'outro'
        ? [[0, '#0c6577'], [0.2, '#0a4d68'], [0.45, '#083457'], [0.7, '#051c38'], [0.88, '#031127'], [1, '#020812']]
        : [[0, '#0e7283'], [0.18, '#0b5671'], [0.42, '#08395c'], [0.68, '#05203f'], [0.86, '#03122a'], [1, '#020812']];
      stops.forEach(function (st) { g.addColorStop(st[0], st[1]); });
      bx.fillStyle = g; bx.fillRect(0, 0, W, H);
      // light from the surface (top, a bit right of centre) + a deep brand-blue glow on the left
      var r1 = bx.createRadialGradient(W * 0.62, -H * 0.08, 0, W * 0.62, -H * 0.08, H * 1.05);
      r1.addColorStop(0, 'rgba(150,240,235,0.30)'); r1.addColorStop(0.45, 'rgba(70,190,210,0.10)'); r1.addColorStop(1, 'rgba(40,140,180,0)');
      bx.fillStyle = r1; bx.fillRect(0, 0, W, H);
      var r2 = bx.createRadialGradient(W * 0.18, H * 0.72, 0, W * 0.18, H * 0.72, H * 0.75);
      r2.addColorStop(0, 'rgba(31,116,204,0.22)'); r2.addColorStop(1, 'rgba(31,116,204,0)');
      bx.fillStyle = r2; bx.fillRect(0, 0, W, H);
      // dither: ±2 levels of triangular noise so projectors don't show bands in the dark blues
      try {
        var img = bx.getImageData(0, 0, bg.width, bg.height), d = img.data, r = rng(7);
        for (var i = 0; i < d.length; i += 4) {
          var n = (r() + r() - 1) * 2.2;
          d[i] = d[i] + n; d[i + 1] = d[i + 1] + n; d[i + 2] = d[i + 2] + n * 1.2;
        }
        bx.putImageData(img, 0, 0);
      } catch (e) {}
    }

    // ---------- sprites (pre-rendered, blurred once) ----------
    function sprite(w, h, pad, blur, draw) {
      var c = canvas((w + pad * 2) * ps, (h + pad * 2) * ps), g = c.getContext('2d');
      g.scale(ps, ps); g.translate(pad, pad);
      if (blur > 0) g.filter = 'blur(' + (blur * ps).toFixed(2) + 'px)';
      draw(g);
      return { c: c, w: w + pad * 2, h: h + pad * 2, pad: pad };
    }
    function buildSprites() {
      // light shaft: bright at the top, fading down, soft sides
      sprites.ray = sprite(200, 1500, 0, 0, function (g) {
        var v = g.createLinearGradient(0, 0, 0, 1500);
        v.addColorStop(0, 'rgba(170,245,255,0.95)'); v.addColorStop(0.35, 'rgba(140,225,255,0.45)'); v.addColorStop(1, 'rgba(120,210,255,0)');
        g.fillStyle = v; g.fillRect(0, 0, 200, 1500);
        g.globalCompositeOperation = 'destination-in';
        var hgr = g.createLinearGradient(0, 0, 200, 0);
        hgr.addColorStop(0, 'rgba(0,0,0,0)'); hgr.addColorStop(0.5, 'rgba(0,0,0,1)'); hgr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = hgr; g.fillRect(0, 0, 200, 1500);
      });
      // marine snow: small (almost sharp) and large (soft bokeh)
      sprites.snowS = sprite(6, 6, 0, 0, function (g) { var r = g.createRadialGradient(3, 3, 0, 3, 3, 3); r.addColorStop(0, 'rgba(225,245,255,1)'); r.addColorStop(0.45, 'rgba(210,240,255,0.65)'); r.addColorStop(1, 'rgba(200,235,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 6, 6); });
      sprites.snowL = sprite(22, 22, 0, 0, function (g) { var r = g.createRadialGradient(11, 11, 0, 11, 11, 11); r.addColorStop(0, 'rgba(210,240,255,0.75)'); r.addColorStop(0.55, 'rgba(190,230,255,0.25)'); r.addColorStop(1, 'rgba(180,225,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 22, 22); });
      sprites.bubble = sprite(16, 16, 1, 0, function (g) {
        g.strokeStyle = 'rgba(200,236,255,0.75)'; g.lineWidth = 1.3; g.beginPath(); g.arc(8, 8, 7, 0, TAU); g.stroke();
        var r = g.createRadialGradient(5.5, 5, 0, 8, 8, 8); r.addColorStop(0, 'rgba(255,255,255,0.55)'); r.addColorStop(0.5, 'rgba(160,215,255,0.10)'); r.addColorStop(1, 'rgba(120,190,255,0.04)');
        g.fillStyle = r; g.beginPath(); g.arc(8, 8, 7, 0, TAU); g.fill();
      });
      sprites.glow = sprite(240, 240, 0, 0, function (g) { var r = g.createRadialGradient(120, 120, 0, 120, 120, 120); r.addColorStop(0, 'rgba(255,240,170,0.95)'); r.addColorStop(0.35, 'rgba(255,212,90,0.40)'); r.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 240, 240); });
      // far silhouettes (dark, blurred = far away in the haze)
      sprites.whale = sprite(700, 230, 30, 7, function (g) {
        g.fillStyle = 'rgba(2,18,34,0.40)';
        g.beginPath();
        g.moveTo(40, 120); g.bezierCurveTo(60, 40, 260, 18, 420, 52); g.bezierCurveTo(520, 72, 580, 98, 610, 112);
        g.lineTo(690, 60); g.bezierCurveTo(680, 100, 676, 120, 700, 168); g.lineTo(612, 140);
        g.bezierCurveTo(560, 168, 420, 196, 260, 190); g.bezierCurveTo(130, 186, 30, 170, 40, 120); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(230, 172); g.bezierCurveTo(250, 220, 300, 232, 330, 226); g.bezierCurveTo(300, 210, 290, 190, 280, 176); g.fill();
      });
      sprites.sub = sprite(520, 150, 24, 4, function (g) {
        g.fillStyle = 'rgba(2,16,30,0.55)';
        g.beginPath(); g.moveTo(40, 92); g.bezierCurveTo(40, 58, 90, 52, 140, 52); g.lineTo(420, 56); g.bezierCurveTo(470, 60, 500, 78, 500, 96); g.bezierCurveTo(500, 114, 470, 128, 420, 130); g.lineTo(140, 132); g.bezierCurveTo(90, 132, 40, 126, 40, 92); g.closePath(); g.fill();
        g.fillRect(250, 22, 90, 34); g.fillRect(300, 0, 7, 24); g.fillRect(300, 0, 26, 6);
        g.beginPath(); g.moveTo(40, 92); g.lineTo(8, 60); g.lineTo(14, 92); g.lineTo(8, 124); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,214,120,0.35)';
        [170, 220, 380, 430].forEach(function (x) { g.beginPath(); g.arc(x, 90, 6, 0, TAU); g.fill(); });
      });
      sprites.school = sprite(440, 200, 16, 2.2, function (g) {
        var r = rng(31); g.fillStyle = 'rgba(6,30,52,0.48)';
        for (var i = 0; i < 52; i++) {
          var a = r() * TAU, rad = Math.sqrt(r()), x = 220 + Math.cos(a) * rad * 205, y = 100 + Math.sin(a) * rad * 80, sc = 0.6 + r() * 0.6;
          g.save(); g.translate(x, y); g.scale(sc, sc);
          g.beginPath(); g.moveTo(-12, 0); g.quadraticCurveTo(0, -7, 12, 0); g.quadraticCurveTo(0, 7, -12, 0); g.moveTo(12, 0); g.lineTo(19, -5); g.lineTo(19, 5); g.closePath(); g.fill();
          g.restore();
        }
      });
    }

    // ---------- 3 parallax floor layers ----------
    var LAYER_DEF = [
      { name: 'far', y: floorY - 120, amp: 38, depth: 190, speed: 5, sway: 6, fill: '#0a3150', rim: 'rgba(90,170,210,0.10)', weeds: 12, wh: [50, 110], wcol: ['#0e4560', '#0d3e5c', '#104a63'], walpha: 0.85, rocks: 7, seed: 11 },
      { name: 'mid', y: floorY - 50, amp: 22, depth: 160, speed: 12, sway: 12, fill: '#06213a', rim: 'rgba(110,200,220,0.14)', weeds: 9, wh: [60, 125], wcol: ['#0f5160', '#145a52', '#28406a'], walpha: 0.8, rocks: 6, seed: 23 },
      { name: 'near', y: floorY, amp: 10, depth: 260, speed: 0, sway: 16, fill: '#03111f', rim: 'rgba(120,190,230,0.30)', weeds: 0, wh: [0, 0], wcol: [], walpha: 1, rocks: 5, seed: 41 }
    ];
    function ridge(L, x) { var u = x / P * TAU; return L.y + Math.sin(u * 2 + L.seed) * L.amp * 0.6 + Math.sin(u * 5 + L.seed * 1.7) * L.amp * 0.3 + Math.sin(u * 11 + L.seed * 0.3) * L.amp * 0.12; }
    function buildLayers() {
      layers = LAYER_DEF.map(function (D) {
        var r = rng(D.seed), L = Object.assign({}, D);
        var top = L.y - L.amp - 70, bottom = L.name === 'near' ? Math.max(SH, y1) + 40 : L.y + L.depth;
        L.top = top; L.bottom = bottom;
        var hgt = bottom - top;
        var c = canvas(P * ps, hgt * ps), g = c.getContext('2d');
        g.scale(ps, ps); g.translate(0, -top);
        // rocks (drawn first, they sit on the ridge)
        for (var i = 0; i < L.rocks; i++) {
          var rx = r() * P, rw = 60 + r() * (L.name === 'near' ? 150 : 120), rh = 24 + r() * (L.name === 'near' ? 50 : 60);
          if (L.name === 'near' && rx > 260 && rx < 1660) { rw *= 0.5; rh *= 0.45; }   // keep the middle of the screen low
          [-P, 0, P].forEach(function (off) {
            var x = rx + off, by = ridge(L, rx) + 8;
            g.fillStyle = mixc(L.fill.length === 7 ? L.fill : '#06213a', '#000000', 0.15);
            g.beginPath(); g.moveTo(x - rw / 2, by);
            g.bezierCurveTo(x - rw / 2, by - rh * 0.7, x - rw * 0.2, by - rh, x + rw * 0.05, by - rh);
            g.bezierCurveTo(x + rw * 0.35, by - rh * 0.95, x + rw / 2, by - rh * 0.5, x + rw / 2, by);
            g.closePath(); g.fill();
            g.strokeStyle = L.rim; g.lineWidth = 2; g.beginPath();
            g.moveTo(x - rw * 0.35, by - rh * 0.72); g.bezierCurveTo(x - rw * 0.15, by - rh * 0.98, x + rw * 0.1, by - rh * 1.0, x + rw * 0.3, by - rh * 0.8); g.stroke();
          });
        }
        // ground
        var gg = g.createLinearGradient(0, L.y - L.amp, 0, bottom);
        if (L.name === 'near') { gg.addColorStop(0, '#0b2a45'); gg.addColorStop(0.08, '#061a2e'); gg.addColorStop(0.4, '#03101f'); gg.addColorStop(1, '#01060d'); }
        else { gg.addColorStop(0, L.fill); gg.addColorStop(1, mixc(L.fill, '#020812', 0.6)); }
        g.fillStyle = gg; g.beginPath(); g.moveTo(-4, bottom);
        for (var x = -4; x <= P + 4; x += 12) g.lineTo(x, ridge(L, x));
        g.lineTo(P + 4, bottom); g.closePath(); g.fill();
        g.strokeStyle = L.rim; g.lineWidth = L.name === 'near' ? 2.5 : 1.5; g.beginPath();
        for (x = -4; x <= P + 4; x += 12) { if (x === -4) g.moveTo(x, ridge(L, x)); else g.lineTo(x, ridge(L, x)); }
        g.stroke();
        if (L.name === 'near') {
          // sand speckles + a few starfish/shells on the front floor
          for (i = 0; i < 260; i++) { var sx = r() * P, sy = ridge(L, sx) + 6 + r() * 70; g.fillStyle = 'rgba(140,190,220,' + (0.04 + r() * 0.08).toFixed(3) + ')'; g.fillRect(sx, sy, 2, 2); }
          [[1890, '#ff8a5a'], [2150, '#ffb15a'], [2330, '#ff8a5a']].forEach(function (st) {
            var x = st[0], y = ridge(L, x) + 10; g.save(); g.translate(x, y); g.fillStyle = st[1]; g.globalAlpha = 0.85; g.beginPath();
            for (var p = 0; p < 10; p++) { var a = -Math.PI / 2 + p * Math.PI / 5, rr = p % 2 ? 4 : 10; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.75); }
            g.closePath(); g.fill(); g.restore();
          });
        }
        L.img = c;
        // swaying weeds (animated each frame): positions inside the period
        L.strands = [];
        var n = L.weeds;
        for (i = 0; i < n; i++) {
          var wx = (i + r() * 0.8) / n * P, h = L.wh[0] + r() * (L.wh[1] - L.wh[0]);
          L.strands.push({ x: wx, h: h, w: 5 + r() * 7, ph: r() * TAU, sp: 0.5 + r() * 0.5, col: L.wcol[i % L.wcol.length], lean: (r() - 0.5) * 0.25 });
        }
        if (L.name === 'near') {
          // tall brand-coloured kelp only at the screen edges (frame the picture, never behind the text)
          var cols = ['#c9603f', '#e0704f', '#8e44ad', '#a24fc0', '#2f9c7c', '#3fae8a'];
          var spots = [[-60, 230], [-20, 170], [30, 250], [75, 150], [1830, 240], [1868, 170], [1905, 260], [1960, 190], [2040, 230], [2120, 200], [2200, 250], [2280, 180], [2350, 220]];
          spots.forEach(function (sp, j) { L.strands.push({ x: (sp[0] + P) % P, h: sp[1], w: 9 + r() * 6, ph: r() * TAU, sp: 0.45 + r() * 0.35, col: cols[j % cols.length], lean: (r() - 0.5) * 0.2, bright: 1 }); });
          // short tufts along the middle (stay under the chest line)
          for (i = 0; i < 16; i++) L.strands.push({ x: 160 + r() * 1600, h: 18 + r() * 26, w: 4 + r() * 3, ph: r() * TAU, sp: 0.7 + r() * 0.5, col: ['#1d5a55', '#245b6e', '#3a3f7a'][i % 3], lean: (r() - 0.5) * 0.3 });
        }
        L.off = 0;
        return L;
      });
    }

    function drawStrand(L, st, ox2, t, segs) {
      var bx2 = st.x + ox2, by = ridge(L, st.x) + 6, h = st.h, n = segs;
      if (bx2 < x0 - 80 || bx2 > x1 + 80) return;
      var ang = st.lean, px = bx2, py = by, left = [], right = [];
      for (var i = 0; i <= n; i++) {
        var f = i / n;
        if (i > 0) {
          ang += Math.sin(t * st.sp + st.ph + f * 2.2) * 0.075 * (1 + f) + st.lean * 0.04;
          px += Math.sin(ang) * h / n; py -= Math.cos(ang) * h / n;
        }
        var w = st.w * (1 - f * 0.85) + 0.6, nx = Math.cos(ang) * w, ny = Math.sin(ang) * w;
        left.push(px - nx, py - ny); right.push(px + nx, py + ny);
      }
      cx.fillStyle = st.col;
      cx.beginPath(); cx.moveTo(left[0], left[1]);
      for (i = 2; i < left.length; i += 2) cx.lineTo(left[i], left[i + 1]);
      for (i = right.length - 2; i >= 0; i -= 2) cx.lineTo(right[i], right[i + 1]);
      cx.closePath(); cx.fill();
    }

    // ---------- moving things ----------
    function buildMovers() {
      var r = rng(99), area = (x1 - x0) * (y1 - y0) / (SW * SH), lv = LEVELS[level];
      snow = [];
      var nS = Math.round(150 * area * lv.snow), nL = Math.round(34 * area * lv.snow);
      for (var i = 0; i < nS + nL; i++) {
        var big = i >= nS;
        snow.push({ x: x0 + r() * (x1 - x0), y: y0 + r() * (y1 - y0), vy: (big ? 10 : 5) + r() * (big ? 16 : 12), vx: (r() - 0.5) * 6, ph: r() * TAU, f: 0.2 + r() * 0.6, a: big ? 0.18 + r() * 0.22 : 0.25 + r() * 0.5, sz: big ? 0.8 + r() * 1.1 : 0.6 + r() * 0.9, big: big });
      }
      bubbles = [];
      fish = [
        { col: '#ffb15a', y: floorY - 52, v: -62, x: 1500, sc: 1.15, ph: 0, a: 1 },
        { col: '#7fe3c2', y: floorY - 30, v: 48, x: 300, sc: 0.95, ph: 1.7, a: 1 },
        { col: '#ffd36b', y: floorY - 70, v: 74, x: -300, sc: 0.85, ph: 3.1, a: 1 }
      ];
    }

    var far = [
      { s: 'whale', x: 1250, y: 250, v: -9, bob: 10, bp: 0.11 },
      { s: 'sub', x: 160, y: 520, v: 13, bob: 6, bp: 0.17 },
      { s: 'school', x: 620, y: 150, v: -21, bob: 16, bp: 0.23 }
    ];

    function resize() {
      W = window.innerWidth || SW; H = window.innerHeight || SH;
      k = Math.min(W / SW, H / SH); ox = (W - SW * k) / 2; oy = (H - SH * k) / 2;
      x0 = -ox / k; x1 = (W - ox) / k; y0 = -oy / k; y1 = (H - oy) / k;
      var dpr = Math.min(window.devicePixelRatio || 1, opt.dprCap || 1.5);
      s = dpr * LEVELS[level].scale; ps = s * k;
      cv.width = Math.max(1, Math.round(W * s)); cv.height = Math.max(1, Math.round(H * s));
      drawWater(); buildSprites(); buildLayers(); buildMovers();
    }

    function blit(sp, x, y, a, sc) {
      sc = sc || 1; cx.globalAlpha = a;
      cx.drawImage(sp.c, x - sp.pad * sc, y - sp.pad * sc, sp.w * sc, sp.h * sp.c.height / sp.c.height * sc);
    }

    function inAvoid(x, y, m) {
      for (var i = 0; i < avoidRects.length; i++) { var R = avoidRects[i]; if (x > R[0] - m && x < R[2] + m && y > R[1] - m && y < R[3] + m) return true; }
      return false;
    }

    // ---------- the treasure chest (7 s cycle like v1: closed, opens, glows, closes) ----------
    function lidAngle(t) {
      var p = (t % 7) / 7;
      if (p < 0.24) return 0;
      if (p < 0.34) return -88 * smooth((p - 0.24) / 0.10);
      if (p < 0.38) return -88 + 10 * smooth((p - 0.34) / 0.04);
      if (p < 0.72) return -78;
      if (p < 0.82) return -78 * (1 - smooth((p - 0.72) / 0.10));
      return 0;
    }
    function drawChest(t, sway) {
      if (!chestOn || chest.a <= 0.01) return;
      var wx = chest.x + sway, wy = ridge(layers[2], chest.x) + 14, ang = lidAngle(t) * Math.PI / 180, open = clamp(-ang / (78 * Math.PI / 180), 0, 1);
      var x = 0, y = 0;
      cx.save();
      cx.translate(wx, wy); cx.scale(CHEST_SC, CHEST_SC);
      cx.globalAlpha = chest.a;
      // shadow
      cx.fillStyle = 'rgba(0,0,0,0.45)'; cx.beginPath(); cx.ellipse(x, y + 4, 86, 12, 0, 0, TAU); cx.fill();
      // light beam + glow (behind the box)
      if (open > 0.01) {
        cx.globalCompositeOperation = 'lighter';
        var bgrad = cx.createLinearGradient(0, y - 60, 0, y - 200);
        bgrad.addColorStop(0, 'rgba(255,232,150,' + (0.34 * open * chest.a).toFixed(3) + ')'); bgrad.addColorStop(1, 'rgba(255,232,150,0)');
        cx.fillStyle = bgrad; cx.beginPath(); cx.moveTo(x - 48, y - 58); cx.lineTo(x - 95, y - 200); cx.lineTo(x + 95, y - 200); cx.lineTo(x + 48, y - 58); cx.closePath(); cx.fill();
        blit(sprites.glow, x - 120, y - 170, 0.85 * open * chest.a, 1);
        cx.globalCompositeOperation = 'source-over';
        cx.globalAlpha = chest.a;
      }
      // box
      cx.lineJoin = 'round';
      cx.fillStyle = '#b7791f'; cx.strokeStyle = '#5e3608'; cx.lineWidth = 4;
      cx.beginPath(); cx.moveTo(x - 62, y - 58); cx.lineTo(x + 62, y - 58); cx.lineTo(x + 62, y - 6); cx.quadraticCurveTo(x + 62, y, x + 56, y); cx.lineTo(x - 56, y); cx.quadraticCurveTo(x - 62, y, x - 62, y - 6); cx.closePath(); cx.fill(); cx.stroke();
      cx.fillStyle = '#8a5512'; cx.fillRect(x - 60, y - 30, 120, 6);
      cx.fillStyle = '#e8b54a'; cx.fillRect(x - 44, y - 56, 9, 54); cx.fillRect(x + 35, y - 56, 9, 54);
      // coins inside when open
      if (open > 0.05) {
        cx.fillStyle = 'rgba(255,214,90,' + (0.9 * open).toFixed(3) + ')'; cx.beginPath(); cx.ellipse(x, y - 58, 56, 9 * open, 0, Math.PI, TAU); cx.fill();
      }
      // lid, hinged at the back-left corner
      cx.save(); cx.translate(x - 62, y - 58); cx.rotate(ang);
      cx.fillStyle = '#a0661a'; cx.strokeStyle = '#5e3608'; cx.lineWidth = 4;
      cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -16); cx.bezierCurveTo(0, -46, 124, -46, 124, -16); cx.lineTo(124, 0); cx.closePath(); cx.fill(); cx.stroke();
      cx.fillStyle = '#e8b54a'; cx.fillRect(16, -38, 9, 38); cx.fillRect(99, -38, 9, 38);
      cx.fillStyle = '#ffd36b'; cx.fillRect(55, -10, 14, 14);
      cx.restore();
      cx.restore();
      // sparkles + bubbles while open
      x = wx; y = wy - 58 * CHEST_SC + 58;
      if (open > 0.6 && Math.random() < 0.18 * LEVELS[level].snow + 0.04) sparks.push({ x: x + (Math.random() - 0.5) * 80, y: y - 62, v: 30 + Math.random() * 40, life: 0, max: 1.2 + Math.random() });
      if (open > 0.6 && Math.random() < 0.05) bubbles.push({ x: x + (Math.random() - 0.5) * 60, y: y - 64, v: 50 + Math.random() * 40, ph: Math.random() * TAU, sz: 0.5 + Math.random() * 0.6, life: 0 });
    }

    function drawFish(f, t) {
      cx.save(); cx.translate(f.x, f.y + Math.sin(t * 1.3 + f.ph) * 5); cx.scale(f.v < 0 ? f.sc : -f.sc, f.sc);
      cx.globalAlpha = f.a; cx.fillStyle = f.col;
      var wig = Math.sin(t * 9 + f.ph) * 3;
      cx.beginPath(); cx.moveTo(0, 0); cx.quadraticCurveTo(18, -13, 38, 0); cx.quadraticCurveTo(18, 13, 0, 0); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(36, 0); cx.lineTo(52, -9 + wig); cx.lineTo(52, 9 + wig); cx.closePath(); cx.fill();
      cx.fillStyle = '#07182a'; cx.beginPath(); cx.arc(10, -2, 2.2, 0, TAU); cx.fill();
      cx.restore();
    }

    // ---------- frame ----------
    var raf = 0, last = 0, tNow = 0, frames = [], drawMs = [], lastDraw = 0, downgradeAt = 0, statEl = null;
    var t0 = performance.now();
    function frame(now) {
      raf = requestAnimationFrame(frame);
      var lv = LEVELS[level];
      if (lv.cap && now - lastDraw < 1000 / lv.cap - 2) return;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now; lastDraw = now;
      frames.push(dt); if (frames.length > 90) frames.shift();
      var a0 = performance.now();
      var t = (now - t0) / 1000; tNow = t;

      cx.setTransform(1, 0, 0, 1, 0, 0);
      cx.clearRect(0, 0, cv.width, cv.height);
      cx.setTransform(ps, 0, 0, ps, s * ox, s * oy);

      // god rays from the surface
      cx.globalCompositeOperation = 'lighter';
      var nr = DBG.indexOf('norays')>=0?0:lv.rays, srcX = 1180;
      for (var i = 0; i < nr; i++) {
        var fi = nr > 1 ? i / (nr - 1) : 0.5;
        var baseA = -0.42 + fi * 0.84, ang = baseA * 0.55 + Math.sin(t * 0.07 + i * 1.9) * 0.05;
        var wv = (0.7 + 0.5 * Math.sin(i * 2.3 + 1)) * (1 + 0.18 * Math.sin(t * 0.21 + i));
        var al = (0.055 + 0.05 * (0.5 + 0.5 * Math.sin(t * 0.33 + i * 2.1))) * (1 - Math.abs(baseA) * 0.6);
        cx.save(); cx.translate(srcX + (fi - 0.5) * 900 + Math.sin(t * 0.05 + i) * 40, y0 - 120); cx.rotate(ang); cx.scale(wv, 1);
        cx.globalAlpha = al; cx.drawImage(sprites.ray.c, -100, 0, 200, 1500);
        cx.restore();
      }
      cx.globalCompositeOperation = 'source-over';

      // far silhouettes drifting in the haze
      if (DBG.indexOf('nofar')<0) far.forEach(function (o) {
        var sp = sprites[o.s], span = (x1 - x0) + sp.w + 200;
        var x = x0 - sp.w - 100 + (((o.x - (x0 - sp.w - 100) + o.v * t) % span) + span) % span;
        var y = o.y + Math.sin(t * o.bp) * o.bob;
        cx.globalAlpha = 1;
        cx.drawImage(sp.c, x - sp.pad, y - sp.pad, sp.w, sp.h);
      });

      // marine snow, small (behind the floor layers)
      var sS = sprites.snowS, sL = sprites.snowL, hgt = y1 - y0, wdt = x1 - x0;
      for (i = 0; i < snow.length; i++) {
        var p = snow[i];
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(t * p.f + p.ph) * 6) * dt;
        if (p.y > y1 + 20) { p.y = y0 - 20; p.x = x0 + Math.random() * wdt; }
        if (p.x < x0 - 30) p.x += wdt + 60; else if (p.x > x1 + 30) p.x -= wdt + 60;
        if (p.big) continue;
        cx.globalAlpha = p.a * (0.65 + 0.35 * Math.sin(t * 1.7 + p.ph));
        var z = 3 * p.sz; cx.drawImage(sS.c, p.x - z / 2, p.y - z / 2, z, z);
      }
      cx.globalAlpha = 1;

      // the three sea-floor layers (far → near), each with its own speed
      var sw0 = Math.sin(t * 0.045 * TAU / 2);
      for (var li = 0; li < (DBG.indexOf('nolayers')>=0?0:layers.length); li++) {
        var L = layers[li];
        var off = -L.speed * t + sw0 * L.sway;
        var base = ((off % P) + P) % P - P;
        for (var tx = base; tx < x1 + P; tx += P) {
          if (tx + P < x0 - 10 || tx > x1 + 10) continue;
          cx.drawImage(L.img, tx, L.top, P, L.bottom - L.top);
        }
        cx.globalAlpha = L.walpha;
        for (tx = base; tx < x1 + P; tx += P) {
          if (tx + P < x0 - 300 || tx > x1 + 300) continue;
          for (var j = 0; j < L.strands.length; j++) drawStrand(L, L.strands[j], tx, t, L.name === 'near' ? lv.seg + 2 : lv.seg);
        }
        cx.globalAlpha = 1;
        if (L.name === 'mid') {
          // bright little fish swim just above the front floor, and fade out behind text
          fish.forEach(function (f) {
            f.x += f.v * dt;
            if (f.v < 0 && f.x < x0 - 120) f.x = x1 + 120 + Math.random() * 600;
            if (f.v > 0 && f.x > x1 + 120) f.x = x0 - 120 - Math.random() * 600;
            var want = inAvoid(f.x + (f.v < 0 ? 26 : -26), f.y, 26) ? 0 : 1;
            f.a += (want - f.a) * Math.min(1, dt * 4);
            if (f.a > 0.02) drawFish(f, t);
          });
          cx.globalAlpha = 1;
        }
        if (L.name === 'near') {
          // chest relocation: fade out, jump, fade in
          if (chest.target !== chest.x || chest.hidden) { chest.a = Math.max(0, chest.a - dt * 2.5); if (chest.a <= 0) chest.x = chest.target; }
          else if (chest.a < 1) chest.a = Math.min(1, chest.a + dt * 2);
          drawChest(t, sw0 * L.sway);
        }
      }

      // bubbles + sparkles
      for (i = bubbles.length - 1; i >= 0; i--) {
        var b = bubbles[i]; b.life += dt; b.y -= b.v * dt; b.x += Math.sin(t * 3 + b.ph) * 18 * dt;
        if (b.y < floorY - 420 || b.life > 8) { bubbles.splice(i, 1); continue; }
        var fa = clamp(1 - (floorY - 60 - b.y) / 360, 0, 1);
        cx.globalAlpha = 0.85 * fa; var bz = 16 * b.sz; cx.drawImage(sprites.bubble.c, b.x - bz / 2, b.y - bz / 2, bz, bz);
      }
      cx.globalCompositeOperation = 'lighter';
      for (i = sparks.length - 1; i >= 0; i--) {
        var sk = sparks[i]; sk.life += dt; sk.y -= sk.v * dt;
        if (sk.life > sk.max) { sparks.splice(i, 1); continue; }
        cx.globalAlpha = 0.9 * Math.sin(Math.PI * sk.life / sk.max); cx.fillStyle = '#ffe08a'; cx.fillRect(sk.x - 1.5, sk.y - 1.5, 3, 3);
      }
      // large soft snow in front of everything
      for (i = 0; i < snow.length; i++) {
        p = snow[i]; if (!p.big) continue;
        cx.globalAlpha = p.a; z = 22 * p.sz; cx.drawImage(sL.c, p.x - z / 2, p.y - z / 2, z, z);
      }
      cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;

      var used = performance.now() - a0; drawMs.push(used); if (drawMs.length > 90) drawMs.shift();
      // quality fallback: if the last ~1.5 s averaged under ~40 fps, step down one level
      if (adaptive && level < 2 && t > 2.5 && frames.length >= 60 && now > downgradeAt) {
        var avg = frames.reduce(function (x, y) { return x + y; }, 0) / frames.length;
        if (avg > 0.025) { level++; frames = []; downgradeAt = now + 2500; resize(); }
      }
      if (statEl && (frames.length % 15 === 0)) statEl.textContent = stats().fps + ' fps · L' + level + ' · ' + stats().drawMs + ' ms';
    }

    function stats() {
      var avg = frames.length ? frames.reduce(function (x, y) { return x + y; }, 0) / frames.length : 0;
      var dm = drawMs.length ? drawMs.reduce(function (x, y) { return x + y; }, 0) / drawMs.length : 0;
      return { fps: avg ? Math.round(1 / avg) : 0, drawMs: +dm.toFixed(2), level: level, canvas: cv.width + 'x' + cv.height, snow: snow.length };
    }

    function run() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else run(); });
    var rzT = 0; window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(resize, 120); });

    if (q.get('seastats') === '1') {
      statEl = document.createElement('div');
      statEl.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;font:12px monospace;color:#7fe3c2;background:rgba(0,0,0,.6);padding:3px 6px;border-radius:4px';
      document.body.appendChild(statEl);
    }

    resize(); run();

    function chooseChest() {
      if (!chestOn) return;
      // chest box with the lid open (the soft light beam may pass behind text); pick the free spot nearest to chestPref,
      // or the spot with the least overlap if the whole floor is busy
      var HW = 58 * CHEST_SC / 0.82, ty = floorY - CHEST_CLEAR, by = floorY + 30, best = null, bestScore = 1e12;
      for (var x = 180; x <= 1740; x += 5) {
        var ov = 0;
        for (var i = 0; i < avoidRects.length; i++) {
          var R = avoidRects[i], w = Math.min(x + HW, R[2]) - Math.max(x - HW, R[0]), h = Math.min(by, R[3]) - Math.max(ty, R[1]);
          if (w > 0 && h > 0) ov += w * h;
        }
        var score = ov * 1000 + Math.abs(x - chestPref);
        if (score < bestScore) { bestScore = score; best = x; }
      }
      if (best == null) best = chestPref;
      chest.hidden = bestScore >= 1000;           // no free spot on this slide: the chest stays out of sight
      if (Math.abs(best - chest.target) > 4) chest.target = best;
    }

    var api = {
      avoid: function (rects) { avoidRects = rects || []; chooseChest(); },
      setChestPref: function (x) { chestPref = x; chooseChest(); },
      stats: stats,
      setLevel: function (n) { level = clamp(n | 0, 0, 2); adaptive = false; resize(); },
      get chestX() { return chest.hidden ? null : chest.target; },
      get rects() { return avoidRects.slice(); }
    };
    window.__bibSea = api;
    return api;
  }

  // Boxes (in stage px, transforms ignored = final layout) of everything readable inside `root`.
  function rectsIn(root, stage) {
    var out = [];
    if (!root) return out;
    var els = root.querySelectorAll('*');
    function box(el) {
      var x = 0, y = 0, e = el;
      while (e && e !== stage) { x += e.offsetLeft || 0; y += e.offsetTop || 0; e = e.offsetParent; }
      return [x, y, x + el.offsetWidth, y + el.offsetHeight];
    }
    var BLOCK = /(^|\s)(phone|qr|rule|mini|soon2|tag|card-slide|pip-dock|br-panel|ph-orb|stamp|twin-crest|twin-outro|qrside|collab-btn|device|ski-run|k9)(\s|$)/;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!(el instanceof HTMLElement) || !el.offsetParent) continue;
      var txt = false;
      for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.nodeValue.trim()) { txt = true; break; }
      if (!txt && !/^(IMG|CANVAS)$/.test(el.tagName) && !BLOCK.test(el.className)) continue;
      if (getComputedStyle(el).visibility === 'hidden') continue;
      var r = box(el);
      if (r[2] - r[0] < 2 || r[3] - r[1] < 2) continue;
      out.push(r);
    }
    return out;
  }

  window.BibSea = { start: start, rectsIn: rectsIn };
})();
