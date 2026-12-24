import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OpenRouterSession } from '../public/demos/dark-fantasy-rpg/openrouter.js';
const callback = 'https://example.test/projects/rpg/index.html';
const storage = () => { const values = new Map(); return { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k) }; };
function fixture(options = {}) { const session = storage(), local = storage(); return { session, local, auth: new OpenRouterSession({ session, local, ...options }) }; }
test('Une clé partagée est réutilisée, conservée en session par défaut et oubliée dans les deux stockages', () => {
  const { auth, session, local } = fixture();
  auth.save('sk-or-fake-unit-test', false);
  assert.equal(local.getItem('true.openrouter.persist'), null);
  assert.equal(new OpenRouterSession({ session, local }).key, auth.key);
  auth.save(auth.key, true); assert.equal(auth.remembered, true);
  auth.forget(); assert.equal(auth.key, ''); assert.equal(local.getItem('true.openrouter.persist'), null); assert.equal(session.getItem('true.openrouter.session'), null);
});
test('La connexion PKCE S256 a un état unique, ne met pas le vérificateur dans l’URL et retourne vers le portail', async () => {
  const { auth, session } = fixture();
  const first = new URL(await auth.authorize({ callback, returnTo: 'https://example.test/#database' }));
  const pending = JSON.parse(session.getItem('rpg.openrouter.pending'));
  assert.equal(first.origin + first.pathname, 'https://openrouter.ai/auth');
  assert.equal(first.searchParams.get('callback_url'), callback); assert.equal(first.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(first.searchParams.get('state'), pending.state);
  assert.ok(!first.href.includes(pending.verifier)); assert.ok(pending.verifier.length >= 43);
  const expected = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pending.verifier))).toString('base64url');
  assert.equal(first.searchParams.get('code_challenge'), expected);
  const second = new URL(await auth.authorize({ callback }));
  assert.notEqual(first.searchParams.get('state'), second.searchParams.get('state'));
  await assert.rejects(auth.authorize({ callback, returnTo: 'https://elsewhere.test/' }));
});
test('Le code est échangé directement avec OpenRouter une seule fois, puis le contexte PKCE est effacé', async () => {
  let calls = 0;
  const { auth, session, local } = fixture({ fetchImpl: async (url, options) => {
    calls++; assert.equal(url, 'https://openrouter.ai/api/v1/auth/keys');
    const body = JSON.parse(options.body); assert.equal(body.code, 'fake-code'); assert.equal(body.code_challenge_method, 'S256'); assert.ok(body.code_verifier);
    return Response.json({ key: 'sk-or-fake-unit-test' });
  } });
  const url = new URL(await auth.authorize({ callback, returnTo: 'https://example.test/#database', remember: false }));
  const returned = callback + '?code=fake-code&state=' + url.searchParams.get('state');
  assert.equal(await auth.complete(returned), 'https://example.test/#database');
  assert.equal(session.getItem('rpg.openrouter.pending'), null); assert.equal(local.getItem('true.openrouter.persist'), null);
  assert.equal(auth.key, 'sk-or-fake-unit-test'); await assert.rejects(auth.complete(returned)); assert.equal(calls, 1);
});
test('État incorrect, callback différent, code expiré ou annulation ne déclenchent aucun échange', async () => {
  let time = 1000, calls = 0;
  const { auth } = fixture({ now: () => time, fetchImpl: () => { calls++; throw Error('not called'); } });
  let url = new URL(await auth.authorize({ callback }));
  await assert.rejects(auth.complete(callback + '?code=fake&state=wrong'));
  url = new URL(await auth.authorize({ callback }));
  await assert.rejects(auth.complete('https://evil.test/projects/rpg/index.html?code=fake&state=' + url.searchParams.get('state')));
  url = new URL(await auth.authorize({ callback })); time += 601000;
  await assert.rejects(auth.complete(callback + '?code=fake&state=' + url.searchParams.get('state')));
  await auth.authorize({ callback }); await assert.rejects(auth.complete(callback + '?error=access_denied'));
  assert.equal(calls, 0); assert.equal(auth.key, '');
});
test('Une panne de l’échange ou une réponse sans clé n’authentifie jamais le jeu', async () => {
  for (const response of [new Response('', { status: 400 }), Response.json({}), Response.json({ key: 42 })]) {
    const { auth, session } = fixture({ fetchImpl: async () => response });
    const url = new URL(await auth.authorize({ callback }));
    await assert.rejects(auth.complete(callback + '?code=fake&state=' + url.searchParams.get('state')));
    assert.equal(auth.key, ''); assert.equal(session.getItem('rpg.openrouter.pending'), null);
  }
});
