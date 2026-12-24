import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import handler from '../api/demo-content.js';
import { loadDemoContent, renderContributions } from '../public/demos/live-content.js';

const demos = ['sandbox-2d', 'dark-fantasy-rpg', 'psycho-mindmap', 'synth-lab'];

function archive(files) {
  return gzipSync(Buffer.concat(Object.entries(files).flatMap(([path, text]) => {
    const body = Buffer.from(text);
    const header = Buffer.alloc(512);
    header.write(`demo-HEAD/${path}`);
    header.write(body.length.toString(8).padStart(11, '0'), 124);
    header[156] = 48;
    return [header, body, Buffer.alloc((512 - body.length % 512) % 512)];
  }).concat(Buffer.alloc(1024))));
}

test('all demos use uncached default-branch archives and the sandbox renders published HTML/CSS', async t => {
  const urls = [];
  const swing = { html: '<div class="bal-scene"></div>', css: '.bal-scene{background:green}' };
  t.mock.method(Date, 'now', () => 1000 + urls.length);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const demo = demos[urls.length];
    assert.equal(url.href, `https://codeload.github.com/trigorstudio/true-preview-${demo}/tar.gz/HEAD?fresh=${1000 + urls.length}`);
    assert.equal(options.cache, 'no-store');
    urls.push(url.href);
    return new Response(archive({
      'data.json': readFileSync(new URL(`../public/demos/${demo}/data.json`, import.meta.url), 'utf8'),
      ...(demo === 'sandbox-2d' && {
        'contributions/balancoire-f928.html': swing.html,
        'contributions/balancoire-f928.css': swing.css,
        'contributions/balancoire-f928.json': '{"supersedes":["old"],"createdAt":"2026-12-24"}',
        'contributions/old.html': '<div>Old</div>',
      }),
    }));
  });
  for (const demo of demos) {
    const content = await loadDemoContent(demo, async (url, options) => {
      assert.equal(url, `/api/demo-content?demo=${demo}`);
      assert.equal(options.cache, 'no-store');
      const headers = new Headers();
      const res = { setHeader: (key, value) => headers.set(key, value), end: body => new Response(body, { status: res.statusCode, headers }) };
      const response = await handler({ url, method: 'GET' }, res);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      return response;
    });
    assert.equal(content.contributions.length, demo === 'sandbox-2d' ? 1 : 0);
    if (demo !== 'sandbox-2d') continue;
    const elements = [];
    const world = { before() {} };
    renderContributions(demo, content.contributions, {
      querySelector: selector => selector === '#world' ? world : null,
      createElement(tag) {
        const element = { tag, style: {}, attrs: {}, append() {}, setAttribute(key, value) { this.attrs[key] = value; } };
        elements.push(element);
        return element;
      },
    });
    const frame = elements.find(e => e.tag === 'iframe');
    assert.equal(frame.attrs.sandbox, '');
    assert.match(frame.srcdoc, /default-src 'none'/);
    assert.ok(frame.srcdoc.includes(swing.html));
    assert.ok(frame.srcdoc.includes(swing.css));
  }
  assert.equal(urls.length, 4);
});

test('live errors and invalid data fall back to the bundled demo data', async () => {
  const data = { cells: [] };
  for (const failure of [
    () => { throw Error('offline'); },
    () => new Response('{}', { status: 502 }),
    () => new Response('not JSON'),
    () => Response.json({ data: { cells: null }, contributions: [] }),
  ]) {
    const content = await loadDemoContent('sandbox-2d', async url =>
      url === './data.json' ? Response.json(data) : failure());
    assert.deepEqual(content, { data, contributions: [] });
  }
});
