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

export const HOUR = 3600000;
const FIRST_HOUR = Date.UTC(2026, 11, 28) / HOUR;

function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Same three people for every visitor during one hour, replayed from the first hour to avoid repeats.
export function hourlyEncounters(characters, now = Date.now()) {
  const sorted = [...characters].sort((a, b) => a.id < b.id ? -1 : 1);
  let group = [];
  for (let hour = FIRST_HOUR; hour <= Math.max(FIRST_HOUR, Math.floor(now / HOUR)); hour++) {
    group = drawEncounters(sorted, group, seeded(hour));
  }
  return group;
}

export function countdown(now = Date.now()) {
  const seconds = Math.ceil((HOUR - now % HOUR) / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

// A contributed picture shows the character twice: everyday clothes on the left, bath clothes on the right.
export function contributedCharacters(contributions = []) {
  return contributions.filter(c => c.image && c.personnage).map(c => {
    const p = c.personnage;
    // A character drawn from a photo keeps to light romance: see systemPrompt().
    const photo = c.slug.startsWith('photo-');
    // A parody of a character who is a child in the original story can never be romanced.
    const friend = c.slug.startsWith('ami-');
    return {
      id: c.slug, vote: `ajout/${c.slug}`, name: c.name, role: p.role, location: 'La taverne', image: c.image,
      greeting: p.greeting || '…', personality: p.personality || c.caption || c.name, photo, friend,
      story: p.story, strangers: p.strangers, power: p.power, curse: p.curse,
      resistance: { easy: 48, hard: 80 }[p.difficulty] ?? 60, seduction: p.seduction,
      treasure: { id: `relique-${c.slug}`, name: p.treasure || 'Relique mystérieuse', sprite: 'assets/relique.svg', image: c.relique, description: p.treasureDescription },
    };
  });
}
