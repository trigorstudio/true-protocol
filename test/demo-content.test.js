import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import handler from '../api/demo-content.js';
import contributionsHandler from '../api/contributions.js';
import { loadDemoContent, renderContributions } from '../public/demos/live-content.js';

const demos = ['sandbox-2d', 'dark-fantasy-rpg', 'synth-lab'];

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
  const cat = { html: '<div class="chat-scene"></div>', css: '.chat-scene{background:orange}' };
  const future = { html: '<div class="future"></div>', css: '.future{color:blue}' };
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
        'contributions/petit-chat-caresse-7764.html': cat.html,
        'contributions/petit-chat-caresse-7764.css': cat.css,
        'contributions/petit-chat-caresse-7764.json': '{"cell":{"x":5,"y":2},"buildsOn":["balancoire-f928"],"createdAt":"2026-12-25"}',
        'contributions/future.html': `<meta http-equiv="refresh" content="0">${future.html}`,
        'contributions/future.css': future.css,
      }),
    }));
  });
  for (const demo of demos) {
    const content = await loadDemoContent(demo, async (url, options) => {
      assert.equal(url, `/api/demo-content?demo=${demo}`);
      assert.equal(options.cache, undefined);
      const headers = new Headers();
      const res = { setHeader: (key, value) => headers.set(key, value), end: body => new Response(body, { status: res.statusCode, headers }) };
      const response = await handler({ url, method: 'GET' }, res);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.match(response.headers.get('Vercel-CDN-Cache-Control'), /s-maxage=60/);
      return response;
    });
    assert.equal(content.contributions.length, demo === 'sandbox-2d' ? 3 : 0);
    if (demo !== 'sandbox-2d') continue;
    const elements = [];
    const world = { before() {}, style: {} };
    renderContributions(demo, content.contributions, {
      querySelector: selector => selector === '#world' ? world : null,
      createElement(tag) {
        const element = { tag, style: {}, attrs: {}, append() {}, setAttribute(key, value) { this.attrs[key] = value; } };
        elements.push(element);
        return element;
      },
    });
    const frame = elements.find(e => e.tag === 'iframe' && e.srcdoc.includes(swing.html));
    assert.equal(frame.attrs.sandbox, '');
    assert.match(frame.srcdoc, /default-src 'none'/);
    assert.ok(frame.srcdoc.includes(swing.html));
    assert.ok(frame.srcdoc.includes(swing.css));
    assert.equal(world.style.isolation, 'isolate');
    const frames = elements.filter(e => e.tag === 'iframe');
    for (const artwork of [cat, future]) {
      const addedFrame = frames.find(e => e.srcdoc.includes(artwork.html));
      assert.ok(addedFrame?.srcdoc.includes(artwork.css));
      assert.equal(addedFrame.attrs.sandbox, '');
      assert.match(addedFrame.srcdoc, /default-src 'none'/);
      assert.doesNotMatch(addedFrame.srcdoc, /http-equiv="refresh"|img-src data:/i);
    }
  }
  assert.equal(urls.length, demos.length);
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

test('a public repository without data.json serves only its active default-branch scene', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(url.href);
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers, undefined);
    return new Response(archive({
      'contributions/cat.html': '<div>Cat</div><form></form>',
      'contributions/cat.css': 'div{background:url(blob:example)}',
      'contributions/hidden.html': '<div>Hidden</div>',
      'contributions/masquees.json': '["hidden"]',
      'unrelated.html': '<div>Not a contribution</div>',
    }));
  });
  const get = async project => {
    const headers = new Headers();
    const res = { setHeader: (key, value) => headers.set(key, value), end: body => new Response(body, { status: res.statusCode, headers }) };
    return contributionsHandler({ method: 'GET', url: `/api/contributions?${new URLSearchParams({ project })}` }, res);
  };
  assert.equal((await get('https://example.com/another/repo')).status, 400);
  const response = await get('https://github.com/another/repo');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), { repo: 'another/repo', contributions: [{ slug: 'cat', html: '<div>Cat</div>', css: '' }] });
  assert.match(requests[0], /^https:\/\/codeload\.github\.com\/another\/repo\/tar\.gz\/HEAD\?fresh=\d+$/);
  assert.equal(requests.length, 1);
});

test('public history paginates ten newest published additions and keeps superseded entries', async t => {
  const files = {};
  for (let i = 1; i <= 12; i++) {
    files[`contributions/item-${i}.html`] = '<div>Item</div>';
    files[`contributions/item-${i}.json`] = JSON.stringify({
      name: `Item ${i}`, createdAt: `2026-12-${String(i).padStart(2, '0')}`,
      author: 'trigor#315924684262', ...(i === 12 && { supersedes: ['item-1'] }),
    });
  }
  files['contributions/masquees.json'] = '["item-11"]';
  t.mock.method(globalThis, 'fetch', async () => new Response(archive(files)));
  const get = async (before = '') => {
    const res = { setHeader() {}, end: body => new Response(body, { status: res.statusCode }) };
    return contributionsHandler({ method: 'GET', url: `/api/contributions?project=owner/repo&view=history&before=${before}` }, res);
  };
  const first = await (await get()).json();
  assert.equal(first.items.length, 10);
  assert.deepEqual(first.items[0], { slug: 'item-12', name: 'Item 12', author: 'trigor#315924684262', createdAt: '2026-12-12' });
  assert.ok(!first.items.some(item => item.slug === 'item-11'));
  const second = await (await get(first.next)).json();
  assert.deepEqual(second.items.map(item => item.slug), ['item-1']);
  assert.equal(second.next, null);
});

test('le jardin signale le survol d’une case à son dessin, sans jamais permettre de script', () => {
  const ecoutes = {};
  const frames = [];
  const world = { before() {}, style: {}, addEventListener: (type, fn) => { ecoutes[type] = fn; } };
  const hover = '@media (hover:hover){.chat:hover{opacity:0}}';
  renderContributions('sandbox-2d', [
    { html: '<i class="chat"></i>', css: hover, cell: { x: 4, y: 3 } },
    { html: '<i></i>', css: 'i{color:red}', cell: { x: 1, y: 1 } },
  ], {
    querySelector: () => world,
    createElement(tag) {
      const element = { style: {}, attrs: {}, append() {}, setAttribute(key, value) { this.attrs[key] = value; },
        contentDocument: { documentElement: { toggleAttribute(_, actif) { element.actif = actif; } } } };
      if (tag === 'iframe') frames.push(element);
      return element;
    },
  });
  assert.deepEqual(frames.map(f => f.attrs.sandbox), ['allow-same-origin', '']);
  assert.ok(frames[0].srcdoc.includes('@media (hover:hover){.chat:is([data-survol] *){opacity:0}}'));
  const survole = (x, y) => ecoutes.pointerover({ target: { closest: () => ({ dataset: { x, y } }) } });
  survole('4', '3');
  assert.equal(frames[0].actif, true);
  survole('4', '2');
  assert.equal(frames[0].actif, false);
  survole('4', '3');
  ecoutes.pointerleave({ pointerType: 'mouse' });
  assert.equal(frames[0].actif, false);
});

test('le jardin signale la présence du personnage à l’ajout de sa case et le lui confie, sans script', () => {
  const frames = [];
  const world = { before() {}, style: {}, addEventListener() {} };
  const siege = '<div data-perso=""></div>';
  const signale = renderContributions('sandbox-2d', [
    { html: siege, css: '[data-presence] div{color:red}', cell: { x: 4, y: 2 } },
    { html: siege, css: '', cell: { x: 4, y: 2 } },
    { html: '<i></i>', css: '[data-presence] i{color:red}', cell: { x: 1, y: 1 } },
    { html: '<i></i>', css: '', cell: { x: 0, y: 0 } },
  ], {
    querySelector: () => world,
    createElement(tag) {
      const place = { innerHTML: '' };
      const element = { style: {}, attrs: {}, place, append() {}, setAttribute(key, value) { this.attrs[key] = value; },
        addEventListener(type, fn) { this[type] = fn; },
        contentDocument: { documentElement: { toggleAttribute(_, actif) { element.actif = actif; }, querySelector: () => element.srcdoc.includes('data-perso=') ? place : null } } };
      if (tag === 'iframe') frames.push(element);
      return element;
    },
  }, '<svg>perso</svg>');
  assert.deepEqual(frames.map(f => f.attrs.sandbox), ['allow-same-origin', 'allow-same-origin', 'allow-same-origin', '']);
  assert.equal(signale({ x: 4, y: 2 }), true);
  assert.deepEqual(frames.slice(0, 3).map(f => f.actif), [true, true, false]);
  assert.deepEqual(frames.slice(0, 2).map(f => f.place.innerHTML), ['', '<svg>perso</svg>'], 'un seul ajout porte le personnage');
  frames[1].place.innerHTML = '';
  frames[1].load();
  assert.equal(frames[1].place.innerHTML, '<svg>perso</svg>', 'un cadre chargé après coup reçoit l’état');
  assert.equal(signale({ x: 1, y: 1 }), false);
  assert.deepEqual(frames.slice(0, 3).map(f => f.actif), [false, false, true]);
  assert.equal(frames[1].place.innerHTML, '');
});
