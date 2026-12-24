import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { systemPrompt, requestTurn } from '../public/demos/dark-fantasy-rpg/game.js';
import { loadDemoContent } from '../public/demos/live-content.js';
import { translator } from '../public/demos/i18n.js';
import rows from '../public/demos/dark-fantasy-rpg/translations.js';

const root = new URL('../public/demos/dark-fantasy-rpg/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('data.json', root)));
test('the public RPG keeps navigation, languages and a single always-available TRUE button', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(html, /class="demo-back"/);
  assert.match(html, /href="\/demos\/"/);
  assert.match(html, /\/demos\/navigation.js/);
  assert.equal((html.match(/<true-connect /g) || []).length, 1);
  assert.ok(html.indexOf('<true-connect ') > html.indexOf('id="inventory"'));
  assert.match(html, /id="connect-openrouter"/);
});
test('public NPC prompts follow the selected language, never an unchecked locale', async () => {
  const c = data.characters[0];
  for (const language of ['fr','en','es','de','pt','ja']) {
    assert.ok(systemPrompt(c, { resistance: 50, turns: 0 }, false, language).includes(`langue de code ${language}`));
    assert.notEqual(translator(rows, language)('Connecter OpenRouter'), '');
    await requestTurn({ key: 'test-key', model: 'test-model', character: c,
      state: { resistance: 50, turns: 0, history: [] }, text: 'Hello', language,
      fetchImpl: async (_, options) => {
        assert.ok(JSON.parse(options.body).messages[0].content.includes(`langue de code ${language}`));
        return Response.json({ choices: [{ message: { content: JSON.stringify({ reply: 'Hello', yieldingReply: 'Here', effect: 'none' }) } }] });
      },
    });
  }
  assert.match(systemPrompt(c, { resistance: 50, turns: 0 }, false, 'bad'), /langue de code fr/);
});
test('old live RPG data cannot replace the shipped chatbot schema', async () => {
  const legacy = structuredClone(data); delete legacy.schemaVersion;
  const loaded = await loadDemoContent('dark-fantasy-rpg', async url =>
    Response.json(url === './data.json' ? data : { data: legacy, contributions: [] }));
  assert.equal(loaded.data.schemaVersion, 2);
  assert.deepEqual(loaded.contributions, []);
});
