// Liste commune au navigateur et à /api/votes : le serveur refuse tout identifiant absent d'ici.
function empreinte(texte) {
  let h = 2166136261;
  for (const c of texte) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return (h >>> 0).toString(36);
}

export const idCarte = (concept, carte) => `depart/${concept.id}-${empreinte(carte.text ?? carte.image)}`;

const depart = {
  'sandbox-2d': data => data.cells?.map(c => ({ id: `case-${c.x}-${c.y}`, name: c.name, source: c })),
  'dark-fantasy-rpg': data => data.characters?.map(c => ({ id: c.id, name: c.name, source: c })),
  'synth-lab': data => data.instruments?.map(i => ({ id: i.id, name: i.name, source: i })),
  creature: data => data.pieces?.map(p => ({ id: p.id, name: p.name, source: p })),
  immeuble: data => data.rooms?.map(r => ({ id: `appart-${r.cell.x}-${r.cell.y}`, name: r.name, source: r })),
  donjon: data => data.salles?.map(s => ({ id: s.id, name: s.nom, source: s })),
  '5-secondes': data => data.jeux?.map(j => ({ id: j.id, name: j.nom, source: j })),
  'explique-autrement': data => data.concepts?.flatMap(c => c.cards.map(carte => ({
    id: idCarte(c, carte).slice('depart/'.length), name: carte.caption ?? carte.text, source: carte,
  }))),
};

export function voteItems(demo, { data, contributions }) {
  return [
    ...(depart[demo]?.(data) ?? []).filter(item => item.name).map(item => ({ ...item, id: `depart/${item.id}` })),
    ...contributions.map(c => ({ id: `ajout/${c.slug}`, name: c.name, author: c.author, createdAt: c.createdAt, source: c })),
  ];
}

export function sortItems(items, mode, count, random = Math.random) {
  const rang = new Map(items.map((item, i) => [item, i]));
  const recent = (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) || rang.get(b) - rang.get(a);
  if (mode === 'random') {
    const tirage = new Map(items.map(item => [item, random()]));
    return [...items].sort((a, b) => tirage.get(a) - tirage.get(b));
  }
  if (mode === 'new') return [...items].sort(recent);
  return [...items].sort((a, b) => count(b.id) - count(a.id) || rang.get(a) - rang.get(b));
}
