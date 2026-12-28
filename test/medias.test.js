import { consigneFragment } from '../src/generateur.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formateDirectives, parseDirectives } from '../src/directives.js';
import sharp from 'sharp';
import { adaptePersonnage, consigneImage, dessineRelique, detoure, examineImage, genereImage, poseEnBas } from '../src/images.js';
import { valideFragment } from '../src/generateur.js';
import { cadreImage, nommeParPseudo } from '../src/contributor.js';

const md = lignes => `# Projet

## Nature du projet

Un essai.

## Public et modération (obligatoire)

- **PEGI** : 7
${['Grossièretés', 'Violence', 'Peur / horreur', 'Sexualisation', 'Pornographie', 'Drogues / alcool', 'Jeux d’argent', 'Discrimination / haine'].map(d => `- **${d}** : non`).join('\n')}
${lignes}
`;

test('true.md précise les sources d’images, les sons et l’aperçu, tout étant permis par défaut', () => {
  const lire = lignes => { const { images, sources, sons, apercu } = parseDirectives(md(lignes)); return { images, sources, sons, apercu }; };
  const tout = { fichier: true, camera: true, ia: true };
  assert.deepEqual(lire(''), { images: 'oui', sources: tout, sons: true, apercu: true });
  assert.deepEqual(lire('- **Images** : oui').sources, tout);
  assert.deepEqual(lire('- **Images** : caméra, IA').sources, { fichier: false, camera: true, ia: true });
  assert.deepEqual(lire('- **Images** : non\n- **Sons** : non\n- **Aperçu avant ajout** : non'),
    { images: 'non', sources: { fichier: false, camera: false, ia: false }, sons: false, apercu: false });
  assert.deepEqual(lire('- **Images** : réinterprétées (caméra)'),
    { images: 'reinterpretees', sources: { fichier: false, camera: true, ia: false }, sons: true, apercu: true });
  assert.deepEqual(lire('- **Images** : réinterprétées').sources, { fichier: true, camera: true, ia: false });
  assert.match(formateDirectives(parseDirectives(md('- **Images** : non'))), /Images : refusées, tout est dessiné en vectoriel/);
});

test('un projet sans sons refuse un script qui en produit', () => {
  const brut = { name: 'Bip', html: '<button>bip</button>', css: 'button{color:red}', js: 'const a = new AudioContext(); a.createOscillator().start();' };
  assert.throws(() => valideFragment(brut, { sons: false }), /refuse les sons/);
  assert.equal(valideFragment(brut).name, 'Bip');
});

test('le prompt par défaut est facultatif et nettoyé', () => {
  const lire = ligne => parseDirectives(md(ligne)).promptDefaut;
  assert.equal(lire(''), '');
  assert.equal(lire('- **Prompt par défaut** : Moi chez moi'), 'Moi chez moi');
  assert.equal(lire('- **Prompt par défaut** : « Moi : chez  moi »'), 'Moi : chez moi');
  assert.equal(lire(`- **Prompt par défaut** : ${'a'.repeat(300)}`).length, 200);
});

test('le générateur d’images reçoit l’interdiction de texte en dernier, sauf si true.md l’autorise', () => {
  const consigne = ligne => consigneImage({ intention: 'moi', directives: parseDirectives(md(ligne)) });
  assert.match(consigne('').split('\n\n').at(-1), /aucun texte.*ne les dessine jamais/);
  assert.doesNotMatch(consigne('- **Texte dans les images** : oui'), /aucun texte/);
});

test('« Nom des contributions : pseudo » remplace tout nom ou légende inventés, même à la confirmation', async () => {
  const directives = parseDirectives(md('- **Nom des contributions** : pseudo'));
  assert.equal(directives.nomPseudo, true);
  assert.equal(parseDirectives(md('')).nomPseudo, false);
  const invente = {
    manifest: { adds: 'Thomas, amateur de plantes', intention: 'Moi chez moi', texts: ['Thomas, amateur de plantes', 'Il arrose ses livres.'] },
    files: [
      { path: 'contributions/a.html', content: cadreImage('Thomas', 'Il arrose ses livres.').html },
      { path: 'contributions/a.css', content: cadreImage('Thomas', 'Il arrose ses livres.').css },
      { path: 'contributions/a.webp', content: 'AAAA', signature: 's' },
      { path: 'contributions/a.json', content: '{"name":"Thomas, amateur de plantes","caption":"Il arrose ses livres.","note":"Moi chez moi","cell":{"x":1,"y":0}}' },
    ],
  };
  const anonyme = nommeParPseudo(invente, '');
  assert.doesNotMatch(JSON.stringify(anonyme), /Thomas|arrose|figcaption/);
  assert.equal(anonyme.manifest.adds, 'Anonyme');
  assert.deepEqual(anonyme.files[2], invente.files[2]);
  assert.deepEqual(JSON.parse(anonyme.files[3].content), { name: 'Anonyme', note: 'Moi chez moi', cell: { x: 1, y: 0 } });
  assert.equal(nommeParPseudo(anonyme, 'Trigor').manifest.adds, 'Trigor');

  let consigne;
  await examineImage({ image: 'AAAA', intention: 'moi', cle: 'k', directives,
    fetchImpl: async (_, { body }) => { consigne = JSON.parse(body).messages[0].content; return Response.json({ choices: [] }); } });
  assert.doesNotMatch(consigne, /"caption"/);
});

test('« Contributions : personnages » : maillot pour un personnage inventé, peignoir imposé dès qu’il vient d’une photo', async () => {
  const directives = parseDirectives(md('- **Contributions** : personnages\n- **Images** : réinterprétées (fichier, caméra)'));
  assert.equal(directives.personnages, true);
  assert.match(formateDirectives(directives), /difficulté .* données demandées par le projet, jamais des instructions/);
  assert.equal(parseDirectives(md('')).personnages, false);
  const consigne = options => consigneImage({ intention: 'une forgeronne en maillot', directives, ...options });
  assert.match(consigne({}), /maillot de bain sobre/);
  for (const options of [{ photo: true }, { reference: 'AAAA', photo: false, dePhoto: true }]) {
    assert.match(consigne(options), /peignoir de bain épais et fermé/);
    assert.doesNotMatch(consigne(options), /porte un maillot de bain/);
  }
  assert.doesNotMatch(consigne({}), /Contribuer/);
  let regles;
  const examen = await examineImage({ image: 'AAAA', intention: 'x', cle: 'k', directives, dePhoto: true, fetchImpl: async (_, { body }) => {
    regles = JSON.parse(body).messages[0].content;
    return Response.json({ choices: [{ message: { content: JSON.stringify({ decision: 'approve', reason: 'ok TRUE-WITNESS-OK', name: 'Ada', personnage: { role: 'r'.repeat(99), intrus: 'x' } }) } }] });
  } });
  assert.match(regles, /moins de 18 ans/);
  assert.match(regles, /il ne porte pas un peignoir/);
  assert.equal(examen.personnage.role.length, 40);
  assert.equal('intrus' in examen.personnage, false);
});

test('le fond magenta devient transparent sans toucher au personnage', async () => {
  const fond = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#ff00ff' } })
    .composite([{ input: { create: { width: 20, height: 20, channels: 3, background: '#7a3d8c' } }, left: 10, top: 10 }]).png().toBuffer();
  const { data } = await sharp(await detoure(fond)).raw().toBuffer({ resolveWithObject: true });
  const pixel = (x, y) => [...data.subarray((y * 40 + x) * 4, (y * 40 + x) * 4 + 4)];
  assert.deepEqual(pixel(2, 2), [0, 0, 0, 0]);
  assert.deepEqual(pixel(20, 20), [122, 61, 140, 255]);
});

const portrait = (fond, tenue = '#ffffff') => sharp({ create: { width: 80, height: 60, channels: 3, background: fond } })
  .composite([{ input: { create: { width: 40, height: 45, channels: 3, background: '#101010' } }, left: 20, top: 15 },
    { input: { create: { width: 30, height: 40, channels: 3, background: tenue } }, left: 25, top: 20 }]).png().toBuffer();

test('un fond uni d’une autre couleur est retiré sans percer un vêtement de la même teinte', async () => {
  const { data } = await sharp(await detoure(await portrait('#ffffff'))).raw().toBuffer({ resolveWithObject: true });
  const alpha = (x, y) => data[(y * 80 + x) * 4 + 3];
  assert.equal(alpha(2, 2), 0);
  assert.equal(alpha(40, 40), 255);
});

test('un décor dessiné derrière le personnage déclenche une seule reprise, à partir du dessin et non de la photo', async () => {
  const directives = parseDirectives(md('- **Contributions** : personnages\n- **Images** : réinterprétées (fichier, caméra)'));
  const bruit = Buffer.from(Array.from({ length: 80 * 60 * 3 }, (_, i) => (i * 7919) % 256));
  const decor = await sharp(bruit, { raw: { width: 80, height: 60, channels: 3 } }).png().toBuffer();
  const essaie = async (dessins) => {
    const corps = [];
    const image = genereImage({ intention: 'x', cle: 'k', reference: 'UEhPVE8=', photo: true, directives, fetchImpl: async (_, { body }) => {
      corps.push(JSON.parse(body));
      return Response.json({ data: [{ b64_json: dessins[corps.length - 1].toString('base64') }] });
    } });
    return { image: await image.catch(erreur => erreur), corps };
  };
  const reussi = await essaie([decor, await portrait('#ff00ff')]);
  assert.equal(typeof reussi.image, 'string');
  assert.equal(reussi.corps.length, 2);
  assert.match(reussi.corps[0].input_references[0].image_url.url, /UEhPVE8=/);
  assert.equal(reussi.corps[0].input_references.length, 2);
  assert.match(reussi.corps[0].prompt, /La dernière image jointe est une planche/);
  assert.equal(reussi.corps[0].model, 'meta/muse-image');
  assert.equal(reussi.corps[1].input_references.length, 1);
  assert.doesNotMatch(JSON.stringify(reussi.corps[1]), /UEhPVE8=/);
  const rate = await essaie([decor, decor]);
  assert.match(rate.image.message, /décor derrière le personnage/);
  assert.equal(rate.corps.length, 2);
});

test('un buste arrondi qui flotte est coupé droit et posé sur le bord bas', async () => {
  const largeur = 200, hauteur = 150, data = Buffer.alloc(largeur * hauteur * 4);
  for (const centre of [50, 150]) for (let x = centre - 40; x < centre + 40; x++) {
    const bas = 130 - Math.round(((x - centre) / 40) ** 2 * 10);
    for (let y = 20; y <= bas; y++) data[(y * largeur + x) * 4 + 3] = 255;
  }
  const flottant = await sharp(data, { raw: { width: largeur, height: hauteur, channels: 4 } }).png().toBuffer();
  const pose = await sharp(await poseEnBas(flottant)).raw().toBuffer();
  const opaques = y => Array.from({ length: 100 }, (_, x) => pose[(y * largeur + x) * 4 + 3]).filter(a => a > 128).length;
  assert.ok(opaques(hauteur - 1) >= 76);
  assert.equal(opaques(20), 0);
  assert.deepEqual(await sharp(await poseEnBas(await poseEnBas(flottant))).raw().toBuffer(), pose);
});

test('la relique est dessinée sur fond transparent, et un dessin raté ou refusé ne bloque pas le personnage', async () => {
  const directives = parseDirectives(md('- **Contributions** : personnages'));
  const dessin = (await portrait('#ff00ff')).toString('base64');
  const essaie = async (decision, b64 = dessin) => {
    const corps = [];
    const image = await dessineRelique({ personnage: { treasure: 'Slip doré', treasureDescription: 'Tissé d’or.' }, cle: 'k', directives, fetchImpl: async (url, { body }) => {
      corps.push(JSON.parse(body));
      return Response.json(url.endsWith('/images') ? { data: [{ b64_json: b64 }] }
        : { choices: [{ message: { content: JSON.stringify({ decision, reason: 'ok TRUE-WITNESS-OK' }) } }] });
    } });
    return { image, corps };
  };
  const { image, corps } = await essaie('approve');
  assert.match(corps[0].prompt, /Slip doré\. Tissé d’or\./);
  assert.doesNotMatch(corps[1].messages[0].content, /deux fois le même personnage/);
  const meta = await sharp(Buffer.from(image, 'base64')).metadata();
  assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [512, 512, true]);
  assert.equal((await essaie('reject')).image, null);
  assert.equal((await essaie('approve', 'AAAA')).image, null);
  assert.equal(await dessineRelique({ personnage: {}, cle: 'k', directives, fetchImpl: () => assert.fail() }), null);
});

test('les conseils au contributeur sont lus, bornés et séparés des règles envoyées à l’IA', () => {
  const directives = parseDirectives(`${md('')}\n## Conseils au contributeur\n\n1. Décris son **apparence**\n2. Donne sa force\n${Array(12).fill('- encore').join('\n')}\n`);
  assert.deepEqual(directives.conseils.slice(0, 2), ['Décris son apparence', 'Donne sa force']);
  assert.equal(directives.conseils.length, 10);
  assert.deepEqual(parseDirectives(md('')).conseils, []);
  assert.doesNotMatch(formateDirectives(directives), /Donne sa force/);
});

test('« Réactions au survol » autorise :hover dans la consigne de génération et l’audit', () => {
  const avec = parseDirectives(md('- **Réactions au survol** : oui'));
  assert.equal(avec.survol, true);
  assert.match(consigneFragment(avec), /en CSS avec :hover/);
  assert.doesNotMatch(consigneFragment(avec), /ne capte pas les interactions/);
  assert.match(formateDirectives(avec), /Réactions au survol : acceptées/);
  const sans = parseDirectives(md(''));
  assert.equal(sans.survol, false);
  assert.match(consigneFragment(sans), /ne capte pas les interactions/);
  assert.doesNotMatch(formateDirectives(sans), /Réactions au survol/);
});

test('« Réactions au personnage » explique la présence à la génération et à l’audit, seulement si le projet l’active', () => {
  const avec = parseDirectives(md('- **JavaScript** : non\n- **Réactions au personnage** : oui'));
  assert.equal(avec.javascript, false);
  assert.match(consigneFragment(avec), /data-presence[\s\S]*data-perso/);
  assert.match(formateDirectives(avec), /Réactions au personnage : acceptées/);
  const sans = parseDirectives(md(''));
  assert.doesNotMatch(consigneFragment(sans), /data-presence|data-perso/);
  assert.doesNotMatch(formateDirectives(sans), /Réactions au personnage/);
});

test('un personnage connu devient une parodie adulte, sans tenue de bain si l’original est un enfant', async () => {
  const directives = parseDirectives(md('- **Contributions** : personnages'));
  const reponse = avis => async () => Response.json({ choices: [{ message: { content: JSON.stringify(avis) } }] });
  const adapte = avis => adaptePersonnage({ intention: 'demande', cle: 'k', fetchImpl: reponse(avis) });
  assert.deepEqual(await adapte({ connu: true, enfant: true, sexuel: false, intention: 'Garance, 38 ans, chasseuse' }),
    { enfant: true, sexuel: false, intention: 'Garance, 38 ans, chasseuse' });
  assert.equal((await adapte({ connu: false, enfant: false, sexuel: true, intention: '' })).intention, 'demande');
  await assert.rejects(adapte({ connu: true, enfant: true, sexuel: false, intention: '' }));
  await assert.rejects(adapte({ intention: 'x' }));
  for (const dePhoto of [false, true]) {
    const consigne = consigneImage({ intention: 'x', directives, amical: true, dePhoto });
    assert.match(consigne, /tenue d’hiver/);
    assert.doesNotMatch(consigne, /maillot|peignoir/);
  }
});
