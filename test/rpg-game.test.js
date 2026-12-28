import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreEncounter, parseReply, resolveTurn, systemPrompt, requestTurn } from '../public/demos/dark-fantasy-rpg/game.js';
const { characters } = JSON.parse(readFileSync(new URL('../public/demos/dark-fantasy-rpg/data.json', import.meta.url)));
const strong = { effect: 'strong', reply: 'Je t’écoute, mais ma clé reste ici.', yieldingReply: 'Tu m’as convaincu. Voici ma clé.' };
test('Les PNJ simples ont chacun une personnalité et une résistance ; les identifiants de trésors restent uniques', () => {
  assert.deepEqual(characters.map(c => c.name), ['Tom', 'Rose', 'Paul', 'Lina', 'Sam', 'Emma']);
  assert.equal(new Set(characters.map(c => c.treasure.id)).size, characters.length);
  for (const c of characters) { assert.ok(c.personality.length > 60); assert.ok(c.resistance >= 48 && c.resistance <= 80); assert.ok(c.greeting.trim()); }
});
test('Même une bonne approche nécessite plusieurs échanges, puis le trésor est attribué une seule fois', () => {
  let state = restoreEncounter(characters[0]), wins = 0;
  for (let n = 0; n < 8; n++) {
    const next = resolveTurn(state, `Je propose une idée différente numéro ${n}`, strong, wins > 0);
    if (n < 3) assert.equal(next.won, false);
    if (next.won) { wins++; assert.equal(next.reply, strong.yieldingReply); }
    state = next.state;
  }
  assert.equal(wins, 1); assert.equal(state.resistance, 0);
});
test('Répéter la même phrase ou un message vide ne fait pas baisser la résistance', () => {
  const first = resolveTurn(restoreEncounter(characters[0]), 'Je chante une chanson.', strong);
  const repeated = resolveTurn(first.state, ' JE CHANTE UNE CHANSON!! ', strong);
  assert.equal(repeated.state.resistance, first.state.resistance);
  assert.equal(resolveTurn(first.state, '…', strong).state.resistance, first.state.resistance);
});
test('L’approche évaluée par l’IA module l’usure ; un faux treasureWon ou score dans le JSON ne peut pas accorder le trésor', () => {
  const state = restoreEncounter(characters[0]);
  const parsed = parseReply(JSON.stringify({ ...strong, effect: 'none', treasureWon: true, resistance: 0 }));
  const weak = resolveTurn(state, 'Bonjour cher garde', parsed);
  assert.equal(weak.won, false); assert.equal(weak.state.resistance, state.resistance - 2);
  assert.ok(resolveTurn(state, 'Je chante une berceuse', strong).state.resistance < weak.state.resistance);
  for (const raw of ['{}', 'null', 'garbage', JSON.stringify({ ...strong, effect: -99 })]) assert.throws(() => parseReply(raw));
});
test('La mémoire et la résistance sont isolées par PNJ et survivent à la sérialisation', () => {
  const initial = restoreEncounter(characters[0]);
  const next = resolveTurn(initial, 'Je t’aide à surveiller le pont', strong);
  const reloaded = restoreEncounter(characters[0], JSON.parse(JSON.stringify(next.state)));
  assert.deepEqual(reloaded, next.state); assert.equal(restoreEncounter(characters[1]).history.length, 0);
  assert.equal(initial.history.length, 0);
  assert.equal(restoreEncounter(characters[0], { resistance: -999 }).resistance, 0);
  assert.equal(restoreEncounter(characters[0], { resistance: 999 }).resistance, characters[0].resistance);
});
test('Le prompt incarne la bonne personnalité, conserve le contexte et traite la possession du trésor', () => {
  const c = characters[0], state = restoreEncounter(c);
  const prompt = systemPrompt(c, state, true);
  assert.ok(prompt.includes(c.personality)); assert.ok(prompt.includes('DÉJÀ')); assert.ok(prompt.includes('JAMAIS à révéler'));
});
test('Le vrai client OpenRouter envoie clé et conversation seulement à OpenRouter, et attend une réponse structurée', async () => {
  const c = characters[0], state = resolveTurn(restoreEncounter(c), 'Bonjour Tom', strong).state;
  let calls = 0;
  const result = await requestTurn({ key: 'sk-or-fake-for-unit-test', model: 'test/model', character: c, state, text: 'Je peux t’aider ?', fetchImpl: async (url, options) => {
    calls++; assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    // Native construction catches non-ByteString headers, which a plain fetch mock misses.
    const request = new Request(url, options);
    assert.equal(request.headers.get('x-openrouter-title'), 'TRUE Space - Relic Tavern');
    assert.equal(options.headers.Authorization, 'Bearer sk-or-fake-for-unit-test');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'test/model'); assert.deepEqual(body.messages.slice(1, -1), state.history);
    assert.equal(body.messages.at(-1).content, 'Je peux t’aider ?');
    assert.ok(!options.body.includes('sk-or-fake')); return Response.json({ choices: [{ message: { content: JSON.stringify(strong) } }] });
  } });
  assert.deepEqual(result, { ...strong, charm: 'none' }); assert.equal(calls, 1);
});
test('Sans clé, en cas de panne ou de réponse invalide, aucun dialogue local ni progrès ne remplace l’IA', async () => {
  const base = { key: 'sk-or-fake-for-unit-test', model: 'test/model', character: characters[0], state: restoreEncounter(characters[0]), text: 'Bonjour' };
  await assert.rejects(requestTurn({ ...base, key: '', fetchImpl: () => { throw Error('not called'); } }), /Connecte/);
  for (const status of [401, 402, 429, 500]) await assert.rejects(requestTurn({ ...base, fetchImpl: async () => new Response('', { status }) }));
  await assert.rejects(requestTurn({ ...base, fetchImpl: async () => Response.json({ choices: [{ message: { content: 'Réponse non JSON' } }] }) }), /illisible/);
  assert.equal(base.state.history.length, 0); assert.equal(base.state.resistance, characters[0].resistance);
});
test('Une réplique de don absente ne bloque que le tour qui donne la relique ; une réponse inutilisable est redemandée une seule fois', async () => {
  const c = characters[0], start = restoreEncounter(c);
  const ask = async (state, ...answers) => {
    let calls = 0;
    const fetchImpl = async () => Response.json({ choices: [{ message: { content: JSON.stringify(answers[Math.min(calls++, answers.length - 1)]) } }] });
    const outcome = await requestTurn({ key: 'sk-or-fake-for-unit-test', model: 'test/model', character: c, state, text: 'Je surveille le pont pour toi', fetchImpl }).catch(e => e.message);
    return { outcome, calls };
  };
  const { yieldingReply, ...partial } = strong;
  assert.deepEqual(await ask(start, { ...partial, effect: ' Strong ' }), { outcome: { ...partial, yieldingReply: '', charm: 'none' }, calls: 1 });
  const { effect, ...unrated } = strong;
  assert.deepEqual(await ask(start, unrated, strong), { outcome: { ...strong, charm: 'none' }, calls: 2 });
  const lastTurn = { ...start, resistance: 1, turns: 5 };
  assert.equal((await ask(lastTurn, partial, strong)).outcome.yieldingReply, yieldingReply);
  const failed = await ask(lastTurn, partial);
  assert.match(failed.outcome, /incomplète/); assert.equal(failed.calls, 2);
});
test('La séduction progresse à part de la relique, sans récompenser la répétition', () => {
  const flirt = { ...strong, effect: 'none', charm: 'strong' };
  let state = restoreEncounter(characters[0]), seduced = 0;
  for (let n = 0; n < 6; n++) {
    const next = resolveTurn(state, `Un compliment différent ${n}`, flirt, false, seduced > 0);
    if (next.seduced) { seduced++; assert.ok(n >= 3); assert.equal(next.won, false); }
    state = next.state;
  }
  assert.equal(seduced, 1);
  const first = resolveTurn(restoreEncounter(characters[0]), 'Tu chantes si bien', flirt).state;
  assert.equal(resolveTurn(first, 'Tu chantes si bien !', flirt).state.affection, first.affection);
  assert.equal(parseReply(JSON.stringify({ ...strong, charm: 'seduced' })).charm, 'none');
  assert.equal(restoreEncounter(characters[0], { affection: 9999 }).affection, 48);
  const quick = restoreEncounter({ ...characters[0], seduction: 'easy' });
  assert.ok(quick.loveGoal < restoreEncounter({ ...characters[0], seduction: 'hard' }).loveGoal);
});
test('Un personnage tiré d’une photo reste dans la romance légère ; tous accueillent un étranger sans faire la morale', () => {
  const state = restoreEncounter(characters[0]);
  const invented = systemPrompt(characters[0], state, false), fromPhoto = systemPrompt({ ...characters[0], photo: true }, state, false);
  assert.match(invented, /sous-entendus/); assert.match(invented, /Ne décris jamais un acte sexuel/);
  assert.doesNotMatch(fromPhoto, /sous-entendus|désir/); assert.match(fromPhoto, /ni contenu sexuel/);
  for (const c of characters) { assert.match(c.greeting, /étranger|inconnu/i); assert.ok(c.strangers.length > 30); }
  assert.match(invented, /ÉTRANGER/); assert.match(invented, /JAMAIS la morale/);
});

test('les personnages répondent à la provocation, sans allusion sexuelle s’ils viennent d’une photo', () => {
  const state = { resistance: 50, turns: 0 };
  for (const c of characters) {
    assert.ok(c.banter && c.insults.length >= 2, c.name);
    const prompt = systemPrompt(c, state, false);
    assert.ok(prompt.includes(c.banter) && prompt.includes(JSON.stringify(c.insults)));
    assert.match(prompt, /ne te laisses JAMAIS faire/);
  }
  const { banter, insults, ...added } = characters[0];
  assert.doesNotMatch(systemPrompt(added, state, false), /undefined|Exemples de ta répartie/);
  const fromPhoto = systemPrompt({ ...added, photo: true }, state, false);
  assert.match(fromPhoto, /sans allusion sexuelle/);
  assert.doesNotMatch(fromPhoto, /humour grivois|salope/);
});

test('DeepSeek répond sans raisonnement caché, les autres modèles gardent leur réglage', async () => {
  const state = { resistance: 50, turns: 0, history: [] };
  const sent = async model => {
    let body;
    await requestTurn({ key: 'k', model, character: characters[0], state, text: 'Salut', fetchImpl: async (_, options) => {
      body = JSON.parse(options.body);
      return { ok: true, json: async () => ({ choices: [{ message: { content: '{"reply":"a","yieldingReply":"b","effect":"none","charm":"none"}' } }] }) };
    } });
    return body.reasoning;
  };
  assert.deepEqual(await sent('deepseek/deepseek-v4.1-flash-1214'), { effort: 'none' });
  assert.equal(await sent('openai/gpt-4o-mini'), undefined);
});

test('la parodie d’un personnage enfant ne peut jamais être séduite', async () => {
  const friend = { ...characters[0], friend: true }, state = { resistance: 50, turns: 0, history: [] };
  const prompt = systemPrompt(friend, state, false);
  assert.match(prompt, /Aucune romance/);
  assert.doesNotMatch(prompt, /le joueur peut te séduire|humour grivois|salope/);
  assert.match(systemPrompt(characters[0], state, false), /le joueur peut te séduire/);
  const result = await requestTurn({ key: 'k', model: 'm', character: friend, state, text: 'Salut', fetchImpl: async () =>
    ({ ok: true, json: async () => ({ choices: [{ message: { content: '{"reply":"a","yieldingReply":"b","effect":"none","charm":"strong"}' } }] }) }) });
  assert.equal(result.charm, 'none');
});

test('seule une phrase nouvelle qui rapporte beaucoup déclenche l’impact', () => {
  const state = restoreEncounter(characters[0]);
  const hit = (effect, charm, ...done) => resolveTurn(state, 'une belle idée', { effect, charm, reply: 'a', yieldingReply: 'b' }, ...done).hit;
  assert.equal(hit('strong', 'none'), true);
  assert.equal(hit('none', 'strong'), true);
  assert.equal(hit('small', 'small'), false);
  assert.equal(hit('strong', 'none', true), false);
  assert.equal(resolveTurn({ ...state, attempts: ['une belle idée'] }, 'une belle idée', { effect: 'strong', charm: 'strong', reply: 'a', yieldingReply: 'b' }).hit, false);
});
