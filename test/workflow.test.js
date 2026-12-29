import test from 'node:test';
import assert from 'node:assert/strict';
import { ouvreEtFusionne, cheminContribution } from '../src/workflow.js';

const verdictVert = {
  decision: 'approved',
  lane: 'green',
  cost: { chargedUnits: 1 },
  blockers: [],
  issues: [],
};

const verdictEscalade = {
  decision: 'approved',
  lane: 'review',
  cost: { chargedUnits: 9 },
  blockers: ['texte ambigu'],
  issues: [],
};

const shaBase = 'a'.repeat(40);
const shaCommit = 'b'.repeat(40);
const cheminCase = 'contributions/12,7.json';
const projet = {
  repo: 'trigorstudio/publictest_true',
  cheminPermis: (chemin) => chemin.startsWith('contributions/'),
  fusionAuto: true,
};

function fauxGitHub({
  caseOccupee = false, fichiers = [{ filename: cheminCase, status: 'added' }],
  shaPR = shaCommit, shaParent = shaBase, statutDiff = 200, statutFusion = 200,
  contenus = new Map(), statutAlerte = 201,
} = {}) {
  const journal = [];
  let corpsFusion;
  const alertes = [];
  const fetchImpl = async (url, options = {}) => {
    const chemin = url.replace('https://api.github.com', '');
    journal.push(`${options.method || 'GET'} ${chemin}`);
    const repond = (corps, status = 200) => ({
      ok: status < 400,
      status,
      text: async () => JSON.stringify(corps),
    });

    if (chemin === '/repos/trigorstudio/publictest_true') return repond({ default_branch: 'main' });
    if (chemin === '/repos/trigorstudio/publictest_true/git/ref/heads/main') {
      return repond({ object: { sha: shaBase } });
    }
    if (chemin.endsWith('/git/refs') && options.method === 'POST') return repond({ ref: 'refs/heads/x' }, 201);
    if (chemin.includes('/contents/') && !options.method) {
      const fichier = chemin.split('/contents/')[1];
      if (contenus.has(fichier)) return repond(contenus.get(fichier));
      if (caseOccupee) return repond({ sha: 'sha-deja-la' });
      return repond({ message: 'Not Found' }, 404);
    }
    if (chemin.includes('/contents/') && options.method === 'PUT') {
      return repond({ commit: { sha: shaCommit, parents: [{ sha: shaParent }] } }, 201);
    }
    if (chemin.endsWith('/pulls') && options.method === 'POST') {
      const { head, base } = JSON.parse(options.body);
      return repond({
        number: 42, html_url: 'https://github.com/trigorstudio/publictest_true/pull/42',
        head: { ref: head, sha: shaPR }, base: { ref: base, sha: shaBase },
      }, 201);
    }
    if (chemin.endsWith(`/compare/${shaBase}...${shaCommit}`)) return repond({ files: fichiers }, statutDiff);
    if (chemin.endsWith('/merge') && options.method === 'PUT') {
      corpsFusion = JSON.parse(options.body);
      return repond({ merged: statutFusion === 200 }, statutFusion);
    }
    if (chemin.endsWith('/issues/42/comments') && options.method === 'POST') {
      alertes.push(JSON.parse(options.body).body);
      return repond({}, statutAlerte);
    }
    return repond({ message: `route inattendue ${chemin}` }, 500);
  };
  return { fetchImpl, journal, corpsFusion: () => corpsFusion, alertes };
}

const contribution = {
  cell: { x: 12, y: 7 },
  type: 'ile',
  variant: 'palmier',
  note: 'Un mot sur l’intention.',
  author: 'testeur',
  files: [{ path: cheminCase, content: '{}' }],
};

test('le chemin de contribution suit contributions/<x>,<y>.json', () => {
  assert.equal(cheminContribution({ x: 3, y: 4 }), 'contributions/3,4.json');
  assert.throws(() => cheminContribution({ x: 'a', y: 4 }));
});

test('une contribution approuvée en voie verte passe par une PR puis est fusionnée', async () => {
  const { fetchImpl, journal, corpsFusion } = fauxGitHub();
  const resultat = await ouvreEtFusionne({
    ...projet, contribution, verdict: verdictVert,
    token: 'jeton-de-test', fetchImpl,
  });
  assert.equal(resultat.fusionnee, true);
  assert.equal(resultat.fichier, 'contributions/12,7.json');
  assert.equal(resultat.pullRequest.numero, 42);
  // la PR est créée avant la fusion, et la branche de base n'est jamais écrite directement
  const etapes = journal.filter((l) => l.includes('/pulls') || l.includes('/compare'));
  assert.match(etapes[0], /POST .*\/pulls$/);
  assert.equal(etapes[1], `GET /repos/trigorstudio/publictest_true/compare/${shaBase}...${shaCommit}`);
  assert.match(etapes[2], /PUT .*\/pulls\/42\/merge$/);
  assert.equal(corpsFusion().sha, shaCommit);
  assert.equal(journal.some((l) => /PUT .*git\/refs\/heads\/main/.test(l)), false, 'jamais de commit direct sur main');
});

test('une contribution en escalade ouvre la PR sans la fusionner', async () => {
  const { fetchImpl, journal } = fauxGitHub();
  const resultat = await ouvreEtFusionne({
    ...projet, contribution, verdict: verdictEscalade,
    token: 'jeton-de-test', fetchImpl,
  });
  assert.equal(resultat.fusionnee, false);
  assert.match(resultat.motif, /relecture humaine/);
  assert.equal(journal.some((l) => l.includes('/merge')), false);
});

test('le créateur est mentionné quand la PR attend sa relecture, jamais quand elle est fusionnée', async () => {
  const lance = async (verdict, options) => {
    const github = fauxGitHub(options);
    const resultat = await ouvreEtFusionne({ ...projet, contribution, verdict, token: 'jeton-de-test', fetchImpl: github.fetchImpl });
    return { ...resultat, alertes: github.alertes };
  };
  assert.deepEqual((await lance(verdictVert)).alertes, []);
  assert.match((await lance(verdictEscalade)).alertes[0], /^@trigorstudio, /);
  assert.equal((await lance(verdictVert, { statutFusion: 409 })).alertes.length, 1);
  assert.equal((await lance(verdictEscalade, { statutAlerte: 403 })).pullRequest.numero, 42, 'une alerte refusée ne perd pas la contribution');
});

test('un fichier déjà présent est refusé : on ajoute, on ne supprime pas', async () => {
  const { fetchImpl } = fauxGitHub({ caseOccupee: true });
  await assert.rejects(
    () => ouvreEtFusionne({
      ...projet, contribution, verdict: verdictVert,
      token: 'jeton-de-test', fetchImpl,
    }),
    /existe déjà/,
  );
});

test('un lien inverse existant ne peut pas être écrasé et empêche la création de la branche', async () => {
  const { fetchImpl, journal } = fauxGitHub({ contenus: new Map([
    [`contributions?ref=${shaBase}`, [{ name: 'ancien.html', type: 'file' }]],
    [`contributions/replaced-by/ancien.json?ref=${shaBase}`, { sha: shaCommit }],
  ]) });
  await assert.rejects(() => ouvreEtFusionne({
    ...projet,
    contribution: {
      ...contribution,
      manifest: { supersedes: ['ancien'] },
      files: [
        { path: 'contributions/nouveau.html', content: '<div></div>' },
        { path: 'contributions/nouveau.json', content: '{"supersedes":["ancien"]}' },
      ],
    },
    verdict: verdictVert, token: 'jeton-de-test', fetchImpl,
  }), /replaced-by\/ancien.json existe déjà/);
  assert.equal(journal.some((ligne) => ligne.startsWith('POST') || ligne.startsWith('PUT')), false);
});

test('une contribution ne peut pas écrire directement dans le registre des liens inverses', async (t) => {
  const fetchImpl = t.mock.fn();
  await assert.rejects(() => ouvreEtFusionne({
    ...projet,
    contribution: { ...contribution, files: [{ path: 'contributions/replaced-by/ancien.json', content: '{}' }] },
    verdict: verdictVert, token: 'jeton-de-test', fetchImpl,
  }), /Fichiers non autorisés/);
  assert.equal(fetchImpl.mock.callCount(), 0);
});

test('sans jeton, on refuse de tenter quoi que ce soit', async () => {
  await assert.rejects(
    () => ouvreEtFusionne({ repo: 'a/b', contribution, verdict: verdictVert, token: '' }),
    /Jeton GitHub absent/,
  );
});

test('la publication refuse un fichier protégé même si le filtre du projet l’autorise', async (t) => {
  const fetchImpl = t.mock.fn();
  await assert.rejects(() => ouvreEtFusionne({
    ...projet,
    cheminPermis: () => true,
    contribution: { ...contribution, files: [{ path: 'contributions/package.json', content: '{}' }] },
    verdict: verdictVert,
    token: 'jeton-de-test',
    fetchImpl,
  }), /TRUE interdit de modifier les fichiers protégés/);
  assert.equal(fetchImpl.mock.callCount(), 0);
});

for (const [scenario, options] of [
  ['un fichier hors projet', { fichiers: [{ filename: 'README.md', status: 'added' }] }],
  ['un autre fichier dans le projet', { fichiers: [{ filename: 'contributions/autre.json', status: 'added' }] }],
  ['un renommage', { fichiers: [{ filename: cheminCase, status: 'renamed', previous_filename: 'README.md' }] }],
  ['une liste incomplète', { fichiers: [] }],
  ['un diff inaccessible', { statutDiff: 403 }],
  ['une tête de PR différente', { shaPR: 'c'.repeat(40) }],
]) {
  test(`${scenario} laisse la PR ouverte sans tentative de fusion`, async () => {
    const { fetchImpl, journal } = fauxGitHub(options);
    const resultat = await ouvreEtFusionne({
      ...projet, contribution, verdict: verdictVert, token: 'jeton-de-test', fetchImpl,
    });
    assert.equal(resultat.pullRequest.numero, 42);
    assert.equal(resultat.fusionnee, false);
    assert.ok(resultat.motif);
    assert.equal(journal.some((ligne) => ligne.endsWith('/merge')), false);
  });
}

test('une avance concurrente pendant l’écriture empêche même la création de la PR', async () => {
  const { fetchImpl, journal } = fauxGitHub({ shaParent: 'c'.repeat(40) });
  await assert.rejects(() => ouvreEtFusionne({
    ...projet, contribution, verdict: verdictVert, token: 'jeton-de-test', fetchImpl,
  }), /sommet de la branche a changé/);
  assert.equal(journal.some((ligne) => ligne.endsWith('/pulls')), false);
});

test('un changement de tête au moment de fusionner n’est pas suivi d’une nouvelle tentative', async () => {
  const { fetchImpl, journal, corpsFusion } = fauxGitHub({ statutFusion: 409 });
  const resultat = await ouvreEtFusionne({
    ...projet, contribution, verdict: verdictVert, token: 'jeton-de-test', fetchImpl,
  });
  assert.equal(resultat.fusionnee, false);
  assert.match(resultat.motif, /409/);
  assert.equal(corpsFusion().sha, shaCommit);
  assert.equal(journal.filter((ligne) => ligne.endsWith('/merge')).length, 1);
});