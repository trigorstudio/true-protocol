import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../public/mesure.js', import.meta.url), 'utf8');

function charge(adresse, { cadre = false } = {}) {
  const scripts = [];
  const window = {};
  window.top = cadre ? {} : window;
  vm.runInNewContext(code, {
    window, URL, URLSearchParams, location: new URL(adresse),
    document: { createElement: () => ({}), head: { append: script => scripts.push(script.src) } },
  });
  return { scripts, window };
}

test('la mesure compte la page et la fenêtre TRUE sans envoyer les paramètres de l’adresse', () => {
  const site = 'https://true-protocol.vercel.app';
  const { scripts, window } = charge(`${site}/connect.html?repo=a/b&ctx=secret`);
  assert.deepEqual(scripts, ['/_vercel/insights/script.js']);
  const [nom, filtre] = window.vaq[0];
  assert.equal(nom, 'beforeSend');
  assert.equal(filtre({ type: 'pageview', url: `${site}/connect.html?repo=a/b&ctx=secret#x` }).url, `${site}/connect.html`);
});

test('ni les retours de connexion, ni les aperçus intégrés, ni les copies locales ne sont mesurés', () => {
  const site = 'https://true-protocol.vercel.app';
  assert.deepEqual(charge(`${site}/connect.html?code=abc`).scripts, []);
  assert.deepEqual(charge(`${site}/github/callback?state=x`).scripts, []);
  assert.deepEqual(charge(`${site}/connect.html?demo=1`, { cadre: true }).scripts, []);
  assert.deepEqual(charge('http://localhost:4180/').scripts, []);
});
