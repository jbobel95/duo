import { store, uid, encodeCfg, decodeCfg, testRepo, normalizeRepo } from './sync.js';

/* ================================================================ outils */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eurFmt = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' });
const money = c => eurFmt.format((c || 0) / 100);
const haptic = (p = 8) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const parseAmount = s => { const n = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) : 0; };
const fmtDay = iso => new Date(iso + 'T12:00').toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' });
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const fmtMonth = key => cap(new Date(key + '-01T12:00').toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }));
const timeAgo = t => {
  if (!t) return 'jamais';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 10) return "à l'instant";
  if (s < 60) return `il y a ${s} s`;
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  return new Date(t).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
};

const P = {
  cart: '<path d="M3 4h2l2.3 10.6a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 1.9-1.5L20.5 8H6.1"/><circle cx="10" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/>',
  wallet: '<path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2.5"/><path d="M3 6a2 2 0 0 0 2 2h14a2 2 0 0 1 2 2v2.5h-4a2 2 0 0 0 0 4h4"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.4-4.6L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.4 4.6L20 16"/><path d="M20 20v-4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V5.5A1.5 1.5 0 0 1 6.5 4H15"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

const CATS = [
  { id: 'courses', e: '🛒', l: 'Courses' },
  { id: 'resto', e: '🍽️', l: 'Resto' },
  { id: 'maison', e: '🏠', l: 'Maison' },
  { id: 'transport', e: '🚗', l: 'Transport' },
  { id: 'sortie', e: '🎉', l: 'Sorties' },
  { id: 'voyage', e: '✈️', l: 'Voyage' },
  { id: 'sante', e: '💊', l: 'Santé' },
  { id: 'cadeau', e: '🎁', l: 'Cadeau' },
  { id: 'autre', e: '✨', l: 'Autre' },
];
const catOf = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];

/* ================================================================ personnes */
const me = () => store.cfg?.me || 'a';
const other = w => (w === 'a' ? 'b' : 'a');
const nameOf = w => store.data.meta.names?.[w] || (w === 'a' ? 'Moi' : 'Toi');
const initial = w => (nameOf(w)[0] || '?').toUpperCase();

/* ================================================================ avatars rigolos */
const AVATARS = [
  { id: 'dino', svg: 'boxerDino', l: 'Boxer à dinos' },
  { id: 'pingouin', m: '🐧', a: '🎩', l: 'Pingouin chic' },
  { id: 'chat', m: '🐱', a: '🎧', l: 'Chat DJ' },
  { id: 'licorne', m: '🦄', a: '🎉', l: 'Licorne fêtarde' },
  { id: 'avocat', m: '🥑', a: '💪', l: 'Avocat musclé' },
  { id: 'paresseux', m: '🦥', a: '☕', l: 'Paresseux caféiné' },
  { id: 'pizza', m: '🍕', a: '🚀', l: 'Pizza astronaute' },
  { id: 'grenouille', m: '🐸', a: '👑', l: 'Grenouille royale' },
  { id: 'banane', m: '🍌', a: '🕶️', l: 'Banane stylée' },
  { id: 'poulpe', m: '🐙', a: '💕', l: 'Poulpe câlin' },
  { id: 'patate', m: '🥔', a: '🏖️', l: 'Patate en vacances' },
  { id: 'raton', m: '🦝', a: '🍪', l: 'Raton voleur de cookies' },
  { id: 'fantome', m: '👻', a: '🍩', l: 'Fantôme gourmand' },
  { id: 'tortue', m: '🐢', a: '⚡', l: 'Tortue turbo' },
  { id: 'cochon', m: '🐷', a: '🛁', l: 'Cochon au bain' },
  { id: 'alien', m: '👽', a: '🌮', l: 'Alien taco' },
  { id: 'loutre', m: '🦦', a: '🧣', l: 'Loutre frileuse' },
  { id: 'croissant', m: '🥐', a: '😎', l: 'Croissant trop cool' },
  { id: 'chien', m: '🐶', a: '🍝', l: 'Chien spaghetti' },
  { id: 'panda', m: '🐼', a: '🎸', l: 'Panda rockeur' },
  { id: 'poussin', m: '🐥', a: '🛹', l: 'Poussin skateur' },
  { id: 'hamster', m: '🐹', a: '🍿', l: 'Hamster cinéphile' },
  { id: 'escargot', m: '🐌', a: '🏎️', l: 'Escargot pilote' },
  { id: 'brocoli', m: '🥦', a: '🎤', l: 'Brocoli chanteur' },
];
const avatarById = id => AVATARS.find(x => x.id === id);

// Illustrations maison (SVG). `ID` est remplacé par un identifiant unique à chaque rendu.
const SVG_AV = {
  boxerDino: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <defs><clipPath id="ID"><path d="M7 21h50l2.6 24.5a2.2 2.2 0 0 1-2.2 2.5H37.2a2.2 2.2 0 0 1-2.1-1.7L32 33l-3.1 13.3a2.2 2.2 0 0 1-2.1 1.7H6.6a2.2 2.2 0 0 1-2.2-2.5z"/></clipPath></defs>
    <path d="M7 21h50l2.6 24.5a2.2 2.2 0 0 1-2.2 2.5H37.2a2.2 2.2 0 0 1-2.1-1.7L32 33l-3.1 13.3a2.2 2.2 0 0 1-2.1 1.7H6.6a2.2 2.2 0 0 1-2.2-2.5z" fill="#bfe3ff" stroke="#24507a" stroke-width="2.2" stroke-linejoin="round"/>
    <g clip-path="url(#ID)" font-size="9" text-anchor="middle" dominant-baseline="central">
      <circle cx="12" cy="26" r="1.5" fill="#8cc8f5"/><circle cx="51" cy="27" r="1.5" fill="#8cc8f5"/><circle cx="19" cy="42" r="1.3" fill="#8cc8f5"/><circle cx="47" cy="41" r="1.3" fill="#8cc8f5"/>
      <circle cx="30" cy="27" r="1.1" fill="#ffd166"/><circle cx="56" cy="36" r="1" fill="#ffd166"/><circle cx="9" cy="37" r="1" fill="#ff8fab"/><circle cx="40" cy="26" r="1" fill="#ff8fab"/>
      <text x="20" y="27.5" transform="rotate(-12 20 27.5)">🦖</text>
      <text x="44" y="31" transform="rotate(10 44 31)">🦕</text>
      <text x="14" y="38" transform="rotate(8 14 38)">🦕</text>
      <text x="50" y="43" font-size="7" transform="rotate(-10 50 43)">🦖</text>
      <text x="25" y="42.5" font-size="6.5">🦖</text>
      <text x="38" y="40" font-size="6.5" transform="rotate(14 38 40)">🦕</text>
    </g>
    <path d="M32 22.5v9.5" stroke="#24507a" stroke-width="1.5" stroke-linecap="round" opacity=".5"/>
    <path d="M6.2 44.2h22.3M35.5 44.2h22.3" stroke="#3b82c4" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="5.5" y="12.5" width="53" height="9.5" rx="3.5" fill="#3b82c4" stroke="#24507a" stroke-width="2.2"/>
    <path d="M9.5 17.2h13M41.5 17.2h13" stroke="#d6ecff" stroke-width="1.3" stroke-dasharray="2.6 2.2" stroke-linecap="round"/>
    <text x="32" y="17.6" font-size="5" font-weight="900" fill="#fff" text-anchor="middle" dominant-baseline="central" font-family="system-ui, sans-serif" letter-spacing=".4">RAWR</text>
  </svg>`,
};
let svgSeq = 0;
const randomAvatar = () => AVATARS[Math.floor(Math.random() * AVATARS.length)].id;
/** Pastille d'avatar d'une personne (ou d'un avatar précis avec avId). */
function av(w, cls = '', avId) {
  const A = avatarById(avId || store.data.meta.avatars?.[w]);
  if (!A) return `<span class="avatar av-${w} ${cls}">${esc(initial(w))}</span>`;
  if (A.svg) return `<span class="avatar svgav av-${w} ${cls}" title="${esc(A.l)}">${SVG_AV[A.svg].replace(/ID/g, 'svgav' + ++svgSeq)}</span>`;
  return `<span class="avatar emo av-${w} ${cls}" title="${esc(A.l)}"><i>${A.m}</i><b>${A.a}</b></span>`;
}
const avatarGrid = (w, cur) => `<div class="av-grid">${AVATARS.map(A =>
  `<button type="button" class="av-opt ${A.id === cur ? 'on' : ''}" data-av="${A.id}">${av(w, 'big', A.id)}<span>${esc(A.l)}</span></button>`).join('')}</div>`;
function bindAvatarGrid(root, onPick) {
  $('.av-grid', root).addEventListener('click', e => {
    const b = e.target.closest('.av-opt'); if (!b) return;
    $$('.av-opt', root).forEach(x => x.classList.toggle('on', x === b));
    haptic(6);
    onPick(b.dataset.av);
  });
}

function openAvatarPicker(w) {
  openSheet(`
    <div class="sheet-head"><h3>${w === me() ? 'Ton icône' : 'Icône de ' + esc(nameOf(w))}</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
    ${avatarGrid(w, store.data.meta.avatars?.[w])}`, {
    onMount(sheet, close) {
      bindAvatarGrid(sheet, id => {
        store.setMeta({ avatars: { ...(store.data.meta.avatars || {}), [w]: id } });
        setTimeout(close, 220);
        toast(`${avatarById(id).m || '🩲'} ${avatarById(id).l} !`);
      });
    },
  });
}

/* ================================================================ toasts, feuilles, segments */
function toast(msg, { action, onAction, ms = 4200 } = {}) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  $('#toasts').appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  const kill = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 350); };
  const timer = setTimeout(kill, ms);
  if (action) t.querySelector('button').onclick = () => { clearTimeout(timer); haptic(); onAction(); kill(); };
  return kill;
}

function openSheet(html, { onMount, onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="backdrop"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grabber"></div>${html}</div>`;
  $('#layer').appendChild(wrap);
  document.body.classList.add('no-scroll');
  const sheet = $('.sheet', wrap);
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    document.activeElement?.blur?.();
    wrap.classList.remove('open');
    onClose?.();
    setTimeout(() => { wrap.remove(); if (!$('#layer').children.length) document.body.classList.remove('no-scroll'); }, 380);
  };
  $('.backdrop', wrap).addEventListener('click', close);
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });

  // Glisser vers le bas pour fermer (depuis la poignée ou l'en-tête)
  let drag = null;
  sheet.addEventListener('pointerdown', e => {
    if (!e.target.closest('.grabber, .sheet-head') || e.target.closest('button')) return;
    drag = { y: e.clientY, dy: 0, id: e.pointerId };
    sheet.setPointerCapture(e.pointerId);
    sheet.style.transition = 'none';
  });
  sheet.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    sheet.style.transform = `translateY(${drag.dy}px)`;
  });
  const endDrag = () => {
    if (!drag) return;
    const dy = drag.dy; drag = null;
    sheet.style.transition = '';
    sheet.style.transform = '';
    if (dy > 110) close();
  };
  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);

  onMount?.(sheet, close);
  requestAnimationFrame(() => wrap.classList.add('open'));
  return close;
}

function seg(name, options, value) {
  const i = Math.max(0, options.findIndex(o => o.v === value));
  return `<div class="seg" data-seg="${name}" style="--n:${options.length};--i:${i}"><span class="seg-glider"></span>${options
    .map((o, k) => `<button type="button" data-v="${esc(o.v)}" class="${k === i ? 'on' : ''}">${o.l}</button>`).join('')}</div>`;
}
function bindSegs(root, onChange) {
  root.addEventListener('click', e => {
    const b = e.target.closest('.seg button');
    if (!b || !root.contains(b)) return;
    const s = b.parentElement;
    const btns = $$('button', s);
    const i = btns.indexOf(b);
    s.style.setProperty('--i', i);
    btns.forEach((x, k) => x.classList.toggle('on', k === i));
    haptic(5);
    onChange?.(s.dataset.seg, b.dataset.v);
  });
}

function confetti() {
  if (reducedMotion()) return;
  const colors = ['#7c5cff', '#ff5c8a', '#ffaa6e', '#34d399', '#facc15', '#60a5fa'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.className = 'confetti';
    p.style.background = colors[i % colors.length];
    if (i % 3 === 0) p.style.borderRadius = '50%';
    document.body.appendChild(p);
    const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 240;
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 220;
    p.animate([
      { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 520}px)) rotate(${Math.random() * 900 - 450}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.15,.6,.35,1)' }).onfinish = () => p.remove();
  }
}

function animateMoney(el, to) {
  const from = +el.dataset.v || 0;
  el.dataset.v = to;
  if (from === to || reducedMotion()) { el.textContent = money(to); return; }
  const t0 = performance.now(), d = 700;
  const step = t => {
    const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
    el.textContent = money(Math.round(from + (to - from) * e));
    if (k < 1 && +el.dataset.v === to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); haptic([10, 40, 10]); }

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}

/* ================================================================ installation */
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; renderInstall(); });
window.addEventListener('appinstalled', () => { installPrompt = null; renderInstall(); });

function installCardHTML(dismissible) {
  if (isStandalone()) return '';
  if (isIOS()) {
    return `<div class="install-card"><span class="install-ic">${ic('share')}</span><div>
      <b>Installe Duo sur ton iPhone</b><br>Dans Safari, touche <b>Partager</b> puis <b>« Sur l'écran d'accueil »</b>. Fais la configuration depuis l'app installée.</div>
      ${dismissible ? `<button class="icon-btn sm" data-dismiss-install aria-label="Masquer">${ic('close')}</button>` : ''}</div>`;
  }
  if (installPrompt) {
    return `<div class="install-card"><span class="install-ic">${ic('plus')}</span><div><b>Installer Duo</b><br>Ajoute l'app à ton écran d'accueil.</div>
      <button class="btn primary sm" data-install>Installer</button></div>`;
  }
  return '';
}
function renderInstall() {
  const slot = $('#installSlot');
  if (!slot) return;
  slot.innerHTML = (localStorage.getItem('duo:hideInstall') ? '' : installCardHTML(true)) + pushCardHTML();
  const ob = $('#obInstall');
  if (ob) ob.innerHTML = installCardHTML(false);
}
document.addEventListener('click', async e => {
  if (e.target.closest('[data-install]') && installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null; renderInstall();
  }
  if (e.target.closest('[data-dismiss-install]')) { localStorage.setItem('duo:hideInstall', '1'); renderInstall(); }
});

/* ================================================================ notifications push */
// L'abonnement de chaque téléphone est rangé dans data.json (collection `subs`).
// Une tâche GitHub Actions du dépôt duo-data envoie les notifications à chaque modification.
const VAPID_PUBLIC = 'BMkamFT5SlGqJ26pZlUVN5dr5D--UIK2o62LF3zFxDYEMSSm9z9PDPVrEhEbKa0QYcz_ajgmh-3f0bLdOnpACh0';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function deviceId() {
  let id = localStorage.getItem('duo:device');
  if (!id) { id = uid(); localStorage.setItem('duo:device', id); }
  return id;
}
const deviceLabel = () => /iphone|ipad/i.test(navigator.userAgent) ? 'iPhone'
  : /samsung|SM-/i.test(navigator.userAgent) ? 'Samsung' : /android/i.test(navigator.userAgent) ? 'Android' : 'ordinateur';
function b64uToBytes(s) {
  const b = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, c => c.charCodeAt(0));
}
async function currentSub() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
function saveSub(sub) {
  const j = sub.toJSON();
  const id = deviceId();
  const prev = store.get('subs', id);
  if (prev && !prev.deleted && prev.endpoint === j.endpoint && prev.who === me()) return;
  store.upsert('subs', { id, who: me(), endpoint: j.endpoint, keys: j.keys, device: deviceLabel() });
}
async function enablePush() {
  if (!pushSupported()) {
    throw new Error(isIOS() && !isStandalone() ? "Installe d'abord Duo sur l'écran d'accueil et ouvre-le depuis l'icône." : 'Ce navigateur ne gère pas les notifications.');
  }
  if (!store.synced) throw new Error('Les notifications ont besoin de la synchronisation GitHub.');
  const perm = await Notification.requestPermission(); // doit rester le premier « await » (geste de l'utilisateur)
  if (perm !== 'granted') throw new Error('Notifications refusées. Autorise-les dans les réglages du téléphone → Notifications → Duo.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(VAPID_PUBLIC) });
  saveSub(sub);
}
async function disablePush() {
  const sub = await currentSub();
  await sub?.unsubscribe().catch(() => {});
  if (store.get('subs', deviceId())) store.remove('subs', deviceId());
}
async function refreshPush() {
  if (!pushSupported() || Notification.permission !== 'granted' || !store.synced) return;
  const sub = await currentSub().catch(() => null);
  if (sub) saveSub(sub);
}
async function testNotification() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('🔔 Duo', { body: 'Les notifications marchent sur ce téléphone !', icon: './icons/icon-192.png', badge: './icons/badge-96.png', tag: 'duo-test' });
}
function pushCardHTML() {
  if (!store.synced || !pushSupported() || Notification.permission !== 'default' || localStorage.getItem('duo:hidePush')) return '';
  return `<div class="install-card"><span class="install-ic">🔔</span><div><b>Notifications</b><br>Sois prévenu·e quand ${esc(nameOf(other(me())))} ajoute un article ou une dette.</div>
    <button class="btn primary sm" data-push-on>Activer</button><button class="icon-btn sm" data-dismiss-push aria-label="Masquer">${ic('close')}</button></div>`;
}
async function turnPushOn() {
  try { await enablePush(); toast('Notifications activées 🔔'); haptic([8, 40, 8]); }
  catch (e) { toast(e.message, { ms: 6000 }); }
  renderInstall();
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-push-on]')) turnPushOn();
  if (e.target.closest('[data-dismiss-push]')) { localStorage.setItem('duo:hidePush', '1'); renderInstall(); }
});

/* ================================================================ en-tête & onglets */
let tab = localStorage.getItem('duo:tab') === 'depenses' ? 'depenses' : 'courses';

const STATUS = {
  ok: 'Synchronisé',
  syncing: 'Synchronisation…',
  offline: 'Hors ligne : les changements partiront plus tard',
  error: 'Erreur de synchronisation',
  local: 'Mode local (pas de synchronisation)',
  idle: 'En attente',
};
const syncState = () => (store.synced ? store.status : 'local');

function renderHeader() {
  const h = new Date().getHours();
  const hello = h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Hello' : 'Bonsoir';
  $('#eyebrow').textContent = `${hello} ${nameOf(me())} 👋`;
  $('#pageTitle').textContent = tab === 'courses' ? 'Courses' : 'Dépenses';
  const s = syncState();
  const btn = $('#syncBtn');
  btn.dataset.status = s;
  btn.classList.toggle('spinning', s === 'syncing');
  btn.title = s === 'error' && store.error ? store.error : STATUS[s];
}

function setTab(t, animate = true) {
  tab = t;
  localStorage.setItem('duo:tab', t);
  $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  $('.tabbar').dataset.active = t;
  $$('.view').forEach(v => {
    const on = v.dataset.view === t;
    v.hidden = !on;
    if (on && animate) { v.classList.remove('view-in'); void v.offsetWidth; v.classList.add('view-in'); }
  });
  renderHeader();
  window.scrollTo({ top: 0 });
}

/* ================================================================ courses */
const seenItems = new Set();
let firstCourses = true;
let suppressClick = false;

function parseItem(text) {
  let t = text.trim().replace(/\s+/g, ' ');
  let qty = 1, m;
  if ((m = t.match(/^(\d{1,3})\s*[x×]?\s+(.+)$/i))) { qty = +m[1]; t = m[2]; }
  else if ((m = t.match(/^(.+?)\s*[x×]\s*(\d{1,3})$/i))) { t = m[1]; qty = +m[2]; }
  return { name: cap(t), qty: Math.max(1, Math.min(999, qty)) };
}

function addItem(text) {
  const { name, qty } = parseItem(text);
  if (!name) return;
  const existing = store.list('items').find(i => !i.done && i.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    store.upsert('items', { id: existing.id, qty: (existing.qty || 1) + qty });
    toast(`${name} : quantité ×${(existing.qty || 1) + qty}`);
  } else {
    store.upsert('items', { id: uid(), name, qty, done: false, by: me() });
  }
  haptic(6);
}

function renderCourses() {
  const items = store.list('items');
  const todo = items.filter(i => !i.done).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const done = items.filter(i => i.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const total = items.length;
  const pct = total ? done.length / total : 0;

  // Héros
  const C = 2 * Math.PI * 26;
  const fg = $('#ringFg');
  fg.style.strokeDasharray = C;
  fg.style.strokeDashoffset = C * (1 - pct);
  $('#ringPct').textContent = total ? `${Math.round(pct * 100)}%` : '—';
  $('#todoCount').textContent = todo.length;
  $('#todoWord').textContent = todo.length > 1 ? ' articles' : ' article';
  $('#coursesSub').textContent = !total ? 'La liste est vide' : !todo.length ? 'Tout est dans le panier 🎉'
    : done.length ? `à acheter · ${done.length} dans le panier` : 'à acheter';
  $('#badgeCourses').textContent = todo.length || '';

  const row = it => {
    const isNew = !seenItems.has(it.id) && !firstCourses;
    seenItems.add(it.id);
    const by = it.by || 'a';
    return `<li class="item ${it.done ? 'done' : ''} ${isNew ? 'enter' : ''}" data-id="${esc(it.id)}">
      <div class="swipe-bg">${ic('trash')}</div>
      <div class="item-body">
        <span class="check">${ic('check')}</span>
        <span class="item-name">${esc(it.name)}</span>
        ${it.qty > 1 ? `<span class="qty">×${it.qty}</span>` : ''}
        ${av(by)}
      </div></li>`;
  };

  let html = '';
  if (!total) {
    html = `<div class="empty"><span class="em">🧺</span><h3>Rien à acheter</h3><p>Ajoute un article ci-dessus.<br>Il apparaîtra aussi chez ${esc(nameOf(other(me())))}.</p></div>`;
  } else {
    if (todo.length) html += `<ul class="list">${todo.map(row).join('')}</ul>`;
    else html += `<div class="all-done"><span>🎉</span> Tout est dans le panier !</div>`;
    if (done.length) {
      html += `<div class="section-head"><h2>Dans le panier <span>${done.length}</span></h2><button class="text-btn" data-act="clear-done">Vider le panier</button></div>
        <ul class="list list-done">${done.map(row).join('')}</ul>`;
    }
    html += `<p class="tip">Touche pour cocher · glisse vers la gauche pour supprimer</p>`;
  }
  $('#coursesList').innerHTML = html;
  firstCourses = false;
  renderSuggest();
}

function renderSuggest() {
  const box = $('#suggest');
  const input = $('#addInput');
  if (document.activeElement !== input) { box.innerHTML = ''; return; }
  const q = input.value.trim().toLowerCase();
  const inList = new Set(store.list('items').filter(i => !i.done).map(i => i.name.toLowerCase()));
  const hidden = new Set(store.data.meta.hiddenSugg || []);
  const all = Object.values(store.data.items).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const names = new Set(), out = [];
  for (const it of all) {
    const n = it.name.toLowerCase();
    if (names.has(n) || inList.has(n) || hidden.has(n)) continue;
    names.add(n);
    if (q && !n.includes(q)) continue;
    out.push(it.name);
    if (out.length >= 8) break;
  }
  box.innerHTML = out.map(n => `<span class="chip"><button type="button" class="chip-add" data-name="${esc(n)}">${ic('plus')}${esc(n)}</button><button type="button" class="chip-x" data-hide="${esc(n)}" aria-label="Ne plus proposer ${esc(n)}">${ic('close')}</button></span>`).join('');
}

function toggleItem(li) {
  const it = store.get('items', li.dataset.id);
  if (!it) return;
  haptic(it.done ? 5 : [6, 30, 6]);
  li.classList.add(it.done ? 'unchecking' : 'checking');
  setTimeout(() => store.upsert('items', { id: it.id, done: !it.done, doneAt: Date.now() }), 320);
}

function deleteItem(id) {
  const rec = store.get('items', id);
  if (!rec) return;
  store.remove('items', id);
  toast(`« ${rec.name} » supprimé`, { action: 'Annuler', onAction: () => store.restore('items', rec) });
}

function attachSwipe(container, onDelete) {
  let st = null;
  container.addEventListener('pointerdown', e => {
    const body = e.target.closest('.item-body');
    if (!body) return;
    st = { body, li: body.closest('li'), x: e.clientX, y: e.clientY, dx: 0, active: false, id: e.pointerId };
  });
  container.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.active) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        st.active = true;
        try { st.body.setPointerCapture(e.pointerId); } catch {}
        st.li.classList.add('swiping');
      } else if (Math.abs(dy) > 10) { st = null; return; } else return;
    }
    st.dx = Math.min(0, dx);
    const resist = st.dx < -120 ? -120 + (st.dx + 120) * 0.4 : st.dx;
    st.body.style.transform = `translateX(${resist}px)`;
    const armed = st.dx < -90;
    if (armed !== st.li.classList.contains('armed')) { st.li.classList.toggle('armed', armed); if (armed) haptic(8); }
  });
  const end = () => {
    if (!st) return;
    const s = st; st = null;
    if (!s.active) return;
    suppressClick = true; setTimeout(() => (suppressClick = false), 80);
    s.li.classList.remove('swiping');
    if (s.dx < -90) {
      s.body.style.transform = 'translateX(-115%)';
      s.li.classList.add('leaving');
      setTimeout(() => onDelete(s.li.dataset.id), 230);
    } else {
      s.body.style.transform = '';
      s.li.classList.remove('armed');
    }
  };
  container.addEventListener('pointerup', end);
  container.addEventListener('pointercancel', end);
}

/* ================================================================ dépenses (deux cartes de dettes) */
// Une « dette » est un enregistrement de `expenses` :
//   payer = celui à qui on doit (créancier), le débiteur est donc other(payer)
//   amount = ce qui est dû (en centimes), total = montant de la dépense si elle était partagée en deux
//   settled = id du règlement qui l'a archivée (absent = dette ouverte)
// Un règlement : split = 'settle', payer = débiteur net, amount = montant net, entries = ids archivés.
const seenExp = new Set();
let firstExp = true;
let debtView = localStorage.getItem('duo:debtView'); // 'a' | 'b' : carte affichée
const selected = new Set(); // dettes cochées (local, non synchronisé)
const owedOf = x => (x.split === 'half' ? Math.round(x.amount / 2) : x.amount); // compat. anciennes données
const debtorOf = x => other(x.payer);
const openDebts = () => store.list('expenses').filter(x => x.split !== 'settle' && !x.settled);

const lastTotal = { a: 0, b: 0 }; // pour animer le montant d'une carte à l'autre
const sumOwed = arr => arr.reduce((s, x) => s + owedOf(x), 0);

function renderDepenses() {
  const open = openDebts();
  const o = other(me());
  const totals = { a: sumOwed(open.filter(x => debtorOf(x) === 'a')), b: sumOwed(open.filter(x => debtorOf(x) === 'b')) };

  // Sélecteur de personne (moi d'abord) + une seule carte
  if (debtView !== 'a' && debtView !== 'b') debtView = me();
  for (const id of [...selected]) { const x = store.get('expenses', id); if (!x || x.deleted || x.settled || debtorOf(x) !== debtView) selected.delete(id); }
  const sw = $('#debtSwitch');
  const order = [me(), o];
  $$('button', sw).forEach((b, k) => {
    const w = order[k];
    b.dataset.v = w;
    b.classList.toggle('on', w === debtView);
    b.innerHTML = `${av(w)}<span class="ps-txt"><span class="ps-name">${w === me() ? 'Moi' : esc(nameOf(w))}</span><b>${money(totals[w])}</b></span>`;
  });
  sw.style.setProperty('--i', order.indexOf(debtView));

  const card = w => {
    const mine = open.filter(x => debtorOf(x) === w)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
    const rows = mine.map(x => {
      const isNew = !seenExp.has(x.id) && !firstExp;
      seenExp.add(x.id);
      const by = x.by && x.by !== w ? ` · noté par ${x.by === me() ? 'toi' : nameOf(x.by)}` : '';
      const half = x.total ? ` · ½ de ${money(x.total)}` : x.split === 'half' ? ` · ½ de ${money(x.amount)}` : '';
      return `<li class="dc-item ${isNew ? 'enter' : ''} ${selected.has(x.id) ? 'sel' : ''}" data-id="${esc(x.id)}">
        <button class="dc-check" data-check="${esc(x.id)}" aria-label="Cocher">${ic('check')}</button>
        <span class="dc-ico">${catOf(x.cat).e}</span>
        <div class="dc-main"><div class="dc-title">${esc(x.title || catOf(x.cat).l)}</div><div class="dc-sub">${esc(fmtDay(x.date) + half + by)}</div></div>
        <div class="dc-amt">${money(owedOf(x))}</div></li>`;
    }).join('');
    const isMe = w === me();
    const n = mine.length;
    return `<div class="debt-card dc-${w}">
      <div class="dc-hero">
        <div class="dc-hero-top">${av(w)}${isMe ? `Tu dois à ${esc(nameOf(other(w)))}` : `${esc(nameOf(w))} te doit`}</div>
        <div class="dc-hero-amount" data-v="${lastTotal[w]}">${money(lastTotal[w])}</div>
        <div class="dc-hero-sub">${n ? `${n} dette${n > 1 ? 's' : ''} en cours` : 'Rien en cours ✨'}</div>
      </div>
      ${rows ? `<div class="dc-tools"><span>${selected.size ? `${selected.size} cochée${selected.size > 1 ? 's' : ''}` : 'Coche ce qui a été payé'}</span>
        <button class="text-btn" data-selall>${selected.size === mine.length ? 'Tout décocher' : 'Tout cocher'}</button></div>
        <ul class="dc-list">${rows}</ul>` : `<p class="dc-empty">${isMe ? 'Tu ne dois rien' : esc(nameOf(w)) + ' ne doit rien'} ✨</p>`}
      ${selected.size ? `<button class="dc-pay" data-pay>${ic('check')} Valider le paiement · ${money(sumOwed(mine.filter(x => selected.has(x.id))))}</button>` : ''}
      <button class="dc-add" data-add="${w}">${ic('plus')} ${isMe ? 'Noter ce que je dois' : 'Noter ce que ' + esc(nameOf(w)) + ' doit'}</button>
    </div>`;
  };
  $('#debtCards').innerHTML = card(debtView);
  animateMoney($('.dc-hero-amount'), totals[debtView]);
  lastTotal.a = totals.a; lastTotal.b = totals.b;

  // Historique des règlements
  const settles = store.list('expenses').filter(x => x.split === 'settle')
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  $('#historyList').innerHTML = settles.length ? `
    <div class="section-head"><h2>Paiements <span>${settles.length}</span></h2></div>
    <ul class="list">${settles.map(s => {
      const n = (s.entries || []).length;
      const what = s.amount ? `${s.payer === me() ? 'Tu as payé' : nameOf(s.payer) + ' a payé'} ${money(s.amount)}` : 'Remis à zéro';
      return `<li class="exp settle" data-settle="${esc(s.id)}"><span class="exp-ico">🤝</span>
        <div class="exp-main"><div class="exp-title">${esc(what)}</div><div class="exp-sub">${esc(fmtDay(s.date))} · ${n} dette${n > 1 ? 's' : ''} payée${n > 1 ? 's' : ''}</div></div>
        <div class="exp-right"><div class="exp-imp neu">Voir</div></div></li>`;
    }).join('')}</ul>` : '';
  firstExp = false;
}

function fitAmount(inp) { inp.style.width = `calc(${Math.max(4, inp.value.length)}ch + 6px)`; }
function bindAmount(inp, onChange) {
  fitAmount(inp);
  inp.addEventListener('input', () => {
    let v = inp.value.replace(/[^\d.,]/g, '').replace(/\./g, ',');
    const i = v.indexOf(',');
    if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, '').slice(0, 2);
    const [int, dec] = v.split(',');
    v = int.slice(0, 6) + (dec !== undefined ? ',' + dec : '');
    if (v !== inp.value) inp.value = v;
    fitAmount(inp);
    onChange?.();
  });
}
const centsToInput = c => (c / 100).toFixed(2).replace('.', ',');

function openDebtSheet(x, debtor) {
  const isEdit = !!x;
  const legacyHalf = x?.split === 'half';
  const st = x
    ? { ...x, debtor: debtorOf(x), half: !!x.total || legacyHalf, input: x.total || (legacyHalf ? x.amount : x.amount) }
    : { id: uid(), title: '', debtor: debtor || me(), half: false, input: 0, cat: 'courses', date: todayISO(), by: me() };
  const html = `
    <div class="sheet-head"><h3>${isEdit ? 'Modifier' : 'Nouvelle dette'}</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
    <div class="field-label" style="margin-top:4px">Qui doit ?</div>
    ${seg('debtor', [{ v: me(), l: `${esc(nameOf(me()))} (moi)` }, { v: other(me()), l: esc(nameOf(other(me()))) }], st.debtor)}
    <label class="amount-field"><input id="fAmount" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${st.input ? centsToInput(st.input) : ''}"><span>€</span></label>
    <button type="button" class="half-toggle ${st.half ? 'on' : ''}" id="fHalf"><span class="sw"></span>Dépense partagée : on divise par 2</button>
    <p class="hint center" id="fHint"></p>
    <input class="field" id="fTitle" placeholder="Pour quoi ? (ex. Delhaize, ciné…)" maxlength="60" value="${esc(st.title)}">
    <div class="cats" id="fCats">${CATS.map(c => `<button type="button" class="cat ${c.id === st.cat ? 'on' : ''}" data-cat="${c.id}"><span>${c.e}</span>${c.l}</button>`).join('')}</div>
    <div class="field-label">Date</div>
    <input class="field" type="date" id="fDate" value="${esc(st.date)}">
    <div class="sheet-actions">
      ${isEdit ? `<button class="btn ghost danger" data-del aria-label="Supprimer">${ic('trash')}</button>` : ''}
      <button class="btn primary" data-save>${isEdit ? 'Enregistrer' : 'Ajouter'}</button>
    </div>`;

  openSheet(html, {
    onMount(sheet, close) {
      const amt = $('#fAmount', sheet);
      const owed = () => { const a = parseAmount(amt.value); return st.half ? Math.round(a / 2) : a; };
      const hint = () => {
        const v = owed();
        const d = st.debtor, c = other(d);
        $('#fHint', sheet).innerHTML = !v ? '&nbsp;'
          : d === me() ? `Tu dois <b>${money(v)}</b> à ${esc(nameOf(c))}`
          : `${esc(nameOf(d))} te doit <b>${money(v)}</b>`;
      };
      bindAmount(amt, hint);
      bindSegs(sheet, (name, v) => { st[name] = v; hint(); });
      $('#fHalf', sheet).addEventListener('click', e => {
        st.half = !st.half; haptic(5);
        e.currentTarget.classList.toggle('on', st.half);
        hint();
      });
      hint();
      $('#fCats', sheet).addEventListener('click', e => {
        const b = e.target.closest('.cat'); if (!b) return;
        st.cat = b.dataset.cat; haptic(5);
        $$('.cat', sheet).forEach(c => c.classList.toggle('on', c === b));
      });
      $('[data-save]', sheet).addEventListener('click', () => {
        const a = parseAmount(amt.value);
        if (a <= 0) { shake($('.amount-field', sheet)); amt.focus(); return; }
        const rec = {
          id: st.id, payer: other(st.debtor), split: 'full', amount: st.half ? Math.round(a / 2) : a,
          total: st.half ? a : null, cat: st.cat, by: st.by || me(),
          title: $('#fTitle', sheet).value.trim() || catOf(st.cat).l,
          date: $('#fDate', sheet).value || todayISO(),
        };
        store.upsert('expenses', rec);
        haptic([8, 40, 8]);
        close();
        if (!isEdit) toast('Dette notée');
      });
      $('[data-del]', sheet)?.addEventListener('click', () => {
        const rec = store.get('expenses', st.id);
        store.remove('expenses', st.id);
        close();
        toast('Dette supprimée', { action: 'Annuler', onAction: () => store.restore('expenses', rec) });
      });
      if (!isEdit) amt.focus();
    },
  });
}

function validatePayment() {
  const items = [...selected].map(id => store.get('expenses', id))
    .filter(x => x && !x.deleted && !x.settled && debtorOf(x) === debtView);
  if (!items.length) return;
  const amount = sumOwed(items);
  const sid = uid();
  store.upsert('expenses', {
    id: sid, title: 'Paiement', amount, payer: debtView, split: 'settle', cat: 'settle',
    date: todayISO(), by: me(), entries: items.map(x => x.id), partial: true,
  });
  store.patchMany('expenses', items.map(x => ({ id: x.id, settled: sid })));
  selected.clear();
  haptic([10, 50, 10, 50, 20]);
  if (!openDebts().length) confetti();
  toast(`Paiement de ${money(amount)} validé ✓`, { action: 'Annuler', onAction: () => undoSettle(sid) });
}

function undoSettle(sid) {
  const s = store.get('expenses', sid);
  if (!s) return;
  store.patchMany('expenses', (s.entries || []).map(id => ({ id, settled: null })));
  store.remove('expenses', sid);
}

function openSettleDetail(sid) {
  const s = store.get('expenses', sid);
  if (!s) return;
  const items = (s.entries || []).map(id => store.get('expenses', id)).filter(x => x && !x.deleted);
  const line = x => `<li class="dc-item"><span class="dc-ico">${catOf(x.cat).e}</span>
    <div class="dc-main"><div class="dc-title">${esc(x.title)}</div><div class="dc-sub">${esc(nameOf(debtorOf(x)))} devait · ${esc(fmtDay(x.date))}</div></div>
    <div class="dc-amt">${money(owedOf(x))}</div></li>`;
  openSheet(`
    <div class="sheet-head"><h3>Paiement du ${esc(fmtDay(s.date))}</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
    <p class="muted" style="margin:0 0 12px">${esc(nameOf(s.payer))} a payé <b>${money(s.amount)}</b> à ${esc(nameOf(other(s.payer)))}.</p>
    <ul class="dc-list boxed">${items.map(line).join('') || '<p class="dc-empty">Aucune dette liée</p>'}</ul>
    <div class="sheet-actions"><button class="btn ghost danger block" data-undo>Annuler ce paiement</button></div>`, {
    onMount(sheet, close) {
      $('[data-undo]', sheet).addEventListener('click', () => {
        if (!confirm('Annuler ce paiement ? Les dettes reviennent dans la carte.')) return;
        undoSettle(sid);
        close();
        toast('Paiement annulé');
      });
    },
  });
}

/* ================================================================ réglages */
let widgetJS = null; // chargé à l'avance : sur iPhone, copier doit se faire tout de suite au toucher
function openSettings() {
  if (!widgetJS) fetch('widget-iphone.js', { cache: 'no-store' }).then(r => (r.ok ? r.text() : null)).then(t => { widgetJS = t; }).catch(() => {});
  const gh = store.synced;
  const theme = localStorage.getItem('duo:theme') || 'auto';
  const html = `
    <div class="sheet-head"><h3>Réglages</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>

    <div class="group"><h4>Vous deux</h4>
      <div class="group-card">
        <div class="row"><button class="av-edit" data-avedit="a" aria-label="Changer l'icône">${av('a', 'mid')}</button><input id="nA" value="${esc(store.data.meta.names.a)}" maxlength="20" aria-label="Prénom 1"></div>
        <div class="row"><button class="av-edit" data-avedit="b" aria-label="Changer l'icône">${av('b', 'mid')}</button><input id="nB" value="${esc(store.data.meta.names.b)}" maxlength="20" aria-label="Prénom 2"></div>
      </div>
      <p class="foot" style="margin-top:8px;text-align:left;padding-left:4px">Touche une icône pour la changer ✏️</p>
      <div class="field-label">Sur ce téléphone, c'est…</div>
      ${seg('me', [{ v: 'a', l: esc(nameOf('a')) }, { v: 'b', l: esc(nameOf('b')) }], me())}
    </div>

    <div class="group"><h4>Synchronisation</h4>
      <div class="group-card">
        <div class="row"><span class="status-line"><span class="dot" id="stDot"></span><span id="stText"></span></span></div>
        ${gh ? `<div class="row"><span class="muted">Dépôt</span><span class="mono">${ic('github')} ${esc(store.cfg.repo)}</span></div>
        <div class="row"><span class="muted">Requêtes GitHub</span><span class="mono" id="rateText">—</span></div>` : ''}
      </div>
      <div class="stack" style="margin-top:12px">
        ${gh ? `
          <button class="btn ghost block" data-a="sync">${ic('sync')} Synchroniser maintenant</button>
          <button class="btn ghost block" data-a="code">${ic('share')} Code pour ${esc(nameOf(other(me())))}</button>
          <button class="btn ghost block" data-a="token">Changer le jeton GitHub</button>`
        : `<button class="btn primary block" data-a="connect">${ic('github')} Connecter GitHub</button>`}
      </div>
    </div>

    ${gh ? `<div class="group"><h4>Notifications</h4>
      <div class="group-card">
        <div class="row"><span class="status-line"><span class="dot" id="pushDot"></span><span id="pushText">…</span></span></div>
        <div class="row"><span class="muted" id="pushOther"></span></div>
      </div>
      <div class="stack" style="margin-top:12px" id="pushBtns"></div>
    </div>` : ''}

    ${gh ? `<div class="group"><h4>Widget sur l'écran d'accueil</h4>
      <div class="group-card"><div class="row"><span class="muted" style="line-height:1.5">
        <b>iPhone</b> : installe l'app gratuite <b>Scriptable</b>, copie le script ci-dessous, colle-le dans un nouveau script Scriptable, lance-le une fois, puis ajoute un widget Scriptable (petit, moyen ou grand).<br>
        <b>Samsung</b> : appui long sur l'icône Duo → raccourcis « Ajouter », « Courses », « Dépenses ».</span></div></div>
      <div class="stack" style="margin-top:12px"><button class="btn ghost block" data-a="widget">${ic('copy')} Copier le script du widget iPhone</button></div>
    </div>` : ''}

    <div class="group"><h4>Apparence</h4>
      ${seg('theme', [{ v: 'auto', l: 'Auto' }, { v: 'light', l: 'Clair' }, { v: 'dark', l: 'Sombre' }], theme)}
    </div>

    <div class="group">
      <button class="btn ghost danger block" data-a="logout">Déconnecter ce téléphone</button>
      <p class="foot">Duo v1.0 · vos données vivent dans ${gh ? 'votre dépôt GitHub privé' : 'ce téléphone'}.</p>
    </div>`;

  let off;
  openSheet(html, {
    onClose: () => off?.(),
    onMount(sheet, close) {
      const paint = () => {
        const s = syncState();
        $('#stDot', sheet).dataset.status = s;
        $('#stText', sheet).textContent = s === 'error' ? store.error || STATUS.error
          : s === 'ok' ? `Synchronisé ${timeAgo(store.lastSync)}` : STATUS[s];
        const r = store.rate, rt = $('#rateText', sheet);
        if (rt && r) rt.textContent = `${r.remaining.toLocaleString('fr-BE')} / ${r.limit.toLocaleString('fr-BE')} restantes`;
      };
      paint();
      off = store.on(paint);
      const paintPush = async () => {
        if (!$('#pushText', sheet)) return;
        const o = other(me());
        const theirs = store.list('subs').filter(s => s.who === o);
        $('#pushOther', sheet).textContent = theirs.length
          ? `${nameOf(o)} : activées (${[...new Set(theirs.map(s => s.device))].join(', ')})` : `${nameOf(o)} : pas encore activées`;
        let state, text;
        if (!pushSupported()) { state = 'off'; text = isIOS() && !isStandalone() ? "Installe d'abord l'app sur l'écran d'accueil" : 'Non disponible ici'; }
        else if (Notification.permission === 'denied') { state = 'denied'; text = 'Bloquées dans les réglages du téléphone'; }
        else {
          const sub = await currentSub().catch(() => null);
          state = sub && Notification.permission === 'granted' ? 'on' : 'off';
          text = state === 'on' ? 'Activées sur ce téléphone' : 'Désactivées sur ce téléphone';
        }
        $('#pushDot', sheet).dataset.status = state === 'on' ? 'ok' : state === 'denied' ? 'error' : '';
        $('#pushText', sheet).textContent = text;
        $('#pushBtns', sheet).innerHTML = !pushSupported() || state === 'denied' ? ''
          : state === 'on'
            ? `<button class="btn ghost block" data-a="push-test">🔔 Tester l'affichage</button><button class="btn ghost block" data-a="push-off">Désactiver sur ce téléphone</button>`
            : `<button class="btn primary block" data-a="push-on">🔔 Activer les notifications</button>`;
      };
      paintPush();
      const saveNames = () => store.setMeta({ names: { a: $('#nA', sheet).value.trim() || 'Moi', b: $('#nB', sheet).value.trim() || 'Toi' } });
      $('#nA', sheet).addEventListener('change', saveNames);
      $('#nB', sheet).addEventListener('change', saveNames);
      bindSegs(sheet, (name, v) => {
        if (name === 'me') { store.saveCfg({ ...store.cfg, me: v }); renderAll(); refreshPush(); }
        if (name === 'theme') { localStorage.setItem('duo:theme', v); document.documentElement.dataset.theme = v; }
      });
      sheet.addEventListener('click', async e => {
        const ae = e.target.closest('[data-avedit]');
        if (ae) { close(); openAvatarPicker(ae.dataset.avedit); return; }
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        if (a === 'sync') store.sync();
        if (a === 'push-on') { await turnPushOn(); paintPush(); }
        if (a === 'push-off') { await disablePush(); toast('Notifications désactivées'); paintPush(); renderInstall(); }
        if (a === 'push-test') testNotification().catch(err => toast(err.message));
        if (a === 'code') { close(); openShareCode(); }
        if (a === 'widget') {
          if (!widgetJS) { toast('Chargement du script… réessaie dans une seconde'); return; }
          if (await copyText(widgetJS)) { haptic(); toast('Script copié ✓ Colle-le dans Scriptable'); }
          else toast('Copie impossible : ouvre ' + location.origin + location.pathname + 'widget-iphone.js');
        }
        if (a === 'connect' || a === 'token') { close(); showOnboarding('github', { flow: 'connect' }); }
        if (a === 'logout') {
          const msg = gh ? 'Déconnecter ce téléphone ? Les données restent dans votre dépôt GitHub ; il suffira de recoller le code pour revenir.'
            : 'Effacer toutes les données de ce téléphone ? (mode local : elles ne sont sauvegardées nulle part ailleurs)';
          if (!confirm(msg)) return;
          close();
          store.reset();
          location.reload();
        }
      });
    },
  });
}

function openShareCode() {
  const code = encodeCfg(store.cfg);
  const o = nameOf(other(me()));
  openSheet(`
    <div class="sheet-head"><h3>Inviter ${esc(o)}</h3><button class="icon-btn sm" data-close aria-label="Fermer">${ic('close')}</button></div>
    <p class="muted" style="margin:0 0 14px;line-height:1.5">Envoie ce code à ${esc(o)}. Sur son téléphone : installer Duo → <b>« J'ai un code »</b> → coller.</p>
    <div class="code-box">${esc(code)}</div>
    <p class="warn">🔒 Ce code donne accès à votre dépôt : ne l'envoie qu'à ${esc(o)}.</p>
    <div class="stack">
      <button class="btn primary block" data-copy>${ic('copy')} Copier le code</button>
      ${navigator.share ? `<button class="btn ghost block" data-share>${ic('share')} Envoyer…</button>` : ''}
    </div>`, {
    onMount(sheet) {
      $('[data-copy]', sheet).addEventListener('click', async () => { if (await copyText(code)) { haptic(); toast('Code copié'); } });
      $('[data-share]', sheet)?.addEventListener('click', () => navigator.share({ text: code }).catch(() => {}));
    },
  });
}

/* ================================================================ accueil / configuration */
const ob = { flow: null, names: { a: '', b: '' }, avatar: null };

function showOnboarding(step, opts = {}) {
  Object.assign(ob, opts);
  $('#app').hidden = true;
  const root = $('#onboarding');
  root.hidden = false;
  root.innerHTML = `<div class="ob-step">${OB[step]()}</div>`;
  root.scrollTop = 0;
  OB_BIND[step]?.(root.firstElementChild); // l'élément de l'étape est recréé à chaque fois : pas d'écouteurs qui s'accumulent
  renderInstall();
}

const backBtn = to => `<button class="back-btn" data-go="${to}">${ic('back')} Retour</button>`;

const OB = {
  welcome: () => `
    <div id="obInstall"></div>
    <div class="logo"></div>
    <h1 class="ob-title">Duo</h1>
    <p class="ob-sub">Vos courses et vos comptes, à deux.<br>Synchronisés, simples, jolis.</p>
    <div class="stack">
      <button class="btn primary block" data-go="profile" data-flow="create">Créer notre espace</button>
      <button class="btn ghost block" data-go="join">J'ai un code de ma moitié</button>
      <button class="link-btn" data-go="profile" data-flow="local">Essayer sans synchronisation</button>
    </div>`,

  profile: () => {
    const w = ob.flow === 'join' ? me() : 'a';
    ob.avatar ||= store.data.meta.avatars?.[w] || randomAvatar();
    const name = ob.flow === 'join' ? store.data.meta.names?.[w] || '' : ob.names.a;
    return `
    ${backBtn(ob.flow === 'join' ? 'who' : 'welcome')}
    <h2 class="ob-h">Ton profil</h2>
    <p class="ob-p">Ton prénom et ton icône. Elle apparaîtra à côté de ce que tu ajoutes.</p>
    <div class="profile-preview" id="pfPreview">${av(w, 'huge', ob.avatar)}<span id="pfLabel">${esc(avatarById(ob.avatar).l)}</span></div>
    <div class="stack">
      <input class="field" id="obA" placeholder="Ton prénom" maxlength="20" autocomplete="given-name" value="${esc(name)}">
    </div>
    <div class="field-label">Choisis ton icône</div>
    ${avatarGrid(w, ob.avatar)}
    <div class="sticky-cta">
      <p class="error-msg" id="obErr"></p>
      <button class="btn primary block" data-next>Continuer ${ic('arrow')}</button>
    </div>`;
  },

  partner: () => `
    ${backBtn('profile')}
    <h2 class="ob-h">Et ta moitié ?</h2>
    <p class="ob-p">Son prénom suffit : elle ou il choisira sa propre icône en rejoignant l'espace.</p>
    <div class="duo-preview">${av('a', 'huge', ob.avatar)}<span class="heart">💞</span><span class="avatar av-b huge mystery">?</span></div>
    <div class="stack">
      <input class="field" id="obB" placeholder="Prénom de ta moitié" maxlength="20" value="${esc(ob.names.b)}">
      <p class="error-msg" id="obErr"></p>
      <button class="btn primary block" data-next>Continuer ${ic('arrow')}</button>
    </div>`,

  github: () => {
    const prev = store.cfg?.mode === 'github' ? store.cfg.repo : '';
    return `
    ${ob.flow === 'connect' ? `<button class="back-btn" data-cancel>${ic('back')} Annuler</button>` : backBtn('partner')}
    <h2 class="ob-h">Votre dépôt GitHub</h2>
    <p class="ob-p">Vos données seront rangées dans un fichier <code>data.json</code> d'un dépôt <b>privé</b>.</p>
    <ol class="steps-list">
      <li><span>Crée un dépôt <b>privé</b> vide, par ex. <b>duo-data</b> : <a href="https://github.com/new" target="_blank" rel="noopener">github.com/new</a></span></li>
      <li><span>Crée un jeton « Fine-grained » : <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">nouveau jeton</a>. Accès : <b>Only select repositories</b> → ton dépôt. Permissions : <b>Contents → Read and write</b>.</span></li>
      <li><span>Colle les deux ici.</span></li>
    </ol>
    <div class="stack">
      <input class="field" id="obRepo" placeholder="pseudo/duo-data" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(prev)}">
      <input class="field" id="obToken" type="password" placeholder="Jeton (github_pat_…)" autocapitalize="off" autocorrect="off" spellcheck="false">
      <p class="error-msg" id="obErr"></p>
      <button class="btn primary block" data-next>${ic('github')} Connecter</button>
    </div>`;
  },

  share: () => {
    const code = encodeCfg(store.cfg);
    return `
    <div class="big-emoji">💌</div>
    <h2 class="ob-h center">C'est prêt !</h2>
    <p class="ob-p center">Envoie ce code à ${esc(nameOf(other(me())))} pour qu'elle/il rejoigne votre espace.</p>
    <div class="code-box">${esc(code)}</div>
    <p class="warn">🔒 Ce code donne accès à votre dépôt : ne l'envoie qu'à ta moitié. Tu le retrouveras dans Réglages.</p>
    <div class="stack">
      <button class="btn ghost block" data-copy>${ic('copy')} Copier le code</button>
      ${navigator.share ? `<button class="btn ghost block" data-share>${ic('share')} Envoyer…</button>` : ''}
      <button class="btn primary block" data-finish>C'est parti ${ic('arrow')}</button>
    </div>`;
  },

  join: () => `
    ${backBtn('welcome')}
    <h2 class="ob-h">Rejoindre</h2>
    <p class="ob-p">Colle le code que ta moitié t'a envoyé (il commence par <b>DUO-</b>).</p>
    <div class="stack">
      <textarea class="field code-input" id="obCode" rows="4" placeholder="DUO-…" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
      <p class="error-msg" id="obErr"></p>
      <button class="btn primary block" data-next>Rejoindre ${ic('arrow')}</button>
    </div>`,

  who: () => `
    <h2 class="ob-h center">Qui es-tu ?</h2>
    <p class="ob-p center">Sur ce téléphone, tu es…</p>
    <div class="who">
      ${['a', 'b'].map(w => `<button data-who="${w}">${av(w, 'big')}${esc(nameOf(w))}</button>`).join('')}
    </div>`,
};

function busy(btn, on) {
  btn.disabled = on;
  btn.classList.toggle('loading', on);
}

const OB_BIND = {
  welcome(root) {
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-go]');
      if (!b) return;
      if (b.dataset.flow) ob.flow = b.dataset.flow;
      showOnboarding(b.dataset.go);
    });
  },

  profile(root) {
    const w = ob.flow === 'join' ? me() : 'a';
    $('[data-go]', root).onclick = () => showOnboarding(ob.flow === 'join' ? 'who' : 'welcome');
    bindAvatarGrid(root, id => {
      ob.avatar = id;
      const p = $('#pfPreview', root);
      p.innerHTML = `${av(w, 'huge', id)}<span id="pfLabel">${esc(avatarById(id).l)}</span>`;
      p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump');
    });
    const next = () => {
      const name = cap($('#obA', root).value.trim());
      if (!name) { $('#obErr', root).textContent = 'Ton prénom ? 🙂'; shake($('#obA', root)); $('#obA', root).focus(); return; }
      if (ob.flow === 'join') {
        store.setMeta({
          names: { ...store.data.meta.names, [w]: name },
          avatars: { ...(store.data.meta.avatars || {}), [w]: ob.avatar },
        });
        finishOnboarding();
        setTimeout(confetti, 300);
      } else {
        ob.names.a = name;
        showOnboarding('partner');
      }
    };
    $('[data-next]', root).onclick = next;
    $('#obA', root).addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  },

  partner(root) {
    $('[data-go]', root).onclick = () => showOnboarding('profile');
    const next = () => {
      const b = cap($('#obB', root).value.trim());
      if (!b) { $('#obErr', root).textContent = 'Il faut son prénom 🙂'; shake($('#obB', root)); return; }
      ob.names.b = b;
      if (ob.flow === 'local') {
        store.saveCfg({ mode: 'local', me: 'a' });
        store.setMeta({ names: ob.names, avatars: { a: ob.avatar } });
        finishOnboarding();
        setTimeout(confetti, 300);
      } else showOnboarding('github');
    };
    $('[data-next]', root).onclick = next;
    $('#obB', root).addEventListener('keydown', e => { if (e.key === 'Enter') next(); });
    if (!ob.names.b) $('#obB', root).focus();
  },

  github(root) {
    $('[data-go]', root)?.addEventListener('click', () => showOnboarding('partner'));
    $('[data-cancel]', root)?.addEventListener('click', () => finishOnboarding());
    const btn = $('[data-next]', root);
    btn.onclick = async () => {
      const err = $('#obErr', root);
      err.textContent = '';
      const repo = normalizeRepo($('#obRepo', root).value);
      const token = $('#obToken', root).value.trim();
      if (!repo) { err.textContent = 'Indique le dépôt sous la forme pseudo/nom-du-depot.'; return; }
      if (!token) { err.textContent = 'Colle le jeton GitHub.'; return; }
      busy(btn, true);
      try {
        await testRepo(repo, token);
        const prevMe = store.cfg?.me || 'a';
        store.saveCfg({ mode: 'github', repo, token, path: 'data.json', me: prevMe });
        if (ob.flow === 'create') store.setMeta({ names: ob.names, avatars: { ...(store.data.meta.avatars || {}), a: ob.avatar } });
        await store.sync();
        if (store.status === 'error') throw new Error(store.error);
        haptic([8, 40, 8]);
        if (ob.flow === 'connect') { finishOnboarding(); toast('Dépôt connecté ✓'); }
        else showOnboarding('share');
      } catch (e) {
        if (ob.flow !== 'connect') store.saveCfg(null);
        err.textContent = e.message;
        busy(btn, false);
      }
    };
  },

  share(root) {
    const code = encodeCfg(store.cfg);
    $('[data-copy]', root).onclick = async () => { if (await copyText(code)) { haptic(); toast('Code copié'); } };
    $('[data-share]', root)?.addEventListener('click', () => navigator.share({ text: code }).catch(() => {}));
    $('[data-finish]', root).onclick = () => { finishOnboarding(); setTimeout(confetti, 300); };
  },

  join(root) {
    $('[data-go]', root).onclick = () => showOnboarding('welcome');
    const btn = $('[data-next]', root);
    btn.onclick = async () => {
      const err = $('#obErr', root);
      err.textContent = '';
      busy(btn, true);
      try {
        const cfg = decodeCfg($('#obCode', root).value);
        await testRepo(cfg.repo, cfg.token);
        store.saveCfg({ mode: 'github', ...cfg, me: null });
        const r = await store.pull(true);
        if (r === 'notfound') {
          store.dirty = false;
          store.saveCfg(null);
          throw new Error("Aucune donnée trouvée dans ce dépôt : ta moitié doit d'abord terminer la création de l'espace.");
        }
        store.lastSync = Date.now();
        store.setStatus('ok');
        haptic([8, 40, 8]);
        showOnboarding('who');
      } catch (e) {
        err.textContent = e.message;
        busy(btn, false);
      }
    };
  },

  who(root) {
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-who]');
      if (!b) return;
      store.saveCfg({ ...store.cfg, me: b.dataset.who });
      ob.flow = 'join';
      ob.avatar = null;
      showOnboarding('profile');
    });
  },
};

function finishOnboarding() {
  $('#onboarding').hidden = true;
  $('#onboarding').innerHTML = '';
  showApp();
}

/* ================================================================ changements venant de l'autre */
function announce(incoming) {
  if ($('#app').hidden) return;
  const who = nameOf(incoming[0].rec.eb);
  const live = x => !x.rec.deleted;
  const added = incoming.filter(x => x.col === 'items' && !x.prev && live(x)).map(x => x.rec.name);
  const checked = incoming.filter(x => x.col === 'items' && x.prev && !x.prev.done && x.rec.done && live(x)).length;
  const exps = incoming.filter(x => x.col === 'expenses' && !x.prev && live(x));
  const msgs = [];
  if (added.length) msgs.push(`${who} a ajouté : ${added.slice(0, 3).join(', ')}${added.length > 3 ? ` +${added.length - 3}` : ''}`);
  if (checked) msgs.push(`${who} a mis ${checked} article${checked > 1 ? 's' : ''} dans le panier`);
  for (const x of incoming.filter(x => x.col === 'expenses' && x.rec.split === 'settle' && !x.prev && live(x))) {
    msgs.push(`${who} a validé un paiement de ${money(x.rec.amount)}`);
  }
  for (const x of exps.filter(x => x.rec.split !== 'settle').slice(0, 2)) {
    const d = other(x.rec.payer);
    msgs.push(`${who} a noté : ${x.rec.title} · ${d === me() ? 'tu dois' : nameOf(d) + ' doit'} ${money(owedOf(x.rec))}`);
  }
  msgs.forEach((m, i) => setTimeout(() => toast(`🔔 ${m}`, { ms: 5000 }), i * 450));
  if (msgs.length) haptic([10, 60, 10]);
}

/* ================================================================ rendu global */
let raf = 0, pendingData = false;
function renderAll() { renderHeader(); renderCourses(); renderDepenses(); }
function scheduleRender(reason) {
  if (reason === 'data') pendingData = true;
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if ($('#app').hidden) { pendingData = false; return; }
    renderHeader();
    if (pendingData) { pendingData = false; renderCourses(); renderDepenses(); }
  });
}

let pollTimer = null, lastErr = null;
// Rythme des vérifications : rapide quand ça bouge, plus lent au repos, et prudent si la limite GitHub approche.
// (Une vérification sans nouveauté reçoit « 304 » de GitHub et ne compte pas dans les 5 000 requêtes/heure.)
function nextPollDelay() {
  const idle = Date.now() - store.lastActivity;
  let d = idle < 2 * 60_000 ? 5_000 : idle < 10 * 60_000 ? 15_000 : 30_000;
  const r = store.rate;
  if (r && r.remaining < 300) d = Math.max(d, 120_000);
  else if (r && r.remaining < 1000) d = Math.max(d, 30_000);
  return d;
}
function startAutoSync() {
  clearTimeout(pollTimer);
  if (!store.synced) return;
  const loop = async () => {
    if (document.visibilityState === 'visible') await store.sync();
    pollTimer = setTimeout(loop, nextPollDelay());
  };
  loop();
}

function showApp() {
  $('#app').hidden = false;
  setTab(tab, false);
  renderAll();
  renderInstall();
  startAutoSync();
  refreshPush();
}

/* ================================================================ démarrage */
function init() {
  // icônes statiques
  $$('[data-ic]').forEach(el => (el.outerHTML = ic(el.dataset.ic)));
  $('#syncBtn').insertAdjacentHTML('beforeend', ic('sync'));
  $('#settingsBtn').innerHTML = ic('sliders');
  $('.add-btn').innerHTML = ic('plus');

  // onglets
  $$('.tab').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab !== tab) { haptic(5); setTab(b.dataset.tab); } }));
  $('#settingsBtn').addEventListener('click', openSettings);
  $('#syncBtn').addEventListener('click', () => {
    if (!store.synced) { toast('Mode local : connecte un dépôt GitHub dans Réglages pour synchroniser.'); return; }
    if (store.status === 'error') toast(store.error || STATUS.error);
    store.sync();
  });

  // courses
  const input = $('#addInput');
  $('#addForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!input.value.trim()) { input.blur(); return; }
    addItem(input.value);
    input.value = '';
    renderSuggest();
    input.focus();
  });
  input.addEventListener('focus', renderSuggest);
  input.addEventListener('input', renderSuggest);
  input.addEventListener('blur', () => setTimeout(renderSuggest, 180));
  $('#suggest').addEventListener('click', e => {
    const x = e.target.closest('[data-hide]');
    if (x) {
      const n = x.dataset.hide.toLowerCase();
      const prev = store.data.meta.hiddenSugg || [];
      store.setMeta({ hiddenSugg: [...new Set([...prev, n])] });
      haptic(8);
      input.focus();
      renderSuggest();
      toast(`« ${x.dataset.hide} » ne sera plus proposé`, { action: 'Annuler', onAction: () => store.setMeta({ hiddenSugg: (store.data.meta.hiddenSugg || []).filter(h => h !== n) }) });
      return;
    }
    const c = e.target.closest('.chip-add');
    if (!c) return;
    addItem(c.dataset.name);
    input.focus();
    renderSuggest();
  });
  const list = $('#coursesList');
  attachSwipe(list, deleteItem);
  list.addEventListener('click', e => {
    if (suppressClick) return;
    if (e.target.closest('[data-act="clear-done"]')) {
      const done = store.list('items').filter(i => i.done);
      store.removeMany('items', done.map(i => i.id));
      haptic(12);
      toast(`Panier vidé (${done.length})`, { action: 'Annuler', onAction: () => store.restore('items', done) });
      return;
    }
    const li = e.target.closest('.item');
    if (li && !li.classList.contains('checking') && !li.classList.contains('unchecking')) toggleItem(li);
  });

  // dépenses
  bindSegs($('#debtSwitch'), (name, v) => {
    debtView = v; localStorage.setItem('duo:debtView', v); selected.clear();
    renderDepenses();
    const c = $('.debt-card'); c?.classList.add(v === me() ? 'slide-l' : 'slide-r');
  });
  $('#debtCards').addEventListener('click', e => {
    const chk = e.target.closest('[data-check]');
    if (chk) { const id = chk.dataset.check; selected.has(id) ? selected.delete(id) : selected.add(id); haptic(6); return renderDepenses(); }
    if (e.target.closest('[data-selall]')) {
      const mine = openDebts().filter(x => debtorOf(x) === debtView);
      if (selected.size === mine.length) selected.clear(); else mine.forEach(x => selected.add(x.id));
      haptic(6); return renderDepenses();
    }
    if (e.target.closest('[data-pay]')) return validatePayment();
    const add = e.target.closest('[data-add]');
    if (add) { haptic(6); return openDebtSheet(null, add.dataset.add); }
    const li = e.target.closest('.dc-item');
    if (li) openDebtSheet(store.get('expenses', li.dataset.id));
  });
  $('#historyList').addEventListener('click', e => {
    const li = e.target.closest('[data-settle]');
    if (li) openSettleDetail(li.dataset.settle);
  });

  // store
  store.on((reason, payload) => {
    if (reason === 'incoming') return announce(payload);
    scheduleRender(reason);
    if (store.status === 'error' && store.error !== lastErr && !$('#app').hidden) toast(store.error, { ms: 6000 });
    lastErr = store.status === 'error' ? store.error : null;
  });

  // synchro au retour dans l'app / au retour du réseau
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { store.lastActivity = Date.now(); store.sync(); renderHeader(); }
    // On quitte l'app : on envoie tout de suite ce qui attend, pour que l'autre reçoive sa notification
    else if (store.dirty && store.synced) { clearTimeout(store.pushTimer); store.sync(); }
  });
  window.addEventListener('online', () => store.sync());
  window.addEventListener('offline', () => store.synced && store.setStatus('offline'));

  // clavier iOS / Android : les feuilles restent au-dessus du clavier
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const upd = () => document.documentElement.style.setProperty('--kb', `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`);
    vv.addEventListener('resize', upd);
    vv.addEventListener('scroll', upd);
  }

  // ouverture depuis une notification (./#courses ou ./#depenses)
  // et depuis les raccourcis de l'icône (Android) : #ajouter ouvre la liste, prête à taper
  let wantAdd = false;
  const h = location.hash.slice(1);
  if (h === 'courses' || h === 'depenses' || h === 'ajouter') {
    tab = h === 'depenses' ? 'depenses' : 'courses'; wantAdd = h === 'ajouter';
    history.replaceState(null, '', location.pathname);
  }
  window.addEventListener('hashchange', () => {
    const t = location.hash.slice(1);
    if (!['courses', 'depenses', 'ajouter'].includes(t) || $('#app').hidden) return;
    history.replaceState(null, '', location.pathname);
    setTab(t === 'depenses' ? 'depenses' : 'courses');
    if (t === 'ajouter') setTimeout(() => $('#addInput')?.focus(), 350);
  });
  navigator.serviceWorker?.addEventListener('message', e => {
    if (e.data?.type === 'open' && !$('#app').hidden) { if (e.data.tab && e.data.tab !== tab) setTab(e.data.tab); store.sync(); }
  });

  if (!store.cfg) showOnboarding('welcome');
  else if (!store.cfg.me) showOnboarding('who');
  else { showApp(); if (wantAdd) setTimeout(() => $('#addInput')?.focus(), 400); }

  const dev = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (dev && 'serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !dev) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').then(reg => reg.update()).catch(err => console.warn('[duo] service worker :', err));
    // Nouvelle version publiée : proposer de recharger
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) toast('✨ Nouvelle version de Duo', { action: 'Mettre à jour', onAction: () => location.reload(), ms: 15000 });
    });
  }
}

init();
