// nous.js — l'onglet « Nous » : jours ensemble et dates, envois (cœurs, prouts…) avec compteurs, question du jour et « Tu préfères… ».
//
// Données synchronisées :
//   pokes   : un compteur par personne, type et téléphone (id « a|coeur|<téléphone> ») → { total, wk, wn }.
//             On additionne les téléphones : deux envois simultanés ne s'écrasent jamais, et le fichier reste petit.
//   answers : une réponse par jour et par personne (id « 2026-12-21|a »).
//             « Tu préfères… » du jour : id « 2026-12-21|a|pref » → { kind: 'pref', day, who, o: [les deux choix], c: 0 | 1 }.
//   dates   : comptes à rebours ; l'enregistrement « couple » contient la date de début.
import { store, uid } from './sync.js';
import { QUESTIONS, LAUNCH, PREFS, PREF_LAUNCH } from './questions.js';

export const POKES = [
  { id: 'coeur', m: '💜', s: '✨', chip: 'Cœur', one: 'un cœur', many: 'cœurs', c1: '#7c5cff', c2: '#ff5c8a' },
  { id: 'nez', m: '👃', s: '👉', chip: 'Nez', one: 'un doigt dans le nez', many: 'doigts dans le nez', c1: '#2f80ff', c2: '#22c7e8' },
  { id: 'fesses', m: '🍑', s: '👉', chip: 'Fesses', one: 'un doigt dans les fesses', many: 'doigts dans les fesses', c1: '#ff6a3d', c2: '#ff5c9d' },
  { id: 'bruyant', m: '💨', s: '📢', chip: 'Prout', one: 'un prout bruyant', many: 'prouts bruyants', c1: '#5f9e1c', c2: '#d9b310' },
  { id: 'silencieux', m: '💨', s: '🤫', chip: 'Discret', one: 'un prout silencieux', many: 'prouts silencieux', c1: '#3d5a80', c2: '#38a89d' },
];
const MAX = 10; // en restant appuyé
const DATE_EMOJIS = ['✈️', '🎂', '💍', '🎄', '🏖️', '🎉', '🏠', '👶', '🎓', '🍽️', '🎟️', '💜'];

const DAY = 864e5;
const dayNum = iso => { const [y, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
const isoOf = n => new Date(n * DAY).toISOString().slice(0, 10);
const plural = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;
const nf = new Intl.NumberFormat('fr-BE');

export function createNous(ui) {
  const { $, $$, esc, ic, av, me, other, nameOf, cap, openSheet, seg, bindSegs, toast, haptic, shake, confetti, todayISO, deviceId, reducedMotion } = ui;
  const pokeOf = id => POKES.find(p => p.id === id) || POKES[0];
  let type = pokeOf(localStorage.getItem('duo:poke')).id;
  let period = 'wk';
  let built = false;

  /* ================================================================ sons (fabriqués par le téléphone, aucun fichier) */
  let ctx = null;
  const muted = () => localStorage.getItem('duo:mute') === '1';
  function audio() {
    if (muted()) return null;
    try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; } catch { return null; }
  }
  function tone(a, t, { f = [440], d = 0.2, g = 0.2, w = 'sine' }) {
    const o = a.createOscillator(), v = a.createGain();
    o.type = w;
    o.frequency.setValueAtTime(f[0], t);
    f.slice(1).forEach((x, i) => o.frequency.exponentialRampToValueAtTime(x, t + (d * (i + 1)) / (f.length - 1)));
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(g, t + 0.015);
    v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v).connect(a.destination);
    o.start(t); o.stop(t + d + 0.02);
  }
  function playSound(id, n = 1) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + 0.01;
    if (id === 'coeur') { tone(a, t, { f: [660], d: 0.22, g: 0.14 }); tone(a, t + 0.11, { f: [990], d: 0.4, g: 0.14 }); return; }
    if (id === 'nez') { tone(a, t, { f: [240, 900, 520], d: 0.26, g: 0.2, w: 'triangle' }); return; }
    if (id === 'fesses') { tone(a, t, { f: [620, 170, 420, 210, 300], d: 0.55, g: 0.24, w: 'triangle' }); return; }
    if (id === 'silencieux') { pfft(a, t, n); return; }
    const d = 0.4 + Math.random() * 0.35 + n * 0.09;
    const out = a.createGain(), lp = a.createBiquadFilter();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    out.gain.exponentialRampToValueAtTime(0.0001, t + d);
    lp.connect(out).connect(a.destination);
    const o = a.createOscillator(), lfo = a.createOscillator(), depth = a.createGain(), body = a.createGain();
    o.type = 'sawtooth'; lfo.type = 'square'; lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 5;
    const curve = new Float32Array(24); let f = 78 + Math.random() * 30;
    for (let i = 0; i < curve.length; i++) { f = Math.max(48, Math.min(150, f + (Math.random() - 0.52) * 34)); curve[i] = f; }
    o.frequency.setValueCurveAtTime(curve, t, d);
    lfo.frequency.setValueAtTime(22 + Math.random() * 10, t); lfo.frequency.linearRampToValueAtTime(12 + Math.random() * 8, t + d);
    body.gain.value = 0.6; depth.gain.value = 0.4;
    lfo.connect(depth).connect(body.gain);
    o.connect(body).connect(lp);
    o.start(t); lfo.start(t); o.stop(t + d + 0.02); lfo.stop(t + d + 0.02);
  }

  /** Le prout silencieux : « pssst », un filet d'air fin et régulier. Plus il est chargé, plus il est long. */
  function pfft(a, t, n) {
    const sr = a.sampleRate, d = 0.8 + (n - 1) * 0.12, N = Math.ceil(sr * d);
    const b = a.createBuffer(1, N, sr), x = b.getChannelData(0), s = a.createBufferSource();
    const cl = 1 - Math.exp(-2 * Math.PI * 4500 / sr), ch = 1 - Math.exp(-2 * Math.PI * 1800 / sr);
    let l1 = 0, l2 = 0, l3 = 0, h1 = 0, h2 = 0, max = 0;
    for (let i = 0; i < N; i++) {
      l1 += cl * (Math.random() * 2 - 1 - l1); l2 += cl * (l1 - l2); l3 += cl * (l2 - l3); // ni trop aigu…
      h1 += ch * (l3 - h1); const u = l3 - h1; h2 += ch * (u - h2);                        // …ni grave
      x[i] = (u - h2) * Math.min(1, i / sr / 0.02, (d - i / sr) / 0.06);
      max = Math.max(max, Math.abs(x[i]));
    }
    for (let i = 0; i < N; i++) x[i] *= 0.16 / max;
    s.buffer = b; s.connect(a.destination); s.start(t);
  }

  /* ================================================================ particules */
  function burst(chars, n, x, y, { rain = false } = {}) {
    if (reducedMotion()) return;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.className = 'fly';
      p.textContent = chars[i % chars.length];
      const size = 18 + Math.random() * 30, spin = Math.random() * 240 - 120;
      p.style.fontSize = size + 'px';
      let frames, d;
      if (rain) {
        const sx = Math.random() * innerWidth, drift = Math.random() * 120 - 60;
        frames = [{ transform: `translate(${sx}px,-60px) rotate(0)`, opacity: 1 }, { transform: `translate(${sx + drift}px,${innerHeight + 60}px) rotate(${spin}deg)`, opacity: 1 }];
        d = 1500 + Math.random() * 1400;
      } else {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.5, v = 110 + Math.random() * 230, dx = Math.cos(a) * v, dy = Math.sin(a) * v;
        const at = (k, s, r) => `translate(${x + dx * k - size / 2}px,${y + dy * k + 210 * k * k - size / 2}px) scale(${s}) rotate(${r}deg)`;
        frames = [
          { transform: at(0, 0.2, 0), opacity: 1 }, { transform: at(0.35, 1.15, spin * 0.35), opacity: 1, offset: 0.3 },
          { transform: at(0.8, 1, spin * 0.8), opacity: 1, offset: 0.7 }, { transform: at(1.15, 0.7, spin), opacity: 0 },
        ];
        d = 900 + Math.random() * 700;
      }
      document.body.appendChild(p);
      p.animate(frames, { duration: d, delay: rain ? Math.random() * 900 : 0, fill: 'backwards', easing: rain ? 'cubic-bezier(.4,.1,.8,.9)' : 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => p.remove();
    }
  }

  /* ================================================================ envois et compteurs */
  const weekKey = () => { const n = dayNum(todayISO()); return isoOf(n - ((n + 3) % 7)); }; // lundi de la semaine
  function count(who, id, per = 'total') {
    const wk = weekKey();
    return store.list('pokes').filter(p => p.who === who && p.type === id)
      .reduce((s, p) => s + (per === 'wk' ? (p.wk === wk ? p.wn || 0 : 0) : p.total || 0), 0);
  }

  function send(n) {
    const p = pokeOf(type), id = `${me()}|${p.id}|${deviceId()}`, wk = weekKey();
    const cur = store.get('pokes', id);
    const orb = $('#orb').getBoundingClientRect();
    burst(p.id === 'coeur' ? ['💜', '💖', '💗', '✨'] : [p.m, p.s], Math.min(44, 9 + n * 4), orb.left + orb.width / 2, orb.top + orb.height / 2);
    playSound(p.id, n);
    haptic(n > 1 ? [12, 30, 12, 30, 30] : [8, 30, 14]);
    const o = $('#orb');
    o.classList.remove('sent'); void o.offsetWidth; o.classList.add('sent');
    const tag = document.createElement('span');
    tag.className = 'plus'; tag.textContent = `+${n}`;
    $('#orbZone').appendChild(tag);
    setTimeout(() => tag.remove(), 1100);
    store.upsert('pokes', {
      id, who: me(), type: p.id, dev: deviceId(),
      total: (cur?.total || 0) + n, wk, wn: (cur?.wk === wk ? cur.wn || 0 : 0) + n,
    }, { notify: true });
  }

  /** Ce que l'autre m'a envoyé depuis la dernière fois : grande animation. */
  function checkIncoming() {
    if ($('#app').hidden || document.visibilityState !== 'visible') return;
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem('duo:pokesVus')) || {}; } catch {}
    const o = other(me()), mine = (seen[o] ||= {}), got = [];
    for (const p of POKES) {
      const total = count(o, p.id), n = total - (mine[p.id] ?? total - count(o, p.id, 'wk')); // nouveau téléphone : seulement la semaine en cours
      if (n > 0) got.push({ p, n });
      mine[p.id] = total;
    }
    if (!got.length) return;
    localStorage.setItem('duo:pokesVus', JSON.stringify(seen));
    showIncoming(o, got);
  }
  function showIncoming(who, got) {
    $('.incoming')?.remove();
    const el = document.createElement('div');
    el.className = 'incoming';
    el.setAttribute('role', 'status');
    el.style.setProperty('--k1', got[0].p.c1); el.style.setProperty('--k2', got[0].p.c2);
    el.innerHTML = `<div class="inc-card">${av(who, 'big')}<p>${esc(nameOf(who))} t'envoie</p>
      ${got.map(({ p, n }) => `<div class="inc-line"><span class="pk"><i>${p.m}</i><b>${p.s}</b></span><strong>${n > 1 ? `${nf.format(n)} ${p.many}` : p.one}</strong></div>`).join('')}
      <button type="button" class="btn primary block">Me venger</button></div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    burst(got.flatMap(g => [g.p.m, g.p.s]), Math.min(60, 16 + got.reduce((s, g) => s + g.n, 0) * 3), 0, 0, { rain: true });
    playSound(got[0].p.id, Math.min(MAX, got[0].n));
    haptic([20, 60, 20, 60, 40]);
    const close = () => { clearTimeout(timer); el.classList.remove('on'); setTimeout(() => el.remove(), 350); };
    const timer = setTimeout(close, 5500);
    el.addEventListener('click', e => { close(); if (e.target.closest('button')) { setType(got[0].p.id); ui.goNous(); } });
  }

  function setType(id) {
    type = pokeOf(id).id;
    localStorage.setItem('duo:poke', type);
    paintSender(true);
  }
  function paintSender(pop) {
    const p = pokeOf(type), z = $('#sendCard');
    z.style.setProperty('--k1', p.c1); z.style.setProperty('--k2', p.c2);
    $('#sendTitle').textContent = `Envoyer à ${nameOf(other(me()))}`;
    $('#orbEmoji').innerHTML = `<i>${p.m}</i><b>${p.s}</b>`;
    $('#orb').setAttribute('aria-label', `Envoyer ${p.one}`);
    $('#orbLabel').textContent = cap(p.one);
    $$('.pk-chip', z).forEach(b => { const on = b.dataset.poke === type; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('#muteBtn').textContent = muted() ? '🔇' : '🔊';
    $('#muteBtn').setAttribute('aria-label', muted() ? 'Remettre le son' : 'Couper le son');
    if (pop) for (const el of [$('#orbEmoji'), $('#orbLabel')]) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  }

  /** Appui long : l'orbe gonfle et charge jusqu'à 10 envois. */
  function bindOrb() {
    const orb = $('#orb'), ring = $('#orbRing'), num = $('#orbNum');
    const C = 2 * Math.PI * 47;
    ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C;
    let t0 = 0, raf = 0, n = 0, pid = null;
    const reset = () => {
      cancelAnimationFrame(raf); t0 = 0; pid = null;
      orb.classList.remove('hold', 'full'); orb.style.setProperty('--charge', 0);
      ring.style.strokeDashoffset = C; num.textContent = '';
    };
    const step = () => {
      if (!t0) return;
      const el = Math.max(0, performance.now() - t0 - 260), k = Math.min(1, el / 1900);
      const m = Math.min(MAX, 1 + Math.floor(k * (MAX - 1) + 0.001));
      if (m !== n) { n = m; haptic(4 + n * 2); num.textContent = `×${n}`; num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop'); }
      orb.style.setProperty('--charge', k); ring.style.strokeDashoffset = C * (1 - k);
      orb.classList.toggle('full', k >= 1);
      raf = requestAnimationFrame(step);
    };
    orb.addEventListener('pointerdown', e => {
      if (e.button || pid !== null) return;
      audio(); // iPhone : le son doit être débloqué par un toucher
      pid = e.pointerId; n = 1; t0 = performance.now();
      try { orb.setPointerCapture(pid); } catch {}
      orb.classList.add('hold');
      raf = requestAnimationFrame(step);
    });
    orb.addEventListener('pointerup', e => { if (e.pointerId !== pid) return; const k = n; reset(); send(k); });
    orb.addEventListener('pointercancel', reset);
    orb.addEventListener('contextmenu', e => e.preventDefault());
    orb.addEventListener('click', e => { if (e.detail === 0) send(1); }); // clavier et lecteurs d'écran
  }

  function paintScores() {
    const a = me(), b = other(a);
    let ta = 0, tb = 0;
    for (const p of POKES) {
      const x = count(a, p.id, period), y = count(b, p.id, period), row = $(`.score[data-id="${p.id}"]`);
      ta += x; tb += y;
      $('.sc-a', row).textContent = nf.format(x); $('.sc-b', row).textContent = nf.format(y);
      $('.sc-bar i', row).style.width = `${x + y ? (x / (x + y)) * 100 : 50}%`;
      row.classList.toggle('zero', !(x + y));
    }
    $('#scoreHead').innerHTML = `<span class="sh">${av(a, 'mid')}<b>${nf.format(ta)}</b></span><span class="sh-mid">${ta === tb ? (ta ? '🤝 Égalité' : 'Qui commence ?') : `👑 ${esc(nameOf(ta > tb ? a : b))} mène`}</span><span class="sh"><b>${nf.format(tb)}</b>${av(b, 'mid')}</span>`;
  }

  /* ================================================================ question du jour */
  const answer = (day, who) => { const r = store.get('answers', `${day}|${who}`); return r && !r.deleted ? r : null; };
  function questionOf(day) {
    const r = answer(day, 'a') || answer(day, 'b');
    if (r?.q) return r.q; // déjà répondu : la question reste la même, même si la liste change
    const i = dayNum(day) - dayNum(LAUNCH);
    return QUESTIONS[((i % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length];
  }
  function streak() {
    let n = 0, d = dayNum(todayISO());
    if (!(answer(isoOf(d), 'a') && answer(isoOf(d), 'b'))) d--;
    while (answer(isoOf(d), 'a') && answer(isoOf(d), 'b')) { n++; d--; }
    return n;
  }
  const waiting = () => { const d = todayISO(), o = other(me()); return (!answer(d, me()) && !!answer(d, o)) || (!pref(d, me()) && !!pref(d, o)); };

  function bubbles(day) {
    const m = answer(day, me()), o = other(me()), t = answer(day, o);
    const theirs = !t ? `<div class="qa qa-o wait">${av(o)}<p>${esc(nameOf(o))} n'a pas encore répondu…</p></div>`
      : m ? `<div class="qa qa-o">${av(o)}<p>${esc(t.text)}</p></div>`
      // la vraie réponse n'est pas dans la page tant qu'on n'a pas répondu
      : `<div class="qa qa-o locked">${av(o)}<p><span class="blur" aria-hidden="true">Tu essaies de lire, hein ? Réponds d'abord 😏</span><b>👀 ${esc(nameOf(o))} a répondu !</b></p></div>`;
    const mine = m ? `<button type="button" class="qa qa-m" data-answer="${day}" aria-label="Modifier ma réponse"><p>${esc(m.text)}</p>${av(me())}</button>`
      : `<button type="button" class="btn primary block q-go" data-answer="${day}">${t ? 'Répondre pour voir' : 'Répondre'}</button>`;
    return theirs + mine;
  }
  /* ---- « Tu préfères… » : deux choix à toucher ; celui de l'autre n'apparaît qu'après le sien */
  const pref = (day, who) => answer(day, `${who}|pref`);
  function prefOf(day) {
    const r = pref(day, 'a') || pref(day, 'b');
    if (r?.o?.length === 2) return r.o; // déjà choisi : le dilemme reste le même, même si la liste change
    const i = dayNum(day) - dayNum(PREF_LAUNCH);
    return PREFS[((i % PREFS.length) + PREFS.length) % PREFS.length];
  }
  function prefHTML(day) {
    const o = other(me()), m = pref(day, me()), t = pref(day, o), both = !!m && !!t, who = esc(nameOf(o));
    const opt = i => {
      const mine = m?.c === i, his = both && t.c === i; // tant que je n'ai pas choisi, le choix de l'autre n'est pas dans la page
      return `<button type="button" class="tp-o o${i} ${mine ? 'on' : ''} ${m && !mine && !his ? 'off' : ''}" aria-pressed="${mine}" ${both ? 'disabled' : `data-pref="${i}" data-day="${day}"`}>
        <span>${esc(prefOf(day)[i])}</span><i class="tp-who">${mine ? av(me()) : ''}${his ? av(o) : ''}</i></button>`;
    };
    const note = both ? (m.c === t.c ? '💜 Même choix ! Vous vous êtes bien trouvés' : `😏 Pas d'accord ! Il va falloir s'expliquer…`)
      : m ? `🤫 ${who} n'a pas encore choisi` : t ? `👀 ${who} a choisi ! Touche ta réponse pour voir` : `Touche ta réponse : ${who} devra choisir pour la voir`;
    return `<div class="tp-duo">${opt(0)}<b class="tp-ou">ou</b>${opt(1)}</div><p class="tp-note ${both ? 'both' : t && !m ? 'hey' : ''}">${note}</p>`;
  }
  let lastPref = null;
  function paintPref() {
    const day = todayISO(), both = !!pref(day, 'a') && !!pref(day, 'b'), box = $('#tpHalf');
    const html = `<div class="card-head"><h2>Tu préfères…</h2></div>${prefHTML(day)}`, sig = html.replace(/svgav\d+/g, '');
    if (box.dataset.sig !== sig) { box.innerHTML = html; box.dataset.sig = sig; }
    const key = day + both;
    if (lastPref && lastPref !== key && both) {
      box.classList.remove('reveal'); void box.offsetWidth; box.classList.add('reveal');
      if (!$('#view-nous').hidden && pref(day, 'a').c === pref(day, 'b').c) confetti();
    }
    lastPref = key;
  }
  function choosePref(b) {
    const day = b.dataset.day, c = +b.dataset.pref;
    if (pref(day, me()) && pref(day, other(me()))) return; // tout est dévoilé : on ne change plus d'avis
    haptic([8, 30, 14]);
    if (pref(day, me())?.c !== c) store.upsert('answers', { id: `${day}|${me()}|pref`, kind: 'pref', day, who: me(), o: prefOf(day), c });
  }

  let lastBoth = null;
  function paintQuestion() {
    const day = todayISO(), both = !!answer(day, 'a') && !!answer(day, 'b'), s = streak(), box = $('#qHalf');
    const html = `<div class="card-head"><h2>Question du jour</h2>${s > 1 ? `<span class="streak">🔥 ${s} jours</span>` : ''}<button type="button" class="text-btn" data-history>Souvenirs</button></div>
      <p class="q-text">${esc(questionOf(day))}</p><div class="q-answers">${bubbles(day)}</div>`;
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
    const key = day + both;
    if (lastBoth && lastBoth !== key && both) { box.classList.remove('reveal'); void box.offsetWidth; box.classList.add('reveal'); if (!$('#view-nous').hidden) confetti(); }
    lastBoth = key;
  }
  function openAnswer(day) {
    const m = answer(day, me());
    openSheet(`<div class="sheet-head"><h3>Ta réponse</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <p class="q-text small">${esc(questionOf(day))}</p>
      <textarea class="field q-area" id="qText" maxlength="240" rows="4" aria-label="Ta réponse" placeholder="Sois honnête…">${esc(m?.text || '')}</textarea>
      <div class="sheet-actions"><button class="btn primary" data-save>${m ? 'Enregistrer' : 'Envoyer'}</button></div>`, {
      onMount(sheet, close) {
        const t = $('#qText', sheet);
        $('[data-save]', sheet).addEventListener('click', () => {
          const text = t.value.trim();
          if (!text) { shake(t); t.focus(); return; }
          store.upsert('answers', { id: `${day}|${me()}`, day, who: me(), q: questionOf(day), text });
          haptic([8, 40, 8]);
          close();
          if (!m && !answer(day, other(me()))) toast(`Envoyé 🤫 ${nameOf(other(me()))} devra répondre pour la voir`);
        });
        t.focus();
      },
    });
  }
  function openHistory() {
    const has = d => answer(d, 'a') || answer(d, 'b'), hasPref = d => pref(d, 'a') || pref(d, 'b');
    const days = [...new Set(store.list('answers').map(a => a.day))].filter(d => d !== todayISO()).sort().reverse().slice(0, 90);
    openSheet(`<div class="sheet-head"><h3>Nos réponses</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      ${days.length ? days.map(d => `<div class="q-old"><span>${cap(new Date(d + 'T12:00').toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }))}</span>${has(d) ? `<h4>${esc(questionOf(d))}</h4>${bubbles(d)}` : ''}${hasPref(d) ? `<h4>Tu préfères…</h4><div data-tp>${prefHTML(d)}</div>` : ''}</div>`).join('')
        : `<div class="empty"><span class="em">📖</span><h3>Encore vide</h3><p>Demain, vos réponses d'aujourd'hui seront ici.</p></div>`}`, {
      onMount(sheet, close) { sheet.addEventListener('click', e => { const p = e.target.closest('[data-pref]'); if (p) { const box = p.closest('[data-tp]'), d = p.dataset.day; choosePref(p); box.innerHTML = prefHTML(d); return; } const b = e.target.closest('[data-answer]'); if (b) { close(); openAnswer(b.dataset.answer); } }); },
    });
  }

  /* ================================================================ jours ensemble et comptes à rebours */
  /** Prochaine date (numéro de jour) d'un évènement, en tenant compte de « chaque année ». */
  function nextDay(d) {
    const t = dayNum(todayISO());
    let n = dayNum(d.date);
    if (!d.yearly || n >= t) return n;
    const y = +todayISO().slice(0, 4), rest = d.date.slice(4);
    n = dayNum(y + rest);
    return n >= t ? n : dayNum(y + 1 + rest);
  }
  function duration(from) {
    const [y1, m1, d1] = from.split('-').map(Number), [y2, m2, d2] = todayISO().split('-').map(Number);
    let y = y2 - y1, m = m2 - m1, d = d2 - d1;
    if (d < 0) { m--; d += new Date(y2, m2 - 1, 0).getDate(); }
    if (m < 0) { y--; m += 12; }
    const p = [y && plural(y, 'an'), m && `${m} mois`, d && plural(d, 'jour')].filter(Boolean);
    return p.length > 1 ? p.slice(0, -1).join(', ') + ' et ' + p[p.length - 1] : p[0] || "C'est aujourd'hui !";
  }
  function countUp(el, to) {
    const from = +el.dataset.v || 0;
    el.dataset.v = to;
    if (from === to || reducedMotion()) { el.textContent = nf.format(to); return; }
    const t0 = performance.now(), d = 1300;
    const step = t => {
      const k = Math.max(0, Math.min(1, (t - t0) / d)), e = 1 - Math.pow(1 - k, 4);
      if (+el.dataset.v !== to) return;
      el.textContent = nf.format(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function paintTogether() {
    const c = store.get('dates', 'couple'), on = c && !c.deleted && c.date, box = $('#together');
    const key = on ? c.date + todayISO() : 'vide';
    const faces = `<div class="tg-faces">${av('a', 'big')}<span class="tg-heart">💜</span>${av('b', 'big')}</div>`;
    const sig = key + faces.replace(/svgav\d+/g, '');
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    if (!on) {
      box.innerHTML = `${faces}<div class="tg-ask">Depuis quand êtes-vous ensemble ?</div><button type="button" class="tg-btn" data-couple>Choisir la date</button>`;
      return;
    }
    const n = dayNum(todayISO()) - dayNum(c.date), next = nextDay({ date: c.date, yearly: true }) - dayNum(todayISO());
    const years = +isoOf(dayNum(todayISO()) + next).slice(0, 4) - +c.date.slice(0, 4);
    box.innerHTML = `${faces}<div class="tg-num"><b id="tgDays">0</b><span>${n > 1 ? 'jours' : 'jour'} ensemble</span></div>
      <div class="tg-sub">${duration(c.date)}</div>
      <div class="tg-next">${years < 1 ? '' : next === 0 ? `🎉 ${plural(years, 'an')} aujourd'hui !` : `Vos ${plural(years, 'an')} dans ${plural(next, 'jour')}`}</div>
      <button type="button" class="tg-edit" data-couple aria-label="Modifier la date">${ic('more')}</button>`;
    countUp($('#tgDays'), Math.max(0, n));
  }
  function paintDates() {
    const t = dayNum(todayISO());
    const list = store.list('dates').filter(d => d.id !== 'couple' && d.date).map(d => ({ ...d, n: nextDay(d) - t })).filter(d => d.n >= 0).sort((a, b) => a.n - b.n);
    const html = list.map(d => `<button type="button" class="cd ${d.n === 0 ? 'today' : ''}" data-date="${esc(d.id)}"><span class="cd-e">${esc(d.emoji)}</span>
      <b>${d.n === 0 ? "C'est le jour !" : d.n === 1 ? 'Demain' : `${nf.format(d.n)} <small>jours</small>`}</b><span class="cd-t">${esc(d.title)}</span></button>`).join('')
      + `<button type="button" class="cd cd-new" data-date="">${ic('plus')}<span class="cd-t">Compte à rebours</span></button>`;
    const box = $('#dates');
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }
  function openCouple() {
    const c = store.get('dates', 'couple');
    openSheet(`<div class="sheet-head"><h3>Ensemble depuis…</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <input class="field" type="date" id="cDate" aria-label="Date" max="${todayISO()}" value="${esc(c?.date || '')}">
      <div class="sheet-actions"><button class="btn primary" data-save>Enregistrer</button></div>`, {
      onMount(sheet, close) {
        $('[data-save]', sheet).addEventListener('click', () => {
          const i = $('#cDate', sheet);
          if (!i.value || i.value > todayISO()) { shake(i); return; }
          store.upsert('dates', { id: 'couple', date: i.value });
          close(); confetti(); haptic([8, 40, 8]);
        });
      },
    });
  }
  function openDate(d) {
    let emoji = d?.emoji || '✈️', yearly = !!d?.yearly;
    openSheet(`<div class="sheet-head"><h3>${d ? 'Modifier' : 'Nouveau compte à rebours'}</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
      <input class="field" id="dTitle" maxlength="30" aria-label="Titre" placeholder="Quoi ? (ex. Vacances en Italie)" value="${esc(d?.title || '')}">
      <div class="field-label">Quand ?</div><input class="field" type="date" id="dDate" aria-label="Date" value="${esc(d?.date || '')}">
      <div class="field-label">Se répète</div>${seg('yearly', [{ v: '', l: 'Une seule fois' }, { v: '1', l: 'Chaque année' }], yearly ? '1' : '')}
      <div class="field-label">Icône</div><div class="emoji-grid six">${[...new Set([emoji, ...DATE_EMOJIS])].slice(0, 12).map(e => `<button type="button" class="emoji-opt ${e === emoji ? 'on' : ''}" data-emoji="${esc(e)}">${esc(e)}</button>`).join('')}</div>
      <div class="sheet-actions">${d ? `<button class="btn ghost danger" data-del aria-label="Supprimer">${ic('trash')}</button>` : ''}<button class="btn primary" data-save>${d ? 'Enregistrer' : 'Ajouter'}</button></div>`, {
      onMount(sheet, close) {
        bindSegs(sheet, (_, v) => { yearly = !!v; });
        $('.emoji-grid', sheet).addEventListener('click', e => {
          const b = e.target.closest('.emoji-opt'); if (!b) return;
          emoji = b.dataset.emoji; haptic(5);
          $$('.emoji-opt', sheet).forEach(x => x.classList.toggle('on', x === b));
        });
        $('[data-save]', sheet).addEventListener('click', () => {
          const t = $('#dTitle', sheet), i = $('#dDate', sheet);
          if (!t.value.trim()) { shake(t); t.focus(); return; }
          if (!i.value || (!yearly && i.value < todayISO())) { shake(i); toast('Choisis une date à venir'); return; }
          store.upsert('dates', { id: d?.id || uid(), title: cap(t.value.trim()), date: i.value, yearly, emoji });
          haptic([8, 40, 8]); close();
        });
        $('[data-del]', sheet)?.addEventListener('click', () => {
          const rec = store.get('dates', d.id);
          store.remove('dates', d.id); close();
          toast(`« ${d.title} » supprimé`, { action: 'Annuler', onAction: () => store.restore('dates', rec) });
        });
      },
    });
  }

  /* ================================================================ construction */
  function build() {
    built = true;
    $('#view-nous').innerHTML = `
      <div class="together" id="together"></div>
      <div class="dates" id="dates"></div>
      <div class="ncard send" id="sendCard">
        <div class="card-head"><h2 id="sendTitle"></h2><button type="button" class="mute" id="muteBtn"></button></div>
        <div class="orb-zone" id="orbZone">
          <span class="halo"></span><span class="wave"></span><span class="wave w2"></span>
          <button type="button" class="orb" id="orb"><svg viewBox="0 0 100 100" aria-hidden="true"><circle id="orbRing" cx="50" cy="50" r="47"/></svg><span class="pk" id="orbEmoji"></span><span class="orb-num" id="orbNum"></span></button>
        </div>
        <div class="orb-label" id="orbLabel"></div>
        <div class="pk-chips">${POKES.map(p => `<button type="button" class="pk-chip" data-poke="${p.id}" style="--k1:${p.c1};--k2:${p.c2}"><span class="pk"><i>${p.m}</i><b>${p.s}</b></span><small>${p.chip}</small></button>`).join('')}</div>
      </div>
      <div class="ncard question" id="qCard"><div id="qHalf"></div><div class="tp" id="tpHalf"></div></div>
      <div class="ncard scores">
        <div class="card-head"><h2>Le grand match</h2></div>
        ${seg('period', [{ v: 'wk', l: 'Cette semaine' }, { v: 'total', l: 'Depuis toujours' }], period)}
        <div class="score-head" id="scoreHead"></div>
        ${POKES.map(p => `<div class="score" data-id="${p.id}"><span class="sc-a"></span><div class="sc-mid"><small>${p.m}${p.s} ${cap(p.many)}</small><span class="sc-bar"><i></i></span></div><span class="sc-b"></span></div>`).join('')}
      </div>`;
    const v = $('#view-nous');
    bindOrb();
    bindSegs(v, (_, x) => { period = x; paintScores(); });
    v.addEventListener('click', e => {
      const chip = e.target.closest('[data-poke]');
      if (chip) { haptic(6); return setType(chip.dataset.poke); }
      if (e.target.closest('#muteBtn')) { localStorage.setItem('duo:mute', muted() ? '0' : '1'); haptic(5); paintSender(); return; }
      if (e.target.closest('[data-couple]')) return openCouple();
      const d = e.target.closest('[data-date]');
      if (d) { haptic(5); return openDate(d.dataset.date ? store.get('dates', d.dataset.date) : null); }
      const p = e.target.closest('[data-pref]');
      if (p) return choosePref(p);
      const q = e.target.closest('[data-answer]');
      if (q) { haptic(5); return openAnswer(q.dataset.answer); }
      if (e.target.closest('[data-history]')) openHistory();
    });
  }
  function render() {
    if (!built) build();
    paintTogether(); paintDates(); paintSender(); paintQuestion(); paintPref(); paintScores();
    $('#badgeNous').hidden = !waiting();
    checkIncoming();
  }

  /** Petits messages quand l'autre fait quelque chose pendant que l'app est ouverte (les envois ont leur animation). */
  function messages(incoming, who) {
    const out = [];
    for (const { col, rec, prev } of incoming) {
      if (rec.deleted) continue;
      if (col === 'answers' && !prev) out.push(rec.kind === 'pref' ? `${who} a choisi son « Tu préfères… »` : `${who} a répondu à la question du jour`);
      if (col === 'dates' && !prev && rec.id !== 'couple') out.push(`${who} a ajouté ${rec.emoji} ${rec.title}`);
    }
    return out;
  }
  return { render, messages };
}
