import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const racine = new URL('../public/', import.meta.url);
const demos = readdirSync(new URL('demos/', racine)).filter(nom => existsSync(new URL(`demos/${nom}/index.html`, racine)));

test('chaque page partageable a un titre, une description et une image de partage existante', () => {
  assert.ok(demos.length >= 8);
  for (const page of ['index.html', 'demos/index.html', 'app/index.html', ...demos.map(nom => `demos/${nom}/index.html`)]) {
    const html = readFileSync(new URL(page, racine), 'utf8');
    const lit = nom => html.match(new RegExp(`<meta (?:name|property)="${nom}" content="([^"]+)">`))?.[1];
    for (const nom of ['description', 'og:title', 'og:description', 'og:url', 'twitter:card']) assert.ok(lit(nom), `${page} : ${nom}`);
    const image = new URL(lit('og:image'));
    assert.equal(image.protocol, 'https:', page);
    assert.ok(existsSync(new URL(`.${image.pathname}`, racine)), `${page} : ${image.pathname}`);
  }
});
