// Forme de la Créature : une chaîne fermée de maillons, et des cases Voronoï à l'intérieur.
// Déterministe : la même suite d'ajouts redonne toujours la même forme.
const L = 64, CASE = 5600;
export const PAS = 70;
export const lerp = (a, b, t) => a + (b - a) * t;
export const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const doux = t => t * t * (3 - 2 * t);

export function naissance() {
  const n = 8, r = L * n / (2 * Math.PI) * 1.02;
  return {
    age: PAS,
    links: Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i - .5) / n * 2 * Math.PI;
      return { id: `m${i + 1}`, x: r * Math.cos(a), y: r * Math.sin(a), len: 1 };
    }),
    cells: [
      { id: 'c1', x: -28, y: -20, w: 0 },
      { id: 'c2', x: 28, y: -20, w: 0 },
      { id: 'c3', x: 0, y: 34, w: 0 },
    ],
  };
}
export const copie = s => ({ age: s.age, links: s.links.map(l => ({ ...l })), cells: s.cells.map(c => ({ ...c })) });

const empreinte = texte => [...texte].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

// ajout : { id, entre: [identifiants voisins], type: 'maillon' | 'case' }.
// Un voisin disparu est ignoré ; sans aucun voisin connu, l'identifiant de l'ajout choisit la place.
export function ajoute(s, { id, entre, type }) {
  s.age = 0;
  if (type === 'maillon') {
    const n = s.links.length;
    let i = s.links.findIndex(l => l.id === entre[0]);
    if (i < 0) i = s.links.findIndex(l => l.id === entre[1]) - 1;
    if (i === -1 && s.links[0].id === entre[1]) i = n - 1;
    if (i < 0) i = empreinte(id) % n;
    const b = s.links[(i + 1) % n], c = s.links[(i + 2) % n];
    s.links.splice(i + 1, 0, { id, neuf: true, len: .02, x: b.x, y: b.y });
    b.x = lerp(b.x, c.x, .03); b.y = lerp(b.y, c.y, .03);
    return;
  }
  let voisins = s.cells.filter(c => entre.includes(c.id));
  const m = s.links.findIndex(l => entre.includes(l.id));
  if (!voisins.length && m >= 0) {
    const p = s.links[m], loin = c => (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
    voisins = [s.cells.reduce((a, c) => (loin(c) < loin(a) ? c : a))];
  }
  if (!voisins.length) voisins = [s.cells[empreinte(id) % s.cells.length]];
  let x = voisins.reduce((t, c) => t + c.x, 0) / voisins.length + (voisins.length === 1 ? 20 : 0), y = voisins.reduce((t, c) => t + c.y, 0) / voisins.length;
  if (m >= 0) {
    const p = s.links[m], q = s.links[(m + 1) % s.links.length];
    x = lerp(x, (p.x + q.x) / 2, .6); y = lerp(y, (p.y + q.y) / 2, .6);
  }
  const w = -Math.min(...voisins.map(c => (c.x - x) ** 2 + (c.y - y) ** 2)) * .95;
  s.cells.push({ id, neuf: true, x, y, w, w0: w });
}
export function stable(s, vite = 1) { while (s.age < PAS) pas(s, vite); return s; }

const aire = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p.x * q.y - q.x * p.y; } return a / 2; };
export function dedans(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
export function cadre(P) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of P) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0, y0, x1, y1 };
}

export function pas(s, vite = 1) {
  const P = s.links, n = P.length, t = doux(borne((s.age += vite) / 45, 0, 1));
  for (const l of P) if (l.neuf && l.len < 1) l.len = Math.max(l.len, t);
  for (const c of s.cells) if (c.w0) c.w = c.w0 * (1 - t);
  let tour = 0; for (const l of P) tour += l.len * L;
  const cercle = tour * tour / (4 * Math.PI), voulu = s.cells.length * CASE;
  // Beaucoup de cases : les maillons s'étirent. Beaucoup de maillons : la chaîne ondule.
  const etire = borne(Math.sqrt(voulu / (cercle * .94)), 1, 1.7);
  const cible = borne(voulu, cercle * borne(1 - n * .0125, .5, .9), cercle * etire * etire * .95);

  const pression = borne((cible - aire(P)) / (tour * etire) * .22, -5, 5);
  const D = P.map((p, i) => {
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n];
    return { x: (a.x + b.x) / 2 - p.x, y: (a.y + b.y) / 2 - p.y };
  });
  const F = P.map((p, i) => {
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n], da = D[(i + n - 1) % n], db = D[(i + 1) % n];
    const tx = b.x - a.x, ty = b.y - a.y, d = Math.hypot(tx, ty) || 1;
    let x = ty / d * pression + (D[i].x - (da.x + db.x) / 2) * .28, y = -tx / d * pression + (D[i].y - (da.y + db.y) / 2) * .28;
    for (let j = 0; j < n; j++) {
      const e = Math.min(Math.abs(i - j), n - Math.abs(i - j));
      if (e < 3) continue;
      const vx = p.x - P[j].x, vy = p.y - P[j].y, r = Math.hypot(vx, vy) || 1, portee = L * 1.9;
      if (r < portee) { const f = (portee - r) / r * .12; x += vx * f; y += vy * f; }
    }
    return { x, y };
  });
  P.forEach((p, i) => { p.x += F[i].x; p.y += F[i].y; });
  for (let k = 0; k < 14; k++) for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1e-3;
    const f = (d - p.len * L * etire) / d / 2;
    p.x += dx * f; p.y += dy * f; q.x -= dx * f; q.y -= dy * f;
  }
  // Chaque case glisse vers le centre de son territoire, donc une nouvelle venue écarte ses voisines.
  const { x0, y0, x1, y1 } = cadre(P), g = Math.sqrt((x1 - x0) * (y1 - y0) / Math.max(900, s.cells.length * 28));
  const S = s.cells.map(() => [0, 0, 0]);
  for (let y = y0 + g / 2; y < y1; y += g) for (let x = x0 + g / 2; x < x1; x += g) {
    if (!dedans(P, x, y)) continue;
    let m = 0, best = Infinity;
    for (let i = 0; i < s.cells.length; i++) { const c = s.cells[i], d = (c.x - x) ** 2 + (c.y - y) ** 2 - c.w; if (d < best) { best = d; m = i; } }
    S[m][0] += x; S[m][1] += y; S[m][2]++;
  }
  s.cells.forEach((c, i) => {
    if (S[i][2]) { c.x = lerp(c.x, S[i][0] / S[i][2], .3); c.y = lerp(c.y, S[i][1] / S[i][2], .3); }
  });
  let mx = 0, my = 0; for (const p of P) { mx += p.x / n; my += p.y / n; }
  for (const o of [...P, ...s.cells]) { o.x -= mx; o.y -= my; }
}


// Polygones des cases et points où l'on peut en ajouter une.
export function pavage(s) {
  const P = s.links, b = cadre(P), m = 40, points = new Map();
  const polys = s.cells.map((c, i) => {
    let Q = [[b.x0 - m, b.y0 - m], [b.x1 + m, b.y0 - m], [b.x1 + m, b.y1 + m], [b.x0 - m, b.y1 + m]].map(([x, y]) => ({ x, y, k: -1 }));
    s.cells.forEach((o, j) => {
      if (j === i || !Q.length) return;
      const nx = o.x - c.x, ny = o.y - c.y, h = (o.x ** 2 + o.y ** 2 - o.w - c.x ** 2 - c.y ** 2 + c.w) / 2;
      const R = [];
      Q.forEach((p, k) => {
        const q = Q[(k + 1) % Q.length], dp = p.x * nx + p.y * ny - h, dq = q.x * nx + q.y * ny - h;
        if (dp <= 0) R.push(p);
        if ((dp <= 0) !== (dq <= 0)) { const u = dp / (dp - dq); R.push({ x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u), k: dp <= 0 ? j : p.k }); }
      });
      Q = R;
    });
    Q.forEach((p, k) => {
      const q = Q[(k + 1) % Q.length], avant = Q[(k + Q.length - 1) % Q.length].k;
      if (p.k >= 0 && avant >= 0 && dedans(P, p.x, p.y)) {
        const ids = [i, p.k, avant].sort((x, y) => x - y).map(z => s.cells[z].id);
        points.set(ids.join(), { x: p.x, y: p.y, entre: ids });
      }
      if (p.k > i) P.forEach((u, l) => {
        const v = P[(l + 1) % P.length], ex = q.x - p.x, ey = q.y - p.y, fx = v.x - u.x, fy = v.y - u.y, z = ex * fy - ey * fx;
        if (!z) return;
        const a = ((u.x - p.x) * fy - (u.y - p.y) * fx) / z, e = ((u.x - p.x) * ey - (u.y - p.y) * ex) / z;
        if (a < 0 || a > 1 || e < 0 || e > 1) return;
        const ids = [c.id, s.cells[p.k].id, u.id], d = Math.hypot(ex, ey), sens = (dedans(P, p.x + ex * (a + .01), p.y + ey * (a + .01)) ? 1 : -1) * 21 / d;
        points.set(ids.join(), { x: p.x + ex * (a + sens), y: p.y + ey * (a + sens), entre: ids });
      });
    });
    return Q;
  });
  return { polys, points: [...points.values()] };
}

// Garde les points dans l'ordre donné, sauf ceux trop proches d'un point déjà gardé.
export const ECART = 24;
export function espace(points, ecart = ECART) {
  const gardes = [];
  for (const p of points) if (gardes.every(g => Math.hypot(g.x - p.x, g.y - p.y) >= ecart)) gardes.push(p);
  return gardes;
}
