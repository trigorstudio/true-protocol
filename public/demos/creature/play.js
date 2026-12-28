// Jeu avec la Créature : vol, rebonds contre les bords, et réactions des pièces à la souris.
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

// corps : { x, y, vx, vy, a, va } ; marges : déplacement permis { x0, y0, x1, y1 }. Renvoie le choc subi.
export function vole(corps, marges, dt) {
  const frein = Math.exp(-dt * .55);
  corps.vx *= frein; corps.vy *= frein;
  corps.x += corps.vx * dt; corps.y += corps.vy * dt;
  corps.va += (-corps.a * 60 - corps.va * 5) * dt;
  corps.a = borne(corps.a + corps.va * dt, -70, 70);
  let choc = null;
  for (const [axe, v, min, max] of [['x', 'vx', marges.x0, marges.x1], ['y', 'vy', marges.y0, marges.y1]]) {
    const libre = borne(corps[axe], Math.min(min, max), Math.max(min, max));
    if (libre === corps[axe]) continue;
    const contre = Math.sign(corps[axe] - libre) === Math.sign(corps[v]);
    corps[axe] = libre;
    if (!contre) continue;
    const force = Math.abs(corps[v]);
    corps[v] *= -.72;
    if (!choc || force > choc.force) choc = { axe, force };
  }
  if (choc) corps.va += (choc.axe === 'x' ? corps.vy : corps.vx) * .25;
  return choc;
}
export const immobile = c => Math.hypot(c.vx, c.vy) < 12 && Math.abs(c.a) < .4 && Math.abs(c.va) < 4;

const FAMILLES = [
  ['croque', /bouche|dent|gueule|machoire|bec|mouth|teeth/],
  ['cligne', /oeil|yeux|paupiere|eye/],
  ['vibre', /tentacule|ventouse|moustache|poil|tentacle/],
  ['salue', /main|bras|doigt|griffe|pince|hand|arm/],
  ['frappe', /jambe|pied|patte|chaussure|leg|foot/],
  ['bat', /aile|plume|nageoire|wing|fin/],
  ['palpite', /coeur|heart/],
  ['renifle', /nez|narine|museau|trompe|nose/],
  ['ecrase', /champignon|chapeau|ventre|mushroom|hat/],
  ['balance', /antenne|oreille|queue|cheveu|corne|fleur|antenna|ear|tail|hair/],
  ['saute', /graine|oeuf|bouton|seed|egg/],
];
export const simplifie = texte => String(texte ?? '').toLowerCase().replaceAll('œ', 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Une pièce au nom inconnu garde toujours la même réaction, tirée de son identifiant.
export function reaction({ id, name }) {
  const mots = simplifie(`${id} ${name}`).split(/[^a-z]+/);
  const famille = FAMILLES.find(([, noms]) => mots.some(mot => new RegExp(`^(?:${noms.source})[sx]?$`).test(mot)));
  if (famille) return famille[0];
  return ['balance', 'saute', 'vibre', 'ecrase'][[...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) % 4];
}
export const estTrou = ({ id, name, html = '' }) => /(?:^|[^a-z])(?:trous?|holes?|agujeros?|loch|locher|buracos?|furos?)(?:$|[^a-z])|穴/.test(simplifie(`${id} ${name}`)) || /class="[^"]*\bvrai-trou\b/.test(html);

export function joue(stage, { calme = false } = {}) {
  const corps = { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0 };
  let marges = { x0: 0, y0: 0, x1: 0, y1: 0 }, prise = null, image = 0, avant = 0, ecrase = null, glisse = false, souris = null, attente = 0;

  function mesure() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const e of stage.querySelectorAll('.maillon,.organ')) {
      const r = e.getBoundingClientRect();
      x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
    }
    marges = { x0: corps.x - x0, y0: corps.y - y0, x1: corps.x + innerWidth - x1, y1: corps.y + innerHeight - y1 };
  }
  function place() {
    const force = ecrase ? ecrase.force * Math.max(0, 1 - (performance.now() - ecrase.debut) / 260) : 0;
    if (!force) ecrase = null;
    const sx = ecrase ? (ecrase.axe === 'x' ? 1 - force : 1 + force * .6) : 1, sy = ecrase ? (ecrase.axe === 'y' ? 1 - force : 1 + force * .6) : 1;
    stage.style.transform = `translate(${corps.x.toFixed(1)}px,${corps.y.toFixed(1)}px) scale(${sx.toFixed(3)},${sy.toFixed(3)}) rotate(${corps.a.toFixed(2)}deg)`;
  }
  function cogne({ axe, force }) {
    if (calme || force < 90) return;
    ecrase = { axe, force: Math.min(.32, force / 4200), debut: performance.now() };
    if (force > 350) for (const e of stage.querySelectorAll('.reaction')) reagit(e, 'secoue');
  }
  function anime(t) {
    const dt = Math.min(.033, (t - avant) / 1000 || .016);
    avant = t;
    if (prise) {
      corps.va += ((borne(prise.vx * .03, -28, 28) - corps.a) * 90 - corps.va * 12) * dt;
      corps.a += corps.va * dt;
      prise.vx *= .9; prise.vy *= .9;
    } else {
      const choc = vole(corps, marges, dt);
      if (choc) cogne(choc);
    }
    place(); suit();
    if (prise || ecrase || !immobile(corps)) image = requestAnimationFrame(anime);
    else { corps.vx = corps.vy = corps.va = corps.a = 0; image = 0; place(); }
  }
  const reveille = () => { if (!image) { avant = performance.now(); image = requestAnimationFrame(anime); } };

  function reagit(e, sorte = e.dataset.react) {
    if (calme || e.classList.contains('active')) return;
    e.style.animationName = sorte;
    e.classList.add('active');
  }
  stage.addEventListener('animationend', event => {
    const e = event.target.closest?.('.reaction');
    if (event.target !== e) return;
    e.classList.remove('active'); e.style.animationName = '';
    if (souris?.sur === e && !prise) requestAnimationFrame(() => { if (souris?.sur === e) reagit(e); });
  });

  // Chaque pièce se penche vers la souris quand elle approche ; les yeux la suivent de partout.
  function suit() {
    if (!souris) return;
    for (const e of stage.querySelectorAll('.penche,.pupil')) {
      const repere = e.parentNode.getScreenCTM();
      if (!repere) continue;
      const p = new DOMPoint(souris.x, souris.y).matrixTransform(repere.inverse()), loin = Math.hypot(p.x, p.y) || 1;
      if (e.matches('.pupil')) { const k = Math.min(11, loin / 4) / loin; e.style.transform = `translate(${(p.x * k).toFixed(1)}px,${(p.y * k).toFixed(1)}px)`; continue; }
      if (calme) continue;
      const pres = borne((230 - loin) / 150, 0, 1);
      e.style.transform = e.dataset.penche === 'maillon'
        ? `rotate(${(borne(Math.atan2(p.x, Math.max(20, -p.y)) * 180 / Math.PI, -40, 40) * .45 * pres).toFixed(1)}deg)`
        : `translate(${(p.x / loin * 5 * pres).toFixed(1)}px,${(p.y / loin * 5 * pres).toFixed(1)}px)`;
    }
  }
  function demandeSuivi() { if (!attente) attente = requestAnimationFrame(() => { attente = 0; suit(); }); }

  stage.addEventListener('pointerdown', event => {
    glisse = false;
    if (event.button || prise) return;
    if (!image) mesure();
    prise = { id: event.pointerId, dx: event.clientX - corps.x, dy: event.clientY - corps.y, x: event.clientX, y: event.clientY, t: event.timeStamp, vx: 0, vy: 0, x0: event.clientX, y0: event.clientY };
    corps.vx = corps.vy = 0;
  });
  addEventListener('pointermove', event => {
    const survol = event.target.closest?.('.reaction') ?? null;
    souris = { x: event.clientX, y: event.clientY, sur: survol };
    if (survol && !glisse) reagit(survol);
    demandeSuivi();
    if (!prise || event.pointerId !== prise.id) return;
    if (!glisse) {
      if (Math.hypot(event.clientX - prise.x0, event.clientY - prise.y0) < 7) return;
      glisse = true; stage.classList.add('prise'); stage.setPointerCapture(prise.id);
    }
    const dt = Math.max(1, event.timeStamp - prise.t) / 1000;
    prise.vx = prise.vx * .55 + (event.clientX - prise.x) / dt * .45; prise.vy = prise.vy * .55 + (event.clientY - prise.y) / dt * .45;
    prise.x = event.clientX; prise.y = event.clientY; prise.t = event.timeStamp;
    const x = event.clientX - prise.dx, y = event.clientY - prise.dy, avantX = corps.x, avantY = corps.y;
    corps.x = borne(x, Math.min(marges.x0, marges.x1), Math.max(marges.x0, marges.x1));
    corps.y = borne(y, Math.min(marges.y0, marges.y1), Math.max(marges.y0, marges.y1));
    if (x !== corps.x && avantX !== corps.x) cogne({ axe: 'x', force: Math.abs(prise.vx) });
    if (y !== corps.y && avantY !== corps.y) cogne({ axe: 'y', force: Math.abs(prise.vy) });
    reveille();
  });
  function lache(event) {
    if (!prise || event.pointerId !== prise.id) return;
    const arret = event.timeStamp - prise.t > 140 || calme || event.type === 'pointercancel';
    if (glisse && !arret) { corps.vx = borne(prise.vx, -3200, 3200); corps.vy = borne(prise.vy, -3200, 3200); }
    prise = null; stage.classList.remove('prise');
    if (glisse) reveille();
  }
  addEventListener('pointerup', lache);
  addEventListener('pointercancel', lache);
  // Le clic qui suit un lancer ne doit pas ouvrir la fenêtre de contribution.
  stage.addEventListener('click', event => { if (glisse) { event.stopImmediatePropagation(); glisse = false; } }, true);
  stage.addEventListener('dragstart', event => event.preventDefault());
  addEventListener('resize', () => { mesure(); reveille(); });
  return { suit };
}
