import test from 'node:test';
import assert from 'node:assert/strict';
import { OpenRouterReviewer } from '../src/openrouter.js';

const witness = 'TRUE-WITNESS-OK';

function fakeOpenRouter({ probability = 0.93, criticDecision = 'approve' } = {}) {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    if (url.endsWith('/decisions')) {
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: probability, confidence: 0.9 } } }) };
    }
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ decision: criticDecision, risks: [], reason: `ok ${witness}` }) } }] })
    };
  };
  return { calls, fetcher };
}

test('OpenRouterReviewer combine Gemini Decision et Deepseek Flash', async () => {
  const { calls, fetcher } = fakeOpenRouter();
  const reviewer = new OpenRouterReviewer({
    key: 'test',
    fetcher,
    decisionModel: '~google/gemini-decision-latest',
    criticModel: 'deepseek/deepseek-v4.1-flash'
  });
  const verdict = await reviewer.moderateTexts([{ text: 'bonjour' }], witness);
  assert.equal(verdict.decision, 'approve');
  assert.equal(verdict.witnessOk, true);
  assert.equal(verdict.decisionProbability, 0.93);
  assert.equal(calls.length, 2);
  assert.ok(calls.some((call) => call.url.endsWith('/decisions')));
  assert.ok(calls.some((call) => call.url.endsWith('/chat/completions')));
  assert.equal(calls.find((call) => call.url.endsWith('/decisions')).body.model, '~google/gemini-decision-latest');
  assert.equal(calls.find((call) => call.url.endsWith('/chat/completions')).body.model, 'deepseek/deepseek-v4.1-flash');
  const critique = calls.find((call) => call.url.endsWith('/chat/completions')).body.messages[0].content;
  assert.match(critique, /motif concret en une seule phrase courte et concise en français/);
});

test('les modes souples ne pénalisent pas l’ambiguïté à eux seuls et gardent le seuil de sécurité', async () => {
  for (const permissivite of ['strict', 'modere', 'yolo']) {
    const { calls, fetcher } = fakeOpenRouter({ probability: 0.65, criticDecision: 'reject' });
    const reviewer = new OpenRouterReviewer({ key: 'test', fetcher, decisionModel: 'decision', permissivite });
    const verdict = await reviewer.moderateTexts([{ text: 'Ajoute un décor' }], witness);
    await reviewer.reviewChunk({ path: 'x.js' }, witness);
    const [textes, code] = calls.filter((call) => call.url.endsWith('/decisions')).map((call) => call.body.questions.approve.criteria);
    if (permissivite === 'strict') assert.match(textes.false, /Ne pénalise jamais la brièveté/);
    assert.doesNotMatch(textes.false, /simplement ambiguës/);
    assert.equal(code.false.includes('simplement ambiguës'), permissivite === 'strict', 'le code reste jugé strictement');
    assert.match(code.false, /dangereuses/);
    assert.equal(verdict.decision, 'doubt');
    assert.equal(verdict.criticDecision, 'reject');
    assert.equal(verdict.criticReason, `ok ${witness}`);
  }
});

test('une probabilité Gemini faible rejette même si le critique approuve', async () => {
  const { fetcher } = fakeOpenRouter({ probability: 0.2 });
  const reviewer = new OpenRouterReviewer({
    key: 'test',
    fetcher,
    decisionModel: '~google/gemini-decision-latest',
    criticModel: 'deepseek/deepseek-v4.1-flash'
  });
  const verdict = await reviewer.reviewChunk({ path: 'x.js' }, witness);
  assert.equal(verdict.decision, 'reject');
});

test('une zone grise Gemini produit le doute, donc un refus fail-closed en amont', async () => {
  const { fetcher } = fakeOpenRouter({ probability: 0.65 });
  const reviewer = new OpenRouterReviewer({
    key: 'test',
    fetcher,
    decisionModel: '~google/gemini-decision-latest',
    criticModel: 'deepseek/deepseek-v4.1-flash'
  });
  const verdict = await reviewer.reviewChunk({ path: 'x.js' }, witness);
  assert.equal(verdict.decision, 'doubt');
});
