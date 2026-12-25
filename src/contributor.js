import { createHash } from 'node:crypto';

export function contributorNickname(value) {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string' || value.length > 64) return null;
  const name = value.normalize('NFC').trim();
  if (!name) return '';
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.\-]{0,31}$/u.test(name) ? name : null;
}

export async function contributorLabel(nickname, key, fetchImpl = fetch) {
  if (!nickname) return 'contributeur-web';
  try {
    const response = await fetchImpl('https://openrouter.ai/api/v1/key', {
      headers: { authorization: `Bearer ${key}` },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return nickname;
    const id = (await response.json())?.data?.creator_user_id;
    if (typeof id !== 'string' || !id || id.length > 200) return nickname;
    const digest = createHash('sha256').update(`true-protocol:openrouter-user:v1:${id}`).digest();
    const number = (digest.readBigUInt64BE() % 1000000000000n).toString().padStart(12, '0');
    return `${nickname}#${number}`;
  } catch {
    return nickname;
  }
}

export function stampFragmentAuthor(contribution, author) {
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
        if (!meta || typeof meta !== 'object' || Array.isArray(meta) || meta.author === author) return file;
        return { ...file, content: `${JSON.stringify({ ...meta, author }, null, 2)}\n` };
      } catch {
        return file;
      }
    }),
  };
}
