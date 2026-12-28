// Taille de l'image derrière la vitre, en % de la fenêtre : elle la dépasse de chaque côté sans que la photo soit rognée.
export function plan(ratioImage, ratioFenetre, zoom = 130) {
  const r = ratioImage / ratioFenetre;
  return r > 1 ? { iw: zoom * r, ih: zoom } : { iw: zoom, ih: zoom / r };
}

// Répartition des habitants, partagée par la page et par le contrôle « une photo par étage » de TRUE.
export const PORTES = 3;

export function installe(chambres) {
  const appartements = new Map();
  for (const chambre of chambres) {
    // Deux personnes peuvent viser la même porte : la seconde prend la suivante.
    const { x, y } = porteLibre(appartements, chambre.cell);
    appartements.set(`${x},${y}`, chambre);
  }
  return appartements;
}
export function porteLibre(appartements, cell) {
  let { x, y } = cell ?? {};
  if (!(x < PORTES) || !(y < 400)) x = y = 0;
  while (appartements.has(`${x},${y}`)) if (++x === PORTES) { x = 0; y++; }
  return { x, y };
}
export const voisinsDeLEtage = (appartements, y) =>
  Array.from({ length: PORTES }, (_, x) => appartements.get(`${x},${y}`)).filter(Boolean);

// Une fenêtre décentrée, sur un morceau de la pièce : tirée une fois de l'identifiant, donc la même pour tous.
export function fenetre(id) {
  let graine = [...String(id)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
  const tire = (min, max) => {
    graine = (Math.imul(graine ^ (graine >>> 15), 2246822519) + 374761393) >>> 0;
    return Math.round(min + (graine >>> 8) % 1000 / 999 * (max - min));
  };
  const w = tire(60, 76), h = tire(66, 80);
  return { x: tire(8, 92 - w), y: tire(8, 90 - h), w, h, px: tire(0, 100), py: tire(0, 100), volets: tire(1, 3) };
}
