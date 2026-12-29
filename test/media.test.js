import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { documentFragment } from '../src/frame.js';
import { decodePhoto, examineImage, genereImage, IMAGE_MAX, reencodeImage, signatureValide, signeImage } from '../src/images.js';
import { analyzeFile } from '../src/static.js';
import { parseDirectives } from '../src/directives.js';
import { demoContent } from '../api/demo-content.js';
import { gzipSync } from 'node:zlib';

const directives = parseDirectives(`# T
## Nature du projet
Un immeuble illustré.
## Public et modération
- PEGI : 7
- Permissivité : Modéré
- Images : réinterprétées
- JavaScript : non
- Grossièretés : non
- Violence : non
- Peur / horreur : non
- Sexualisation : non
- Pornographie : non
- Drogues / alcool : non
- Jeux d'argent : non
- Discrimination / haine : non
`);
const photo = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#a53' } })
  .withExif({ IFD0: { Artist: 'Camille Durand' } }).jpeg().toBuffer();

test('une photo garde sa taille, est convertie en WebP et perd ses métadonnées', async () => {
  assert.ok((await sharp(photo).metadata()).exif);
  const sortie = Buffer.from(await reencodeImage(decodePhoto(`data:image/jpeg;base64,${photo.toString('base64')}`)), 'base64');
  const meta = await sharp(sortie).metadata();
  assert.equal(meta.format, 'webp');
  assert.deepEqual([meta.width, meta.height], [1600, 1200]);
  assert.equal(meta.exif, undefined);
  assert.ok(!sortie.includes('Camille'));
  for (const invalide of ['https://x.test/a.png', 'data:image/svg+xml;base64,AAAA', undefined]) assert.throws(() => decodePhoto(invalide));
  await assert.rejects(reencodeImage(Buffer.from('<script>')), /illisible/);
});

test('la photo part au générateur sans apparaître dans la trace', async () => {
  const reference = await reencodeImage(photo);
  let corps, trace;
  const image = await genereImage({
    intention: 'mon salon', cle: 'k', reference, photo: true, directives,
    fetchImpl: async (_, options) => { corps = JSON.parse(options.body); return Response.json({ data: [{ b64_json: photo.toString('base64') }] }); },
    onCall: entree => { trace = entree; },
  });
  assert.ok(corps.input_references[0].image_url.url.endsWith(reference));
  assert.ok(!JSON.stringify(trace).includes(reference));
  assert.equal((await sharp(Buffer.from(image, 'base64')).metadata()).format, 'webp');
});

test('true.md choisit les médias acceptés', () => {
  assert.equal(directives.images, 'reinterpretees');
  assert.equal(directives.javascript, false);
});

test('un examen d’image inexploitable vaut refus', async () => {
  for (const content of ['pas du JSON', '{}', '{"decision":"approve"}']) {
    const examen = await examineImage({
      image: 'AAAA', intention: 'x', cle: 'k', directives,
      fetchImpl: async () => Response.json({ choices: [{ message: { content } }] }),
    });
    assert.equal(examen.approuve, false, content);
  }
});

test('la signature lie une image à son dépôt et à son chemin', t => {
  const avant = process.env.TRUE_GITHUB_WORK_TOKEN;
  process.env.TRUE_GITHUB_WORK_TOKEN = 'secret-de-test';
  t.after(() => { if (avant === undefined) delete process.env.TRUE_GITHUB_WORK_TOKEN; else process.env.TRUE_GITHUB_WORK_TOKEN = avant; });
  const signature = signeImage('a/b', 'contributions/x.webp', 'AAAA');
  assert.equal(signatureValide('a/b', 'contributions/x.webp', 'AAAA', signature), true);
  assert.equal(signatureValide('a/b', 'contributions/x.webp', 'BBBB', signature), false);
  assert.equal(signatureValide('a/c', 'contributions/x.webp', 'AAAA', signature), false);
  assert.equal(signatureValide('a/b', 'contributions/x.webp', 'AAAA', undefined), false);
});

test('le JavaScript est enfermé dans un second cadre sans réseau', () => {
  const doc = documentFragment({ html: '<b>x</b>', js: 'let a="</script><script>alert(1)"' });
  assert.match(doc, /default-src 'none'/);
  assert.match(doc, /<iframe sandbox="allow-scripts"/);
  assert.doesNotMatch(doc, /allow-same-origin|connect-src|frame-src/);
  assert.equal(doc.match(/<\/script>/g).length, 1);
  assert.doesNotMatch(documentFragment({ html: '<b>x</b>' }), /script-src/);
});

test('l’audit statique signale réseau, évasion et boucle sans fin', () => {
  const capacites = content => analyzeFile({ path: 'contributions/a.js', content }).capabilities;
  assert.ok(capacites('fetch("/x")').includes('network'));
  assert.ok(capacites('parent.postMessage(1)').includes('external-links'));
  assert.ok(capacites('while(true){}').includes('endless-loop'));
  assert.deepEqual(capacites('document.querySelector("b").textContent = "ok";'), []);
});

function archive(files) {
  return gzipSync(Buffer.concat([...Object.entries(files).flatMap(([path, content]) => {
    const body = Buffer.from(content), header = Buffer.alloc(512);
    header.write(`repo-head/${path}`); header.write(body.length.toString(8).padStart(11, '0'), 124); header.write('0', 156);
    return [header, body, Buffer.alloc((512 - body.length % 512) % 512)];
  }), Buffer.alloc(1024)]));
}

test('les démos reçoivent image, script, case et concept des contributions', () => {
  const { contributions } = demoContent(archive({
    'data.json': '{}',
    'contributions/a.webp': 'binaire', 'contributions/a.json': '{"name":"A","caption":"Bleu","cell":{"x":2,"y":1},"createdAt":"2026-01-01"}',
    'contributions/b.html': '<b>b</b>', 'contributions/b.js': 'let b;', 'contributions/b.json': '{"concept":{"id":"inflation","name":"Inflation"},"createdAt":"2026-01-02"}',
  }), 'o/r');
  const [a, b] = contributions;
  assert.equal(a.image, 'https://raw.githubusercontent.com/o/r/HEAD/contributions/a.webp');
  assert.deepEqual(a.cell, { x: 2, y: 1 });
  assert.equal(a.caption, 'Bleu');
  assert.equal(a.scripts, false);
  assert.equal(b.scripts, true);
  assert.equal(b.concept.id, 'inflation');
});

test('une image détaillée garde sa taille ; seule une image trop lourde est réduite', async () => {
  const bruit = (width, height) => sharp({ create: { width, height, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).png().toBuffer();
  const taille = async octets => {
    const sortie = Buffer.from(await reencodeImage(octets), 'base64');
    assert.ok(sortie.length <= IMAGE_MAX);
    return (await sharp(sortie).metadata()).width;
  };
  assert.equal(await taille(await bruit(1600, 1200)), 1600);
  assert.ok(await taille(await bruit(4000, 3000)) < 4000);
});
