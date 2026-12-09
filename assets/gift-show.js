/* BIB Cinema v2 · event gift panel (screens/gift.html full screen, and the QR card of the waiting loop).
   Data: GET /gift/now on this local server (code computed here from the cinema key; the key itself never reaches the page).
   Art: /assets/ecofx.js = a copy of the site's art library (public/js/ecofx.js): the items look exactly like on the site.
   Offline: no request leaves the local network. */
window.GiftShow = (() => {
  const FAM = { frame: ['Frame', 'Cadre'], banner: ['Banner', 'Bannière'], title: ['Title', 'Titre'], companion: ['Companion', 'Compagnon'], badge: ['Badge', 'Badge'], effect: ['Effect', 'Effet'], theme: ['Profile theme', 'Thème de profil'], card: ['Card skin', 'Skin de carte'], sticker: ['Sticker', 'Sticker'], portrait: ['Portrait', 'Portrait'], board: ['Chess board', 'Plateau d\'échecs'], pieces: ['Chess pieces', 'Pièces d\'échecs'], trail: ['Touch trail', 'Traînée tactile'] };
  const WHAT = { frame: ['Around your portrait', 'Autour de ton portrait'], banner: ['Top of your profile', 'En haut de ton profil'], title: ['Under your name', 'Sous ton nom'], companion: ['Moves around your profile', 'Se balade sur ton profil'], badge: ['Pinned next to your name', 'Épinglé à côté de ton nom'], effect: ['Plays on your profile', 'Se joue sur ton profil'], theme: ['Colours of your profile', 'Couleurs de ton profil'], card: ['Your member card', 'Ta carte de membre'], sticker: ['On your sticker strip', 'Sur ta bande de stickers'] };
  const RAR = { common: ['Common', 'Commun', '#9aa4b2'], rare: ['Rare', 'Rare', '#5fc4ff'], epic: ['Epic', 'Épique', '#b388ff'], legendary: ['Legendary', 'Légendaire', '#ffd36b'], classified: ['Classified', 'Classifié', '#ff4d5e'] };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const en = o => o ? (typeof o === 'string' ? o : (o.en || o.fr || '')) : '';
  const fr = o => o ? (typeof o === 'string' ? o : (o.fr || o.en || '')) : '';
  const X = () => window.EcoFX || null;
  /* a generic agent bust (black suit, white shirt, shades) for the frame and the profile preview */
  const AGENT = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="gsbg" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#1d4f66"/><stop offset="1" stop-color="#06121f"/></radialGradient></defs><rect width="100" height="100" fill="url(#gsbg)"/>
    <path d="M14 104Q16 70 50 68T86 104Z" fill="#0e1116"/><path d="M40 68L50 86L60 68Z" fill="#f2f4f7"/><path d="M47.5 71h5l1.6 16-4.1 5-4.1-5z" fill="#05070a"/>
    <rect x="43" y="56" width="14" height="14" rx="5" fill="#d9a17c"/><ellipse cx="50" cy="42" rx="17" ry="20" fill="#e7b48f"/>
    <path d="M32 40Q31 20 50 20T68 40Q62 30 50 30T32 40Z" fill="#11151b"/><rect x="34" y="38" width="32" height="8" rx="3.6" fill="#05070a"/><path d="M38 40.5h7" stroke="#9fe6ff" stroke-width="1.3" stroke-linecap="round"/><path d="M45 53q5 3 10 0" fill="none" stroke="#8a4b3a" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  /* one item, big and moving */
  function art(it, live) {
    const x = X(), r = it.r || {};
    try {
      if (x && it.fam === 'frame') return `<div class="gs-art gs-fr"><div class="gs-av">${AGENT}${x.frame(r, 'c', live)}</div></div>`;
      if (x && it.fam === 'banner' && r.scene) { const g = r.grad || []; return `<div class="gs-art gs-ban" style="background:linear-gradient(180deg,${esc(g[0] || '#0b0f14')},${esc(g[1] || '#1b2a3a')})">${x.scene(r.scene, r, !live)}</div>`; }
      if (x && it.fam === 'companion') return `<div class="gs-art gs-comp">${x.companion(r, live)}</div>`;
      if (x && it.fam === 'title' && x.TFX.indexOf(r.fx) >= 0) return `<div class="gs-art gs-ttl">${x.title(en(it.name), r, live, 'gs-t')}</div>`;
      if (x && it.fam === 'sticker') return `<div class="gs-art gs-comp">${x.sticker(r, true, live)}</div>`;
      if (x && it.fam === 'badge' && r.shape) return `<div class="gs-art gs-comp">${x.badge(r, live)}</div>`;
    } catch (e) {}
    return `<div class="gs-art gs-gen"><b>${esc(en(it.name).slice(0, 2).toUpperCase())}</b></div>`;
  }
  /* the profile of an agent wearing everything (banner + framed portrait + title + companion) */
  function hero(items, live) {
    const x = X(), by = {}; items.forEach(it => { by[it.fam] = it; });
    const b = by.banner, f = by.frame, t = by.title, c = by.companion, g = b && b.r && b.r.grad || [];
    let ban = '', fr0 = '', ttl = '', cmp = '';
    try { if (x && b && b.r.scene) ban = x.scene(b.r.scene, b.r, !live); } catch (e) {}
    try { if (x && f) fr0 = x.frame(f.r, 'c', live); /* .eco-fsv places itself around the portrait */ } catch (e) {}
    try { if (x && t && x.TFX.indexOf(t.r.fx) >= 0) ttl = x.title(en(t.name), t.r, live, 'gs-t'); } catch (e) {}
    try { if (x && c) cmp = `<div class="gs-hcomp">${x.companion(c.r, live)}</div>`; } catch (e) {}
    return `<div class="gs-hero"><div class="gs-hban" style="background:linear-gradient(180deg,${esc(g[0] || '#0d5a6e')},${esc(g[1] || '#041026')})">${ban}</div>
      <div class="gs-hrow"><div class="gs-av gs-hav">${AGENT}${fr0}</div>${cmp}<div class="gs-hid"><b>AGENT · YOU</b>${ttl}<span class="gs-rk">RECRUIT</span></div></div></div>`;
  }
  const famL = it => FAM[it.fam] || [it.fam, it.fam];
  const rar = it => RAR[it.rarity] || RAR.common;
  function cardHTML(it, live) {
    const R = rar(it), F = famL(it), W = WHAT[it.fam];
    return `<div class="gs-card" style="--rc:${R[2]}">${art(it, live)}<div class="gs-meta"><span class="gs-rar">${R[0]} · ${R[1]}</span><b>${esc(en(it.name))}</b><i>${esc(fr(it.name))}</i>
      <small>${F[0]} / ${F[1]}${W ? ' · ' + W[0] + ' / ' + W[1] : ''}</small>${it.story ? `<p>${esc(en(it.story))}</p>` : ''}</div></div>`;
  }
  /* the countdown ring (SVG, pathLength 100) */
  const ringHTML = () => `<svg class="gs-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="5"/><circle class="gs-rg" cx="60" cy="60" r="54" fill="none" stroke="#38d6c4" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 60 60)"/></svg>`;
  /* poll the local server; cb(data, isNewStep). One request a second. */
  function poll(cb) {
    let stop = false, last = null, tm = 0;
    const go = async () => { if (stop) return; let d = null; try { d = await (await fetch('/gift/now', { cache: 'no-store' })).json(); } catch (e) {} if (stop) return; if (d) { const ns = !last || d.code !== last.code || d.id !== last.id || d.on !== last.on; last = d; cb(d, ns, Date.now()); } tm = setTimeout(go, 1000); };
    go();
    return { stop() { stop = true; clearTimeout(tm); }, last: () => last };
  }
  /* smooth ring + "x s" between two polls */
  function ticker(root, getData, t0Ref) {
    let raf = 0;
    const f = () => { const d = getData(); if (d && d.on) { const left = Math.max(0, d.left_ms - (Date.now() - t0Ref())), k = left / d.step_ms; const rg = root.querySelector('.gs-rg'); if (rg) { rg.setAttribute('stroke-dasharray', `${(k * 100).toFixed(2)} 100`); rg.setAttribute('stroke', k < .2 ? '#ff4d5e' : '#38d6c4'); } const s = root.querySelector('.gs-secs'); if (s) s.textContent = Math.ceil(left / 1000) + ' s'; } raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }
  return { art, hero, cardHTML, ringHTML, poll, ticker, AGENT, esc, en, fr, rar, famL };
})();
