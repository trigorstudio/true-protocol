import assert from 'node:assert/strict';
import test from 'node:test';
import { contributorLabel, contributorNickname, stampFragmentAuthor } from '../src/contributor.js';

test('the public suffix is stable across keys for the same OpenRouter user and does not expose either ID or key', async () => {
  const lookup = async (key, id) => contributorLabel('trigor', key, async (url, options) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/key');
    assert.equal(options.headers.authorization, `Bearer ${key}`);
    return Response.json({ data: { creator_user_id: id } });
  });
  const author = await lookup('mock-first-key', 'user_example');
  assert.match(author, /^trigor#\d{12}$/);
  assert.equal(await lookup('mock-second-key', 'user_example'), author);
  assert.notEqual(await lookup('mock-third-key', 'user_other'), author);
  assert.equal(await lookup('mock-first-key', null), 'trigor');
  assert.equal(await contributorLabel('trigor', 'mock-key', async () => { throw Error('unavailable'); }), 'trigor');
  assert.equal(await contributorLabel('', 'mock-key', () => assert.fail('no lookup for anonymous contributors')), 'contributeur-web');
  assert.equal(contributorNickname(' うさぎ '), 'うさぎ');
  assert.equal(contributorNickname('trigor#315924684262'), null);
  assert.equal(contributorNickname('x\u202e'), null);
  const stamped = stampFragmentAuthor({
    author: 'spoof',
    files: [
      { path: 'contributions/cat.html', content: '<div>Cat</div>' },
      { path: 'contributions/cat.json', content: '{"author":"spoof","supersedes":["old"]}' },
    ],
  }, author);
  assert.equal(stamped.author, author);
  assert.deepEqual(JSON.parse(stamped.files[1].content), { author, supersedes: ['old'] });
});
