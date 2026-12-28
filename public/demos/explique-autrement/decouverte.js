// Une carte de chaque concept à tour de rôle, dans un ordre stable pour reprendre après la connexion GitHub.
export function ordreDecouverte(concepts) {
  const tours = Math.max(0, ...concepts.map(c => c.cards.length));
  return Array.from({ length: tours }, (_, i) => concepts.filter(c => c.cards[i]).map(concept => ({ concept, card: concept.cards[i] }))).flat();
}
