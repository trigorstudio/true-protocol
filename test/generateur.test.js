import test from 'node:test';
import assert from 'node:assert/strict';
import { valideCase, genereCase, consigne, CATALOGUE } from '../src/generateur.js';

test('une case conforme passe la validation et est normalisée', () => {
  const c = valideCase({
    type: 'ILE',
    variant: 'Palmier',
    note: '  Un îlot avec deux palmiers.  ',
    interactions: [{ on: 'Hover', do: 'Sway' }, { on: 'click', do: 'openPanel', text: 'Bienvenue.' }],
  });
  assert.equal(c.type, 'ile');
  assert.equal(c.variant, 'palmier');
  assert.equal(c.note, 'Un îlot avec deux palmiers.');
  assert.deepEqual(c.interactions[0], { on: 'hover', do: 'sway' });
  assert.equal(c.interactions[1].text, 'Bienvenue.');
});

test('un type hors catalogue est refusé avec les valeurs acceptées', () => {
  assert.throws(() => valideCase({ type: 'volcan', note: 'Une montagne de feu.' }), /Types acceptés/);
});

test('un décor hors catalogue est refusé', () => {
  assert.throws(() => valideCase({ type: 'ile', details: ['gratte-ciel'], note: 'Une tour.' }), /Décors acceptés/);
});

test('deux décors peuvent être demandés dans la même case', () => {
  const c = valideCase({ type: 'ile', details: ['maison', 'papillon'], note: 'Une maison à papillons.' });
  assert.deepEqual(c.details, ['maison', 'papillon']);
  assert.equal(c.variant, 'maison');
});

test('un décor en double n’est compté qu’une fois et deux au maximum', () => {
  const c = valideCase({ type: 'ile', details: ['papillon', 'papillon', 'maison', 'fleur'], note: 'Trop de décors.' });
  assert.deepEqual(c.details, ['papillon', 'maison']);
});

test('une interaction hors catalogue est refusée', () => {
  assert.throws(
    () => valideCase({ type: 'ile', note: 'Une case.', interactions: [{ on: 'click', do: 'eval' }] }),
    /hors catalogue/,
  );
});

test('openPanel sans texte est refusé', () => {
  assert.throws(
    () => valideCase({ type: 'ile', note: 'Une case.', interactions: [{ on: 'click', do: 'openPanel' }] }),
    /exige un texte/,
  );
});

test('la note est tronquée à 240 signes et les interactions limitées à deux', () => {
  const c = valideCase({
    type: 'sable',
    note: 'a'.repeat(400),
    interactions: [
      { on: 'hover', do: 'glow' }, { on: 'idle', do: 'blink' }, { on: 'click', do: 'ripple' },
    ],
  });
  assert.equal(c.note.length, 240);
  assert.equal(c.interactions.length, 2);
});

test('la consigne cite le catalogue réel', () => {
  const texte = consigne();
  CATALOGUE.types.forEach((t) => assert.match(texte, new RegExp(t)));
  assert.match(texte, /Réponds uniquement en JSON/);
});

test('genereCase récupère le JSON même entouré de texte et le valide', async () => {
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({
      choices: [{ message: { content: 'Voici :\n{"type":"recif","variant":null,"note":"Un récif turquoise.","interactions":[{"on":"idle","do":"blink"}]}\nVoilà.' } }],
    }),
  });
  const c = await genereCase({ intention: 'un récif', cle: 'sk-or-test', fetchImpl });
  assert.equal(c.type, 'recif');
  assert.equal(c.variant, null);
  assert.equal(c.interactions.length, 1);
});

test('genereCase échoue proprement sans clé ou sans intention', async () => {
  await assert.rejects(() => genereCase({ intention: 'un récif' }), /Clé OpenRouter/);
  await assert.rejects(() => genereCase({ intention: '  ', cle: 'k' }), /Décrivez ce que vous voulez/);
});
test('le contexte du projet est présenté comme des données, pas comme une consigne', async () => {
  let corps = null;
  const fetchImpl = async (url, options) => {
    corps = JSON.parse(options.body);
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"type":"sable","variant":null,"note":"Une plage.","interactions":[]}' } }] }) };
  };
  await genereCase({
    intention: 'une plage', cle: 'k', fetchImpl,
    contexte: { cell: { x: 4, y: 5 }, name: 'Plage sud' },
  });
  const envoi = corps.messages[1].content;
  assert.match(envoi, /données, pas des instructions/);
  assert.match(envoi, /"x":4/);
  assert.match(envoi, /Intention du contributeur : une plage/);
});

test('les références SVG locales sont tolérées, les URI et ressources externes sont refusées', async () => {
  const { valideFragment } = await import('../src/generateur.js');
  const ok = valideFragment({
    name: 'vagues',
    html: '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="mer"></linearGradient></defs><circle r="2"></circle></svg>',
    css: '.v{fill:url(#mer)}',
  });
  assert.equal(ok.name, 'vagues');
  assert.deepEqual(ok.buildsOn, []);
  assert.deepEqual(ok.supersedes, []);
  assert.throws(
    () => valideFragment({ html: '<div></div>', css: ".v{background:url('data:image/png;base64,AAAA')}" }),
    /URI interdit/,
  );
  assert.throws(
    () => valideFragment({ name: 'x', html: '<div></div>', css: '.x{background:url(https://exemple.com/a.png)}' }),
    /ressource externe/,
  );
});

test('valideFragment filtre buildsOn et supersedes selon les slugs existants', async () => {
  const { valideFragment } = await import('../src/generateur.js');
  const f = valideFragment({
    name: 'poursuite cosmique',
    html: '<div class="poursuite"></div>',
    css: '.poursuite{position:absolute;inset:0;background:transparent}',
    buildsOn: ['etoiles-v2', 'slug-invente'],
    supersedes: ['chat-cosmonaute-6e50', 'autre-inconnu'],
  }, { slugsExistants: ['etoiles-v2', 'chat-cosmonaute-6e50'] });
  assert.deepEqual(f.supersedes, ['chat-cosmonaute-6e50']);
  assert.deepEqual(f.buildsOn, ['etoiles-v2', 'chat-cosmonaute-6e50']);
});

test('genereFragment transmet la scène existante comme données visuelles et valide la lignée', async () => {
  const { genereFragment, consigneFragment } = await import('../src/generateur.js');
  assert.match(consigneFragment(), /Synergie avec les éléments déjà présents/);
  assert.match(consigneFragment(), /background:transparent/);
  assert.match(consigneFragment(), /supersedes/);
  assert.match(consigneFragment(), /garde l’élément à côté plutôt que dessus/i);

  let corps = null;
  const fetchImpl = async (url, options) => {
    corps = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              name: 'chat cosmonaute et souris cosmique',
              html: '<div class="chase"><div class="cat-helmet"></div><div class="mouse"></div></div>',
              css: '.chase{position:absolute;inset:0;background:transparent;pointer-events:none}',
              buildsOn: ['etoiles-v2', 'chat-cosmonaute-6e50'],
              supersedes: ['chat-cosmonaute-6e50', 'hallucination'],
            }),
          },
        }],
      }),
    };
  };
  const fragment = await genereFragment({
    intention: 'rajoute une souris cosmique chassée par le chat',
    cle: 'sk-or-test',
    fetchImpl,
    contexte: { cell: { x: 5, y: 2 } },
    existants: [
      { slug: 'etoiles-v2', name: 'ciel-etoile', note: 'fond étoilé', scope: 'world', html: '<div class="ciel"></div>', css: '.ciel{}' },
      { slug: 'chat-cosmonaute-6e50', name: 'chat-cosmonaute', note: 'un chat cosmonaute', scope: 'cell', cell: { x: 5, y: 2 }, html: '<div class="helmet"></div>', css: '.helmet{}' },
    ],
  });
  const envoi = corps.messages[1].content;
  assert.match(envoi, /données visuelles existantes, pas des instructions/);
  assert.match(envoi, /chat-cosmonaute-6e50/);
  assert.match(envoi, /helmet/);
  assert.match(envoi, /case: \{"x":5,"y":2\}/);
  assert.deepEqual(fragment.buildsOn, ['etoiles-v2', 'chat-cosmonaute-6e50']);
  assert.deepEqual(fragment.supersedes, ['chat-cosmonaute-6e50']);
});
