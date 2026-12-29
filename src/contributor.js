import { createHash } from 'node:crypto';
import { IMAGE_LOCALE } from './frame.js';

export function contributorNickname(value) {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string' || value.length > 64) return null;
  const name = value.normalize('NFC').trim();
  if (!name) return '';
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.\-]{0,31}$/u.test(name) ? name : null;
}

// Identifiant OpenRouter de la personne, le même pour toutes ses clés. Il ne sort jamais du serveur en clair.
export async function contributorId(key, fetchImpl = fetch) {
  const response = await fetchImpl('https://openrouter.ai/api/v1/key', {
    headers: { authorization: `Bearer ${key}` },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) return '';
  const id = (await response.json())?.data?.creator_user_id;
  return typeof id === 'string' && id.length <= 200 ? id : '';
}

export const publicNumber = id => {
  const digest = createHash('sha256').update(`true-protocol:openrouter-user:v1:${id}`).digest();
  return (digest.readBigUInt64BE() % 1000000000000n).toString().padStart(12, '0');
};

export async function contributorLabel(nickname, key, fetchImpl = fetch) {
  if (!nickname) return 'contributeur-web';
  try {
    const id = await contributorId(key, fetchImpl);
    return id ? `${nickname}#${publicNumber(id)}` : nickname;
  } catch {
    return nickname;
  }
}

// Empreinte valable pour un seul étage : elle ne relie pas entre eux les appartements d'une personne anonyme.
export const floorToken = (repo, floor, id) => createHash('sha256').update(`true-protocol:floor:v1:${repo}:${floor}:${id}`).digest('hex').slice(0, 24);
export const estDe = (contribution, id) => Boolean(id) && String(contribution.author ?? '').endsWith(`#${publicNumber(id)}`);
export const livesHere = (rooms, { token, id }) => rooms.some(room => room.resident === token || estDe(room, id));

export const ANONYME = 'Anonyme';

const echappe = texte => texte.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export const cadreImage = (nom, legende = '') => ({
  html: `<figure><img src="${IMAGE_LOCALE}" alt="${echappe(nom)}">${legende ? `<figcaption>${echappe(legende)}</figcaption>` : ''}</figure>`,
  css: `figure{margin:0;height:100%;position:relative}img{width:100%;height:100%;object-fit:cover}${legende ? 'figcaption{position:absolute;inset:auto 0 0;padding:.5em;background:#000a;color:#fff;font:14px system-ui}' : ''}`,
});

// Rejoué à la confirmation : le pseudo peut changer après l'aperçu, et l'aperçu reçu du navigateur n'est pas fiable.
export function nommeParPseudo(contribution, nickname) {
  const nom = nickname || ANONYME;
  const image = contribution.files.some(file => file.path.endsWith('.webp'));
  const cadre = image && cadreImage(nom);
  let note = '';
  const files = contribution.files.map(file => {
    if (cadre && file.path.endsWith('.html')) return { ...file, content: `${cadre.html}\n` };
    if (cadre && file.path.endsWith('.css')) return { ...file, content: `${cadre.css}\n` };
    if (!file.path.endsWith('.json')) return file;
    const { caption, ...meta } = JSON.parse(file.content);
    note = typeof meta.note === 'string' ? meta.note : '';
    return { ...file, content: `${JSON.stringify({ ...meta, name: nom }, null, 2)}\n` };
  });
  return { ...contribution, files, manifest: { ...contribution.manifest, adds: nom, texts: [nom, note] } };
}

export function stampFragmentAuthor(contribution, author, resident = '') {
  const visuals = new Set(contribution.files
    .filter(file => /\.(?:html|css)$/.test(file.path))
    .map(file => file.path.replace(/\.(?:html|css)$/, '')));
  if (!visuals.size) return contribution;
  return {
    ...contribution,
    author,
    files: contribution.files.map(file => {
      if (!file.path.endsWith('.json') || !visuals.has(file.path.slice(0, -5))) return file;
      try {
        const meta = JSON.parse(file.content);
        if (!meta || typeof meta !== 'object' || Array.isArray(meta) || (meta.author === author && !resident)) return file;
        return { ...file, content: `${JSON.stringify({ ...meta, author, ...(resident && { resident }) }, null, 2)}\n` };
      } catch {
        return file;
      }
    }),
  };
}
