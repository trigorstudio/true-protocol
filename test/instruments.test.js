import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import workHandler from '../api/work.js';
import { decrisInstrument, litInstrument, valideInstrument } from '../src/instruments.js';
import { parseDirectives } from '../src/directives.js';

const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8').replace('- **Votes** : oui', '- **Votes** : oui\n- **Contributions** : instruments');
const violon = { name: 'Violon', kind: 'tone', wave: 'sawtooth', color: '#b5651d', frequency: 392, decay: 0.9, attack: 0.12, vibrato: 18 };

test('un instrument est borné et ne garde que ses réglages connus', () => {
  assert.deepEqual(valideInstrument(violon), violon);
  const extreme = valideInstrument({ ...violon, name: ' <b>Violon\u200b ', decay: 900, frequency: -1, wave: 'evil', color: 'url(x)', code: 'alert(1)' });
  assert.deepEqual([extreme.decay, extreme.frequency, extreme.wave, extreme.color, extreme.code], [1.5, 40, 'triangle', '#ae9acb', undefined]);
  assert.doesNotMatch(extreme.name, /[<>]/);
  assert.equal(litInstrument({ name: 'Violon', kind: 'laser' }), null);
  assert.equal(litInstrument(undefined), null);
});

test('« un violon » donne un instrument jouable, et l’audit relit sa description', async (t) => {
  assert.equal(parseDirectives(regles).instruments, true);
  const audits = [];
  t.mock.method(globalThis, 'fetch', async (url, { body } = {}) => {
    if (String(url).includes('api.github.com')) return Response.json({ type: 'file', sha: 'a'.repeat(40), content: Buffer.from(regles).toString('base64') }, { status: String(url).includes('true.md') ? 200 : 404 });
    const { state, messages } = JSON.parse(body);
    if (String(url).endsWith('/decisions')) { audits.push(state); return Response.json({ answers: { approve: { type: 'noul', noul: 0.93 } } }); }
    const contenu = messages[0].content.startsWith('Tu crées un instrument') ? violon : { decision: 'approve', risks: [], remarks: [], reason: 'TRUE-WITNESS-OK' };
    return Response.json({ choices: [{ message: { content: JSON.stringify(contenu) } }] });
  });
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(v) { this.body = v; return this; }, end() {} };
  await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'sk-or-test' }, body: { projectId: 'publictest_true', preview: true, intention: 'un violon' } }, res);
  assert.equal(res.body.decision, 'approved', JSON.stringify(res.body).slice(0, 400));
  const { files } = res.body.contribution;
  assert.deepEqual(files.map(f => f.path.split('.').at(-1)), ['html', 'css', 'json']);
  assert.deepEqual(JSON.parse(files.at(-1).content).instrument, violon);
  assert.ok(JSON.stringify(audits.at(-1)).includes(decrisInstrument(violon)));
});
