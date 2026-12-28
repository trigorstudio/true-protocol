import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/transcribe.js';

const appelle = async (body, { key = 'k', reponse } = {}) => {
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(v) { this.value = v; return this; } };
  let envoye;
  await handler({ method: 'POST', headers: key ? { 'x-openrouter-key': key } : {}, body }, res, async (url, options) => { envoye = JSON.parse(options.body); return reponse(); });
  return { ...res, envoye };
};
const contenu = texte => () => Response.json({ choices: [{ message: { content: texte } }] });

test('dictée : l’audio part au modèle avec la clé du contributeur et revient en texte', async () => {
  const { code, value, envoye } = await appelle({ audio: 'UklGRAAA', projet: 'Le donjon' }, { reponse: contenu('{"texte":" Une salle avec un dragon. "}') });
  assert.deepEqual([code, value.texte], [200, 'Une salle avec un dragon.']);
  assert.deepEqual(envoye.messages[1].content[1], { type: 'input_audio', input_audio: { data: 'UklGRAAA', format: 'wav' } });
});

test('dictée : refuse sans clé, sans WAV, et échoue proprement', async () => {
  assert.equal((await appelle({ audio: 'UklGRAAA' }, { key: '' })).code, 401);
  for (const audio of [undefined, 'AAAA', `UklGR${'A'.repeat(4_000_000)}`]) assert.equal((await appelle({ audio })).code, 400);
  assert.equal((await appelle({ audio: 'UklGRAAA' }, { reponse: contenu('pas du JSON') })).code, 502);
  assert.equal((await appelle({ audio: 'UklGRAAA' }, { reponse: () => new Response('', { status: 401 }) })).code, 401);
});
