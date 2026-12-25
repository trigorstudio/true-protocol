// Prefer people outside the last group. With six guardians, all three change.
export function drawEncounters(characters, previous = [], random = Math.random) {
  const seen = new Set();
  const unique = characters.filter(c => c?.id && !seen.has(c.id) && seen.add(c.id));
  const old = new Set(previous.map(c => c.id));
  const shuffle = items => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  return [...shuffle(unique.filter(c => !old.has(c.id))), ...shuffle(unique.filter(c => old.has(c.id)))].slice(0, 3);
}
