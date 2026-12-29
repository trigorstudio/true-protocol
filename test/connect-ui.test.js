import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parseDirectives } from '../src/directives.js';
import { chooseLanguage, initSiteLanguage } from '../public/site-i18n.js';
import { languages, translations } from '../public/site-translations.js';

const connectEmbed = readFileSync(new URL('../public/connect.js', import.meta.url), 'utf8');
const connectPage = readFileSync(new URL('../public/connect.html', import.meta.url), 'utf8');
const connectPageScript = readFileSync(new URL('../public/connect-page.js', import.meta.url), 'utf8');
const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const configuratorScript = readFileSync(new URL('../public/true-configurator.js', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

test('le snippet embarqué ouvre une fenêtre TRUE au lieu de saisir la clé sur le site hôte', () => {
  assert.match(connectEmbed, /window\.open/);
  assert.match(connectEmbed, /connect\.html\?\$\{params\}/);
  assert.match(connectEmbed, /getAttribute\('project'\)/);
  assert.equal(connectEmbed.includes('password'), false);
  assert.equal(connectEmbed.includes('x-openrouter-key'), false);
});

test('le bouton embarqué reprend le même logo vectoriel que le site', () => {
  const logo = readFileSync(new URL('../public/logo.svg', import.meta.url), 'utf8');
  const path = logo.match(/<path d="([^"]+)"/)?.[1];
  assert.ok(path);
  assert.ok(connectEmbed.includes(`path.setAttribute('d', '${path}')`));
  assert.ok(connectPage.includes(`<path id="connect-logo-mark" d="${path}"/>`));
  assert.match(connectEmbed, /logo\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(connectEmbed, /button\.append\(createLogo\(\), this\.labelElement\)/);
  assert.match(connectEmbed, /'Contribuer avec TRUE Protocol'/);
  assert.match(home, /<img src="\/logo\.svg"[^>]*alt=""/);
  for (const page of [home, connectPage]) {
    assert.match(page, /<link rel="icon" type="image\/svg\+xml" href="\/logo\.svg">/);
  }
});

test('la fenêtre connect hébergée est compacte, sans texte inutile, avec directives, clé et bouton Contribuer', () => {
  assert.match(connectEmbed, /width=500,height=360/);
  assert.match(connectPage, /<h1><svg[^>]*aria-hidden="true"><path id="connect-logo-mark"[^>]*\/><\/svg><span id="connect-heading">Contribuer avec TRUE Protocol<\/span><\/h1>/);
  assert.equal(/Cette fenêtre est hébergée par TRUE/.test(connectPage), false, 'pas de paragraphe explicatif inutile');
  assert.equal(/<label[^>]*for="prompt"/.test(connectPage), false, 'pas de libellé Ce que vous voulez construire');
  assert.match(connectPage, /id="directives-zone"/);
  assert.match(connectPage, /id="directives-toggle"/);
  assert.match(connectPage, /id="prompt"/);
  assert.match(connectPage, /id="prompt" aria-label="Prompt du contributeur" placeholder="Prompt du contributeur"/);
  assert.match(connectPage, /id="work"[^>]*><svg[^>]*fill="currentColor" aria-hidden="true"><use href="#connect-logo-mark"\/><\/svg><span id="work-label">Contribuer<\/span><\/button>/);
  assert.match(styles, /\.work-button\s*\{[^}]*\bcolor: #ffffff;/);
  assert.match(connectPageScript, /Connexion avec OpenRouter/);
  assert.match(connectPageScript, /authUrl\.searchParams\.set\('limit', '10'\)/);
  assert.match(connectPageScript, /'key_label', 'TRUE protocol'/);
  assert.equal(/save\.textContent = 'Secure'/.test(connectPageScript), false, 'pas de bouton Secure');
  assert.match(connectPageScript, /options\.hidden = !input\.value\.trim\(\)/);
  assert.match(connectPageScript, /Clé OpenRouter sécurisée/);
  assert.match(connectPageScript, /Cliquer pour modifier la clé/);
});

test('la home expose l’installation et la présentation du protocole', () => {
  assert.match(home, /<p class="eyebrow" data-i18n="tagline">Vos utilisateurs sont des contributeurs<\/p>/);
  assert.match(home, /<header class="hero-topbar">\s*<p class="eyebrow"[^>]*>/);
  assert.match(home, /<h1>\s*<span class="hero-title-brand title-true"><img src="\/logo\.svg"[^>]*alt="">TRUE protocol:<\/span>\s*<span class="hero-title-expansion" lang="en">Transparent Review User Evaluation<\/span>\s*<\/h1>/);
  assert.match(home, /Ajoutez ce module à votre projet/);
  assert.match(home, /<true-connect demo="true"><\/true-connect>/);
  assert.match(home, /<div class="widget-trigger">\s*<div class="arrow-note">[^\n]*Ajoutez ce module à votre projet<\/span><\/div>\s*<true-connect demo="true"><\/true-connect>\s*<\/div>\s*<svg class="widget-preview-arrow"[^>]* aria-hidden="true">[\s\S]*?<\/svg>\s*<iframe class="widget-preview" src="\/connect\.html\?demo=1&amp;leger=1"[^>]* sandbox="allow-scripts" inert><\/iframe>/);
  assert.equal(/publictest_true/.test(home), false, 'la home ne doit pas exposer le dépôt de test dans le widget');
  assert.match(home, /id="open-true-config"[^>]*>\s*<span class="site-brand-label"><img src="\/logo\.svg"[^>]*alt=""><span[^>]*>Installez TRUE Protocol sur un projet déjà existant<\/span><\/span>\s*<\/button>/);
  assert.match(home, /<div class="footer-brand">\s*<strong class="site-brand-label"><img src="\/logo\.svg"[^>]*alt=""><span><span class="title-true">TRUE<\/span> protocol<\/span><\/strong>/);
  assert.match(home, /id="true-config-modal"/);
  assert.match(home, /github-icon/);
  assert.equal(/Essayer la démo/.test(home), false);
  assert.equal(/Preview intégration/.test(home), false);
  assert.equal(/Le bouton TRUE pour votre projet/.test(home), false);
  assert.doesNotMatch(home, /Comment ça marche|comment-ca-marche/);
});

test('le sélecteur de langue est entre le thème et GitHub et les catalogues couvrent toutes les langues', () => {
  const header = home.match(/<header class="hero-topbar">([\s\S]+?)<\/header>/)[1];
  assert.match(home, /<html lang="fr" data-theme="dark">/);
  assert.match(header, /id="theme-toggle" aria-pressed="false"[\s\S]*?<\/button>\s*<div class="language-picker"[\s\S]*?id="site-language"[^>]*aria-haspopup="listbox" aria-controls="language-options" aria-expanded="false"[\s\S]*?<\/div>\s*<a class="button github-link"/);
  assert.match(header, /id="language-flag" src="\/flags\/fr\.svg" alt=""[^>]*><span id="language-value" lang="fr">Français<\/span>/);
  assert.match(header, /id="language-options" role="listbox"[^>]* hidden>/);
  const options = [...header.matchAll(/role="option" data-lang="([a-z]+)" lang="\1" aria-selected="(true|false)" tabindex="-1"><img src="\/flags\/([a-z]+)\.svg" alt=""[^>]*><span>([^<]+)<\/span>/g)];
  assert.deepEqual(options.map(match => match[1]), languages);
  assert.deepEqual(options.map(match => match.slice(2)), [
    ['true', 'fr', 'Français'], ['false', 'gb', 'English'], ['false', 'es', 'Español'],
    ['false', 'de', 'Deutsch'], ['false', 'pt', 'Português'], ['false', 'jp', '日本語'],
  ]);
  for (const [, , , flag] of options) {
    assert.match(readFileSync(new URL(`../public/flags/${flag}.svg`, import.meta.url), 'utf8'), /^<svg\b/);
  }
  assert.equal(languages.length, 6);
  const previewContext = { window: {} };
  runInNewContext(readFileSync(new URL('../public/preview-translations.js', import.meta.url), 'utf8'), previewContext);
  const previewTranslations = previewContext.window.TruePreviewTranslations;
  const keys = [...home.matchAll(/data-i18n(?:-[a-z]+)?="(\w+)"/g)].map(match => match[1]);
  keys.push('widgetButton');
  for (const key of new Set(keys)) {
    assert.equal(translations[key]?.length, languages.length - 1, key);
    assert.ok(translations[key].every(value => typeof value === 'string' && value.trim()), key);
  }
  const previewKeys = ['heading', 'loading', 'repo', 'key', 'or', 'signIn', 'remember', 'prompt',
    'preview', 'history', 'contribute', 'viewPreview', 'directive', 'secured', 'editKey', 'forget', 'forgotten', 'invalidKey',
    'keyNeeded', 'browserSaved', 'sessionSaved', 'demoNotice', 'clearHistory', 'close', 'emptyHistory',
    'confidence', 'noConfidence', 'guidanceTitle', 'guidanceTip'];
  for (const lang of languages.slice(1)) {
    const preview = previewTranslations[lang];
    assert.deepEqual(preview.heading, translations.widgetButton[languages.indexOf(lang) - 1]);
    assert.ok(previewKeys.every(key => preview[key]?.trim()), lang);
    assert.equal(preview.ideas.length, 6);
    assert.ok(preview.ideas.every(idea => idea.trim()), lang);
  }
  assert.deepEqual(languages.slice(1).map(lang => previewTranslations[lang].directive),
    ['Your guideline:', 'Tu directiva:', 'Deine Richtlinie:', 'Sua diretriz:', 'あなたのガイドライン：']);
});

test('le changement de langue applique les traductions, conserve le formatage et synchronise la démo', async () => {
  const node = (key, children = [], attrs = {}) => ({
    dataset: { i18n: key },
    childNodes: children,
    children: children.filter(n => typeof n !== 'string'),
    getAttribute: attr => attrs[attr],
    setAttribute(attr, value) { attrs[attr] = value; },
    replaceChildren(...parts) { this.childNodes = parts; },
    get textContent() { return this.childNodes.map(part => part.textContent ?? part).join(''); },
    set textContent(value) { this.childNodes = [value]; },
  });
  let focused;
  function addEventListener(name, handler) { this[name] = handler; }
  const interactive = (element = node(null)) => Object.assign(element, {
    addEventListener, focus() { focused = this; },
  });
  const select = interactive();
  const flag = node(null);
  const languageValue = node(null);
  const options = Object.fromEntries([...home.matchAll(/data-lang="([a-z]+)"[^>]*><img src="([^"]+)"[^>]*><span>([^<]+)<\/span>/g)].map(([, lang, src, label]) => {
    const option = interactive();
    option.dataset.lang = lang;
    option.querySelector = selector => selector === 'img' ? node(null, [], { src }) : node(null, [label]);
    return [lang, option];
  }));
  const list = Object.assign(interactive(), { hidden: true, querySelectorAll: () => Object.values(options) });
  const picker = Object.assign(interactive(), { contains: target => [select, list, ...Object.values(options)].includes(target) });
  const themeToggle = interactive();
  const setup = node('setup2', ['Dans ', node(null, ['Only select repositories']), ', cochez votre dépôt (ex. Preview Sandbox 2D).']);
  const title = node('pageTitle', ['TRUE protocol — Évaluation transparente des contributions']);
  const [, expansionAttrs, expansionText] = home.match(/<span class="hero-title-expansion"([^>]*)>([^<]+)<\/span>/);
  const expansion = node(expansionAttrs.match(/ data-i18n="([^"]+)"/)?.[1], [expansionText]);
  const translatableNodes = [title, setup, expansion].filter(element => element.dataset.i18n);
  const frame = node(null, [], { src: '/connect.html?demo=1', title: 'Aperçu', 'data-i18n-title': 'previewTitle' });
  const cover = node(null, [], { alt: 'Un chat dans le jardin', 'data-i18n-alt': 'demoSandboxCover' });
  const widget = node(null);
  const doc = {
    getElementById: id => ({
      'theme-toggle': themeToggle, 'site-language': select, 'language-picker': picker,
      'language-options': list, 'language-flag': flag, 'language-value': languageValue,
    })[id],
    addEventListener,
    querySelector: selector => selector === '.widget-preview' ? frame : widget,
    querySelectorAll: selector => ({ '[data-i18n]': translatableNodes, '[data-i18n-title]': [frame], '[data-i18n-alt]': [cover] })[selector] || [],
    documentElement: node(null),
  };
  const saved = new Map([['true-site-language', 'de']]);
  const url = new URL('https://example.com/?lang=en&keep=yes#section');
  const browser = {
    location: { href: url.href },
    localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
    history: { replaceState(_state, _title, value) { browser.location.href = value.href; } },
  };
  assert.equal(chooseLanguage(null, null), 'fr');
  assert.equal(chooseLanguage('xx', 'de'), 'de');
  assert.equal(chooseLanguage('constructor', 'xx'), 'fr');
  initSiteLanguage(doc, browser);
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(themeToggle.getAttribute('aria-pressed'), 'false');
  assert.equal(doc.documentElement.lang, 'en');
  assert.match(title.textContent, /Transparent Review User Evaluation/);
  assert.equal(frame.getAttribute('title'), 'Contribution window preview');
  assert.equal(cover.getAttribute('alt'), translations.demoSandboxCover[0]);
  assert.equal(frame.getAttribute('src'), '/connect.html?demo=1&lang=en&leger=1');
  assert.equal(widget.getAttribute('label'), 'Contribute with TRUE Protocol');
  assert.equal(saved.get('true-site-language'), 'en');
  assert.equal(flag.getAttribute('src'), '/flags/gb.svg');
  assert.equal(languageValue.textContent, 'English');
  assert.equal(list.hidden, true);
  const key = (target, key) => target.keydown({ key, preventDefault() {} });
  key(select, 'ArrowDown');
  assert.equal(select.getAttribute('aria-expanded'), 'true');
  assert.equal(focused, options.en);
  key(list, 'ArrowDown');
  assert.equal(focused, options.es);
  key(list, 'Escape');
  assert.equal(list.hidden, true);
  assert.equal(focused, select);
  assert.equal(doc.documentElement.lang, 'en');
  select.click();
  doc.pointerdown({ target: doc.documentElement });
  assert.equal(list.hidden, true);
  select.click();
  key(list, 'End');
  key(list, 'Enter');
  assert.equal(list.hidden, true);
  assert.equal(focused, select);
  assert.equal(flag.getAttribute('src'), '/flags/jp.svg');
  assert.equal(options.ja.getAttribute('aria-selected'), 'true');
  assert.equal(options.en.getAttribute('aria-selected'), 'false');
  assert.equal(setup.textContent, 'Only select repositories で自分のリポジトリ（例：Preview Sandbox 2D）を選びます。');
  assert.equal(setup.childNodes[1], setup.children[0], 'le contenu balisé est conservé');
  assert.equal(browser.location.href, 'https://example.com/?lang=ja&keep=yes#section');
  assert.equal(saved.get('true-site-language'), 'ja');
  select.click();
  options.fr.click();
  assert.equal(setup.textContent, 'Dans Only select repositories, cochez votre dépôt (ex. Preview Sandbox 2D).');
  assert.equal(frame.getAttribute('title'), 'Aperçu');
  assert.equal(cover.getAttribute('alt'), 'Un chat dans le jardin');
  assert.equal(frame.getAttribute('src'), '/connect.html?demo=1&leger=1');
  assert.equal(widget.getAttribute('label'), 'Contribuer avec TRUE Protocol');
  for (const lang of languages) {
    select.click();
    options[lang].click();
    assert.equal(doc.documentElement.lang, lang);
    assert.equal(cover.getAttribute('alt'), translations.demoSandboxCover[languages.indexOf(lang) - 1] ?? 'Un chat dans le jardin');
    assert.equal(expansion.textContent, 'Transparent Review User Evaluation', lang);
  }
  themeToggle.click();
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
  assert.equal(themeToggle.getAttribute('aria-pressed'), 'true');
  assert.equal(saved.get('true-site-theme'), 'light');
  assert.equal(frame.getAttribute('src'), '/connect.html?demo=1&lang=ja&theme=light&leger=1');
  assert.equal(widget.getAttribute('data-theme'), 'light');
  initSiteLanguage(doc, browser);
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
  select.click();
  options.fr.click();
  assert.equal(frame.getAttribute('src'), '/connect.html?demo=1&theme=light&leger=1');
  themeToggle.click();
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
  assert.equal(saved.get('true-site-theme'), 'dark');
  assert.equal(frame.getAttribute('src'), '/connect.html?demo=1&leger=1');
  saved.set('true-site-theme', 'invalid');
  initSiteLanguage(doc, browser);
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
});

test('la home présente le fonctionnement avant le bouton de configuration', () => {
  const page = home.split('</main>')[0];
  assert.match(page, /<\/iframe>\s*<\/div>\s*<p class="muted widget-explanation"[^>]*>Ce bouton ouvre une fenêtre TRUE Protocol[\s\S]*?<section class="pipeline-diagram" aria-labelledby="pipeline-title">\s*<h3 id="pipeline-title"[^>]*>TRUE Protocol ajoute 3 FILTRES de vérification<\/h3>\s*<pre>[\s\S]*?<\/pre>\s*<\/section>[\s\S]*?<button[^>]*id="open-true-config"/);
  assert.match(home, /<p class="muted widget-explanation"[^>]*>Ce bouton ouvre une fenêtre TRUE Protocol qui permettra à l'utilisateur de contribuer à votre projet avec son compte OpenRouter\.<\/p>/);
  assert.doesNotMatch(home, /Le site qui intègre le bouton TRUE Protocol n'a jamais accès aux clés OpenRouter des contributeurs\./);
  assert.match(page, /respectent un code de conduite du fichier true\.md à la racine de votre projet\.<\/p>\s*<div class="project-actions">\s*<button[^>]*id="open-new-project"[\s\S]*?<img src="\/logo\.svg"[\s\S]*?<\/button>\s*<span class="project-or" data-i18n="projectOr">ou<\/span>\s*<button[^>]*id="open-true-config"/);
  assert.doesNotMatch(page, /id="snippet"|Activer TRUE sur votre projet/);
});

test('la hauteur de l’aperçu suit uniquement les mesures valides de son iframe sandboxée', () => {
  let listener;
  const heights = [];
  const preview = {
    contentWindow: {},
    style: { setProperty: (name, value) => heights.push([name, value]) },
  };
  const script = readFileSync(new URL('../public/apercu-accueil.js', import.meta.url), 'utf8');
  runInNewContext(script, {
    document: {
      querySelector: (selector) => selector === '.widget-preview' ? preview : null,
      querySelectorAll: () => [],
    },
    window: { addEventListener: (type, callback) => { if (type === 'message') listener = callback; } },
  });
  const event = { source: preview.contentWindow, origin: 'null' };
  const data = { type: 'true:demo-height', height: 258 };
  listener({ ...event, data });
  listener({ ...event, data: { ...data, height: 362 } });
  listener({ ...event, data: null });
  listener({ ...event, data: { ...data, height: 0 } });
  listener({ ...event, data: { ...data, height: '300' } });
  listener({ ...event, data: { ...data, type: 'true:merged' } });
  listener({ ...event, data, source: {} });
  listener({ ...event, data, origin: 'https://true-protocol.vercel.app' });
  assert.deepEqual(heights, [['--widget-preview-height', '258px'], ['--widget-preview-height', '362px']]);
});

test('le configurateur présente un champ facultatif, la case de l’appli, les règles, le lien GitHub et trois étapes', () => {
  const modal = home.match(/<dialog[^>]*id="true-config-modal"[^>]*>([\s\S]*?)<\/dialog>/)?.[1];
  assert.deepEqual([...modal.matchAll(/<(input|textarea)\b([^>]*)>/g)].map(match => match[1]), Array(8).fill('input'));
  assert.match(modal, /Nature du projet<\/span>\s*<input id="cfg-nature" type="text"[^>]*placeholder="Ex\. [^"]+"/);
  assert.doesNotMatch(modal.match(/<input id="cfg-nature"[^>]*>/)[0], /\brequired\b/);
  assert.match(modal, /id="cfg-install-app" href="\/api\/create-project\?install" data-i18n="installApp">Installer sur GitHub<\/a>\s*<button [^>]*id="cfg-install-save" type="button" hidden[^>]*>[^<]+<\/button>\s*<ol class="setup-steps" id="cfg-setup-steps">/);
  assert.doesNotMatch(modal, /cfg-output|cfg-download|data-copy-target|<pre\b/);
  const regles = id => home.match(new RegExp(`id="${id}">([\\s\\S]*?)</fieldset>`))[1].replace(/(?:cfg-)?rules-flags/g, '');
  assert.equal(regles('cfg-rules'), regles('new-project-rules'), 'l’installation propose les mêmes règles que la création');
  assert.doesNotMatch(configuratorScript, /createObjectURL/);
  const etapes = modal.match(/<ol class="setup-steps"[^>]*>([\s\S]*?)<\/ol>/)?.[1];
  assert.equal([...etapes.matchAll(/<li\b/g)].length, 3);
  assert.match(etapes, /Choisissez votre compte GitHub\./);
  assert.match(etapes, /Only select repositories<\/strong>, cochez votre dépôt \(ex\. Preview Sandbox 2D\)/);
  assert.match(etapes, /Install<\/strong> : TRUE ajoute automatiquement <code>true\.md<\/code>/);
});

test('le configurateur conserve true.md, valide le retour OAuth et envoie le dépôt choisi avec le jeton', async () => {
  const key = 'true_pending_true_md';
  const storage = new Map();
  const calls = [];
  function render(href, responses = []) {
    function element() {
      return {
        hidden: true, value: '', listeners: {},
        addEventListener(name, handler) { this.listeners[name] = handler; },
        replaceChildren(...children) { this.children = children; this.value = children[0]?.value || ''; },
      };
    }
    const ids = new Map([
      'open-true-config', 'footer-install', 'true-config-modal', 'cfg-nature', 'cfg-install-app',
      'cfg-install-repo', 'cfg-install-choice', 'cfg-install-result', 'cfg-existing', 'cfg-listed', 'cfg-install-save',
    ].map(id => [id, element()]));
    const modal = ids.get('true-config-modal');
    modal.showModal = () => { modal.open = true; };
    const link = ids.get('cfg-install-app');
    link.href = 'https://github.com/apps/true-vibe-coding/installations/new';
    const messages = ['pending', 'authorization', 'error', 'unavailable', 'created', 'pr']
      .map(state => Object.assign(element(), { dataset: { state } }));
    const document = {
      getElementById: id => ids.get(id), querySelectorAll: () => messages, createElement: element,
    };
    const window = {
      crypto: { randomUUID: () => 'installation-state' },
      localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
      location: { href, assign(url) { this.href = url; } },
      history: { replaceState(_state, _title, url) { window.location.href = url.href; } },
      async fetch(url, options) { calls.push([url, JSON.parse(options.body)]); return responses.shift(); },
    };
    runInNewContext(configuratorScript, { window, document, URL, TextEncoder });
    return { window, modal, link, messages, get: id => ids.get(id) };
  }

  const click = { preventDefault() {} };
  const home = render('https://true.example/');
  home.get('cfg-listed').checked = true;
  home.get('cfg-nature').value = 'Un bac à sable pour les jeux 2D';
  assert.equal(home.get('footer-install').listeners.click, home.get('open-true-config').listeners.click);
  home.get('footer-install').listeners.click(click);
  assert.equal(home.modal.open, true);
  assert.equal(home.window.location.href, 'https://true.example/');
  home.link.listeners.click(click);
  const installLink = new URL(home.window.location.href);
  assert.equal(installLink.origin, 'https://github.com');
  assert.equal(installLink.searchParams.get('state'), 'installation-state');
  const { content } = JSON.parse(storage.get(key));
  assert.match(parseDirectives(content).nature, /Un bac à sable pour les jeux 2D/);

  const wrong = render('https://true.example/github/callback?code=bad&installation_id=1&state=wrong');
  assert.equal(wrong.messages.find(node => node.dataset.state === 'authorization').hidden, false);
  assert.ok(storage.has(key));
  assert.deepEqual(calls, []);
  const missing = render('https://true.example/github/callback?installation_id=1');
  assert.equal(missing.messages.find(node => node.dataset.state === 'authorization').hidden, false);
  assert.deepEqual(calls, []);

  const callback = render('https://true.example/github/callback?code=good&installation_id=1&state=installation-state&lang=en', [
    Response.json({ ok: true, needsRepoSelection: true, repositories: ['owner/one', 'owner/two'], installToken: 'signed' }),
    Response.json({ ok: true, action: 'created', url: 'https://github.com/owner/two/blob/main/true.md' }),
  ]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(callback.modal.open, true);
  assert.equal(callback.get('cfg-nature').value, 'Un bac à sable pour les jeux 2D');
  assert.equal(callback.window.location.href, 'https://true.example/github/callback?lang=en');
  assert.equal(storage.has(key), false);
  assert.deepEqual(calls[0], ['/api/install-true-md', { code: 'good', installation_id: '1', content }]);
  const picker = callback.get('cfg-install-repo');
  assert.equal(picker.hidden, false);
  callback.get('cfg-install-choice').value = 'owner/two';
  await picker.listeners.submit(click);
  assert.equal(picker.hidden, true);
  assert.deepEqual(calls[1], ['/api/install-true-md', { installToken: 'signed', repo: 'owner/two', content }]);
  assert.equal(callback.get('cfg-install-result').hidden, false);

  storage.set(key, JSON.stringify({ state: 'installation-state', content, nature: '' }));
  const existing = render('https://true.example/github/callback?code=good&installation_id=1&state=installation-state', [
    Response.json({
      ok: true, needsEdit: true, repo: 'owner/one', sha: 'old', installToken: 'edit',
      settings: { pegi: 16, permissivite: 'yolo', liste: true, violence: 'cartoon' },
    }),
    Response.json({ ok: true, action: 'pr', prUrl: 'https://github.com/owner/one/pull/1' }),
  ]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(existing.get('cfg-existing').hidden, false);
  assert.equal(existing.get('cfg-listed').checked, true);
  assert.equal(calls.length, 3, 'rien n’est envoyé avant la validation des réglages');
  await existing.get('cfg-install-save').listeners.click();
  const [, sent] = calls[3];
  assert.equal(sent.installToken, 'edit');
  assert.equal(sent.repo, 'owner/one');
  assert.equal(sent.sha, 'old');
  assert.equal(sent.settings.liste, true);
  assert.equal(existing.messages.find(node => node.dataset.state === 'pr').hidden, false);
});

test('la home présente la vérification et l’audit payé par le contributeur sans carte explicative', () => {
  assert.match(home, /Vos utilisateurs améliorent votre projet, avec leurs propres tokens IA/);
  assert.equal(/Le contributeur paie pour vous l'audit de sécurité de son apport/.test(home), false);
  assert.match(home, /demande → vérification<\/span>&nbsp;<svg class="pipeline-icon pipeline-rejected"/);
  assert.match(home, /vérification → production → vérification → publication \(merge\)<\/span>&nbsp;<svg class="pipeline-icon pipeline-published"[^>]+aria-label="Publication réussie"/);
  assert.ok(translations.pipeline4.every(line => line.endsWith(' (merge)')));
  assert.match(home, /<section class="pipeline-diagram"[^>]*>[\s\S]*?<\/section>\s*<p class="muted pipeline-payment" data-i18n="pipelinePayment">\.\.\.et c'est le contributeur qui paie avec sa clé open router!<\/p>/);
  assert.equal([...home.matchAll(/<svg class="pipeline-icon pipeline-rejected"[^>]+aria-label="Rejet"/g)].length, 3);
  assert.match(home, /Si une des vérifications échoue ou que la production n'arrive pas à accomplir la tâche, <span class="pipeline-rejected"[^>]*>la contribution est rejetée<\/span> et rien n'est publié\./);
  assert.match(home, /<span class="pipeline-verification"[^>]*>TRUE vérifie la demande, la production et le résultat,<\/span>/);
  assert.doesNotMatch(home, /manifesto|Pourquoi les agents IA ont besoin de TRUE Protocol\?/);
  assert.ok(Object.keys(translations).every(key => !/^story(?:Title|[1-4])$/.test(key)));
  assert.doesNotMatch(home, /Gemini Decision|DeepSeek V4\.1 Flash/);
  assert.match(home, /class="hero-topbar"/);
  assert.equal(/leaderboard/.test(home), false);
  assert.equal(/Utilisez TRUE anonymement/.test(home), false);
  assert.equal(/<section class="cards">/.test(home), false);
  assert.match(home, /<footer class="site-footer">/);
  assert.match(home, /data-i18n="footerDescription">Transparent Review User Evaluation — vos utilisateurs sont des contributeurs<\/p>/);
});

test('le pied de page propose GitHub, le configurateur, les démos, l’appli puis la page légale', () => {
  const installation = /<a\b[^>]*href="\/api\/create-project\?install"[^>]*>/;
  const pied = home.match(/<nav class="footer-links"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.match(home, installation);
  assert.match(pied, /^\s*<a href="https:\/\/github\.com\/trigorstudio\/true-protocol">GitHub<\/a>\s*<button id="footer-install" type="button" aria-haspopup="dialog" data-i18n="install">Installer<\/button>\s*<a href="\/demos\/" data-i18n="demos" data-language-link>Démos<\/a>\s*<a href="\/app\/" data-i18n="appTitle" data-language-link>L’appli TRUE<\/a>\s*<a href="\/legal\.html" data-i18n="legalTitle" data-language-link>Mentions légales et confidentialité<\/a>\s*$/);
  assert.equal(translations.install[0], 'Install');
});

test('la galerie propose huit démos statiques, leurs sources et les six langues', () => {
  const demosPage = readFileSync(new URL('../public/demos/index.html', import.meta.url), 'utf8');
  assert.match(demosPage, /href="\/" data-i18n="backHome" data-language-link/);
  const cards = [...demosPage.matchAll(/<article>([\s\S]+?)<\/article>/g)].map(match => match[1]);
  const slugs = ['sandbox-2d', 'dark-fantasy-rpg', 'synth-lab', 'creature', 'immeuble', 'explique-autrement', 'donjon', '5-seconds'];
  assert.equal(cards.length, slugs.length);
  for (const [index, slug] of slugs.entries()) {
    const dir = new URL(`../public/demos/${slug}/`, import.meta.url);
    assert.ok(cards[index].includes(`href="/demos/${slug}/"`));
    assert.ok(cards[index].includes(`href="https://github.com/trigorstudio/true-preview-${slug}"`));
    const cover = cards[index].match(/<img class="demo-cover" src="([^"]+)" width="800" height="450" alt="[^"]+" data-i18n-alt="\w+">/);
    assert.equal(cover?.[1], `/demos/covers/${slug}.webp`);
    assert.equal(readFileSync(new URL(`../public${cover[1]}`, import.meta.url)).toString('ascii', 8, 12), 'WEBP');
    const demo = readFileSync(new URL('index.html', dir), 'utf8');
    assert.ok(demo.includes(`<base href="/demos/${slug}/">`));
    assert.match(demo, /src="\/connect\.js"/);
    assert.match(demo, /class="demo-back"><a class="button" href="\/demos\/"/);
    for (const [, asset] of demo.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) {
      assert.ok(readFileSync(new URL(asset, dir)).length > 0);
    }
    assert.ok(JSON.parse(readFileSync(new URL('data.json', dir), 'utf8')));
  }
  for (const [, key] of demosPage.matchAll(/data-i18n(?:-\w+)?="([^"]+)"/g)) {
    assert.equal(translations[key]?.length, 5, key);
    assert.ok(translations[key].every(Boolean), key);
  }
  assert.deepEqual([...demosPage.matchAll(/role="option" data-lang="([^"]+)"/g)].map(match => match[1]), ['fr', 'en', 'es', 'de', 'pt', 'ja']);
});

test('le pied de page n’a pas de bordure de séparation', () => {
  const footerStyle = styles.match(/\.site-footer\s*\{([^}]+)\}/)?.[1];
  assert.ok(footerStyle);
  assert.doesNotMatch(footerStyle, /\bborder(?:-top)?\s*:/);
  assert.match(styles, /\.hero:has\(\+ \.site-footer\)\s*\{\s*padding-bottom:\s*calc\(var\(--section-gap\) \/ 2\)/);
});

test('la clé OpenRouter survit au rechargement dans la session web de l’utilisateur', () => {
  assert.match(connectPageScript, /sessionStorage\.setItem\(CLE_SESSION/);
  assert.match(connectPageScript, /sessionStorage\.getItem\(CLE_SESSION\)/);
  assert.match(connectPageScript, /const CLE_SESSION = 'true\.openrouter\.session'/);
  assert.match(connectPageScript, /localStorage\.setItem\(CLE_PERSIST/, 'persistance longue seulement en opt-in');
  assert.match(connectPageScript, /Oublier la clé/, 'l’utilisateur doit pouvoir effacer sa clé');
  assert.match(connectPageScript, /Se souvenir de la clé sur ce navigateur/);
  assert.match(connectPageScript, /sk-or-/, 'la clé est validée avant enregistrement');
});

test('la fenêtre de contribution est générique : aucun champ de projet, seulement la clé et le prompt', () => {
  assert.equal(/<input[^>]*id="cell-/.test(connectPage), false, 'aucun champ propre à un projet');
  assert.equal(/<select/.test(connectPage), false, 'aucun menu déroulant');
  assert.match(connectPage, /id="ctx-zone"/, 'le contexte du projet est affiché s’il est fourni');
  assert.match(connectPage, /Prompt du contributeur/);
  assert.match(connectPageScript, /JSON\.stringify\(\{ projectId, protocol: 'TRUE\/0\.1', langue: langueConseils, intention, context: contexte,\s+hostContext: contexteHote\(\), preview, \.\.\.demandeImage\(\), \.\.\.attribution\(\) \}\)/);
  assert.match(connectPageScript, /repoNormalise\.toLowerCase\(\) === repoHistorique \? 'publictest_true' : repoNormalise/);
  assert.match(connectEmbed, /getAttribute\('context'\)/, 'le site hôte passe ses données en paramètre');
});

function renderContext(context, { hostOrigin, lang, onListen, opener, returnZone } = {}) {
  function element(tag) {
    return {
      tag,
      children: [],
      get childElementCount() { return this.children.filter((child) => child.tag).length; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      addEventListener() {},
    };
  }
  const ids = new Map(['repo', 'key-zone', 'prompt', 'work', 'status', 'ctx-zone', 'ctx-state']
    .map((id) => [id, element('div')]));
  const zone = ids.get('ctx-zone');
  Object.defineProperty(zone, 'innerHTML', {
    set() { assert.fail('Le contexte ne doit pas être interprété comme du HTML'); },
  });
  const params = new URLSearchParams({ ctx: JSON.stringify(context) });
  if (hostOrigin) params.set('hostOrigin', hostOrigin);
  if (lang) params.set('lang', lang);
  const search = params.toString();
  runInNewContext(connectPageScript, {
    URL,
    URLSearchParams,
    window: {
      location: { search },
      opener,
      addEventListener: onListen,
      TruePreviewTranslations: { en: { hostContext: 'Context from the project — read-only', hostConcept: 'Selected concept:' } },
      sessionStorage: { getItem: () => null },
      localStorage: { getItem: () => 'sk-or-test-placeholder' },
    },
    document: {
      getElementById: (id) => ids.get(id),
      createElement: element,
      createTextNode: (textContent) => ({ textContent }),
    },
  });
  return returnZone ? { zone, prompt: ids.get('prompt') } : zone;
}

test('les noms et valeurs du contexte hôte restent du texte avec une clé mémorisée', () => {
  const label = '<em>champ</em>';
  const value = '<script>texte</script>';
  const zone = renderContext({
    cell: { name: value, [label]: '<img>', empty: '' },
    [label]: value,
    description: { note: value },
    constructor: 'texte',
    path: '/masqué',
    absent: null,
  });
  assert.equal(zone.hidden, false);
  const [title, chips] = zone.children;
  assert.equal(title.className, 'ctx-title');
  assert.equal(chips.className, 'ctx-chips');
  const rows = chips.children.map(({ tag, children: [heading, text] }) => {
    assert.equal(tag, 'span');
    assert.equal(heading.tag, 'b');
    assert.equal(text.tag, undefined);
    return [heading.textContent, text.textContent];
  });
  assert.deepEqual(rows, [
    ['nom', ` ${value}`],
    [label, ' <img>'],
    [label, ` ${value}`],
    ['description', ` ${JSON.stringify({ note: value })}`],
    ['constructor', ' texte'],
  ]);
});

test('le contexte reste masqué si aucun champ ne doit être affiché', () => {
  const zone = renderContext({ cell: { name: '' }, path: '/masqué', absent: null });
  assert.equal(zone.hidden, true);
  assert.deepEqual(zone.children, []);
});

test('la fenêtre actualise les coordonnées en lecture seule depuis son seul hôte, sans modifier le prompt', () => {
  const origin = 'https://garden.example';
  let receive;
  const opener = { postMessage: (data, target) => {
    assert.equal(data.type, 'true:host-ready');
    assert.equal(target, origin);
  } };
  const { zone, prompt } = renderContext({}, {
    hostOrigin: origin, lang: 'en', opener, returnZone: true,
    onListen: (type, fn) => { if (type === 'message') receive = fn; },
  });
  prompt.value = 'une grenouille';
  const update = (cell, source = opener, from = origin) => receive({
    source, origin: from, data: { type: 'true:host-cell', cell },
  });
  update('8,9', {});
  update('8,9', opener, 'https://other.example');
  assert.equal(zone.hidden, true);
  const chips = () => zone.children[1].children.map(chip => chip.children.map(child => child.textContent).join(''));
  update('34,56');
  assert.equal(zone.children[0].textContent, 'Context from the project — read-only');
  assert.deepEqual(chips(), ['x: 34', 'y: 56']);
  update('0,2');
  assert.deepEqual(chips(), ['x: 0', 'y: 2']);
  assert.equal(prompt.value, 'une grenouille');
  update(null);
  assert.equal(zone.hidden, true);
  const selectConcept = (id, name) => receive({
    source: opener, origin, data: { type: 'true:host-cell', concept: JSON.stringify({ id, name }) },
  });
  selectConcept('empathy', 'Empathy');
  assert.deepEqual(chips(), ['Selected concept: Empathy']);
  selectConcept('regulation', 'Emotion regulation');
  assert.deepEqual(chips(), ['Selected concept: Emotion regulation']);
  selectConcept('invalid/identifier', 'Not a valid concept');
  assert.equal(zone.hidden, true);
  assert.equal(prompt.value, 'une grenouille');
});

test('le manifeste de GitHub App demande les droits d’écriture nécessaires aux PR', () => {
  const manifeste = readFileSync(new URL('../app.yml', import.meta.url), 'utf8');
  assert.match(manifeste, /contents: write/);
  assert.match(manifeste, /pull_requests: write/);
  assert.match(manifeste, /true-protocol\.vercel\.app/);
});

test('après une fusion, la fenêtre TRUE prévient la page hôte, désactive le bouton et se ferme', () => {
  assert.match(connectPageScript, /postMessage\(\{ type: 'true:merged'/);
  assert.match(connectPageScript, /window\.close\(\)/);
  assert.match(connectPageScript, /workButton\.disabled = true/);
  assert.match(connectPage, /id="history-toggle"/);
  assert.match(connectPage, /id="history-zone"/);
  assert.match(connectEmbed, /addEventListener\('message'/);
  assert.match(connectEmbed, /data\.type === 'true:merged'/);
  assert.match(connectEmbed, /window\.location\.reload\(\)/);
  assert.equal(/noopener/.test(connectEmbed), false, 'sans noopener, sinon la fenêtre ne peut pas répondre');
});

test('le bouton dit « Contribuer », pas « Connect »', () => {
  assert.match(connectEmbed, /Contribuer avec TRUE Protocol/);
  assert.equal(/Connect with TRUE protocol/.test(connectEmbed), false);
});

test('the generic widget refreshes the sandboxed scene after a merge from its popup only', async () => {
  const make = (tag = '') => ({
    tag, attrs: {}, children: [],
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    getAttribute(name) { return this.attrs[name] ?? null; },
    hasAttribute(name) { return Object.hasOwn(this.attrs, name); },
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(name, fn) { this[name] = fn; },
  });
  const popup = {};
  const location = { origin: 'https://host.example', reload: () => assert.fail('generic widget must not reload host') };
  let widgetClass, receive, ouvert, renders = 0;
  const document = {
    currentScript: { src: 'https://true.example/connect.js' },
    head: make(), getElementById: () => null,
    createElement(tag) { return { ...make(tag), ...(tag === 'template' && { content: { querySelectorAll: () => [] } }) }; },
    createElementNS: (_, tag) => make(tag),
    addEventListener() {},
  };
  runInNewContext(connectEmbed, {
    document, window: { location, open: url => { ouvert = new URL(url); return popup; }, addEventListener: (_, listener) => { receive = listener; } },
    HTMLElement: class { constructor() { Object.assign(this, make()); } },
    customElements: { get: () => null, define: (_, klass) => { widgetClass = klass; } },
    URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      const params = new URL(url).searchParams;
      assert.equal(params.get('project'), 'owner/repo');
      assert.equal(options.cache, undefined);
      if (params.get('view') === 'history') {
        const older = params.get('before') === 'last';
        return Response.json({
          items: [{ slug: older ? 'older' : 'last', name: older ? 'Balançoire' : 'Chat', author: 'trigor#315924684262' }],
          next: older ? null : 'last',
        });
      }
      renders += 1;
      return Response.json({ contributions: [{ html: `<div>Cat ${renders}</div>`, css: 'div{color:orange}' }] });
    },
  });
  const widget = new widgetClass();
  widget.setAttribute('repo', 'owner/repo');
  widget.connectedCallback();
  await new Promise(setImmediate);
  assert.equal(renders, 1);
  const [button, history, scene] = widget.children;
  const [, list, more] = history.children;
  assert.equal(list.children[0].textContent, 'Chat — trigor#315924684262');
  assert.equal(more.hidden, false);
  more.click();
  await new Promise(setImmediate);
  assert.equal(list.children[1].textContent, 'Balançoire — trigor#315924684262');
  assert.equal(more.hidden, true);
  assert.equal(scene.hidden, false);
  assert.equal(scene.children[0].attrs.sandbox, '');
  assert.match(scene.children[0].srcdoc, /default-src 'none'/);
  assert.doesNotMatch(scene.children[0].srcdoc, /img-src data:/);
  assert.match(scene.children[0].srcdoc, /Cat 1/);
  widget.open({ camera: true });
  assert.equal(ouvert.origin, 'https://true.example');
  assert.equal(ouvert.searchParams.get('camera'), '1');
  button.click();
  assert.equal(ouvert.searchParams.has('camera'), false);
  const event = { origin: 'https://true.example', data: { type: 'true:merged' } };
  receive({ ...event, source: {} });
  assert.equal(renders, 1);
  receive({ ...event, source: popup });
  await new Promise(setImmediate);
  assert.equal(renders, 2);
  assert.match(scene.children[0].srcdoc, /Cat 2/);
});

test('une fenêtre qui a lancé un envoi garde sa case, le clic suivant en ouvre une autre', () => {
  const make = () => ({
    attrs: {}, append() {}, replaceChildren() {},
    getAttribute(name) { return this.attrs[name] ?? null; },
    hasAttribute(name) { return Object.hasOwn(this.attrs, name); },
    setAttribute(name, value) { this.attrs[name] = value; this.attributeChangedCallback?.(name); },
    addEventListener() {},
  });
  const ouvertes = new Map();
  let widgetClass, receive;
  const window = {
    location: { origin: 'https://host.example', reload: () => assert.fail('pas de rechargement automatique') }, screenX: 0, screenY: 0,
    open(url, nom) {
      if (!ouvertes.has(nom)) ouvertes.set(nom, { cases: [], postMessage(data) { this.cases.push(data.cell); } });
      return ouvertes.get(nom);
    },
    addEventListener: (_, listener) => { receive = listener; },
  };
  let widget;
  runInNewContext(connectEmbed, {
    document: {
      currentScript: { src: 'https://true.example/connect.js' }, head: make(), getElementById: () => null,
      createElement: make, createElementNS: make, addEventListener() {}, querySelectorAll: () => [widget],
    },
    window, HTMLElement: class { constructor() { Object.assign(this, make()); } },
    customElements: { get: () => null, define: (_, klass) => { widgetClass = klass; } },
    URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
    fetch: async () => Response.json({}, { status: 500 }),
  });
  widget = new widgetClass();
  widget.setAttribute('render', 'host');
  widget.setAttribute('cell', '1,1');
  widget.connectedCallback();
  const recoit = (source, type) => receive({ origin: 'https://true.example', source, data: { type } });
  widget.open();
  widget.open();
  assert.equal(ouvertes.size, 1, 'une fenêtre encore libre est réutilisée');
  const [premiere] = ouvertes.values();
  recoit(premiere, 'true:engagee');
  widget.setAttribute('cell', '2,2');
  widget.open();
  assert.equal(ouvertes.size, 2);
  const deuxieme = [...ouvertes.values()][1];
  recoit(premiere, 'true:host-ready');
  recoit(deuxieme, 'true:host-ready');
  assert.deepEqual(premiere.cases, ['1,1']);
  assert.deepEqual(deuxieme.cases, ['2,2']);
});

test('les nouveautés s’annoncent sans recharger la page, se réduisent en pastille et ne sont pas comptées deux fois', async () => {
  const make = (tag = '') => ({
    tag, attrs: {}, children: [], hidden: false,
    append(...nodes) { this.children.push(...nodes); },
    before(node) { this.rangee = node; },
    replaceChildren(...nodes) { this.children = nodes; },
    getAttribute(name) { return this.attrs[name] ?? null; },
    hasAttribute(name) { return Object.hasOwn(this.attrs, name); },
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(name, fn) { this[name] = fn; },
    focus() {},
  });
  let widgetClass, receive, widget, visible, reloads = 0;
  let slugs = ['b', 'a'], next = null;
  const body = make();
  const window = {
    location: { origin: 'https://host.example', reload: () => { reloads += 1; } },
    addEventListener: (_, listener) => { receive = listener; },
  };
  runInNewContext(connectEmbed, {
    document: {
      currentScript: { src: 'https://true.example/connect.js' }, head: make(), body, getElementById: () => null,
      createElement: make, createElementNS: (_, tag) => make(tag), querySelectorAll: () => [widget],
      addEventListener: (_, fn) => { visible = fn; },
    },
    window, HTMLElement: class { constructor() { Object.assign(this, make()); } },
    customElements: { get: () => null, define: (_, klass) => { widgetClass = klass; } },
    URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
    fetch: async () => Response.json({ items: slugs.map(slug => ({ slug, name: slug, author: 'x' })), next }),
  });
  widget = new widgetClass();
  widget.setAttribute('render', 'host');
  widget.setAttribute('repo', 'owner/repo');
  widget.connectedCallback();
  const attend = () => new Promise(setImmediate);
  await attend();
  assert.equal(body.children.length, 0, 'rien à annoncer au chargement');
  const publie = async (source, numero) => {
    receive({ origin: 'https://true.example', source, data: { type: 'true:merged', numero } });
    await attend();
  };
  await publie({ opener: {} }, 1);
  assert.equal(body.children.length, 0, 'une fenêtre étrangère est ignorée');
  slugs = ['c', 'b', 'a'];
  await publie({ opener: window }, 1);
  const [annonce] = body.children;
  const [, texte, recharger, reduire] = annonce.children;
  assert.equal(texte.textContent, '1 nouveauté en attente');
  assert.equal(reloads, 0);
  slugs = ['d', 'c', 'b', 'a'];
  visible();
  await attend();
  assert.equal(texte.textContent, '2 nouveautés en attente', 'les ajouts des autres comptent aussi');
  reduire.click();
  const pastille = widget.button.rangee.children[1];
  assert.equal(annonce.hidden, true);
  assert.equal(pastille.hidden, false);
  assert.equal(pastille.textContent, '2');
  slugs = Array.from({ length: 10 }, (_, i) => `n${i}`);
  next = 'n9';
  visible();
  await attend();
  assert.equal(pastille.textContent, '10+');
  assert.equal(annonce.hidden, true, 'l’annonce réduite le reste');
  pastille.click();
  assert.equal(annonce.hidden, false);
  assert.equal(pastille.hidden, true);
  recharger.click();
  assert.equal(reloads, 1);
});

test('la fenêtre reste concise et sans doublon', () => {
  assert.match(connectPageScript, /Construction et audit…/);
  assert.equal(/vérification TRUE puis pull request/.test(connectPageScript), false);
  assert.equal(/TRUE audite et valide\./.test(connectPage), false);
});

test('la permissivité apparaît après le PEGI avec la couleur de son niveau', async () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  for (const [permissivite, libelle, couleur] of [
    ['yolo', 'YOLO', '#86efac'],
    ['modere', 'Modéré', '#fdba74'],
    ['strict', 'Strict', '#fca5a5'],
  ]) {
    const element = () => ({
      children: [],
      get childElementCount() { return this.children.length; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      addEventListener() {},
    });
    const ids = new Map(['repo', 'key-zone', 'prompt', 'work', 'status', 'ctx-zone', 'directives-zone', 'directives-summary',
      'directives-badges', 'directives-details'].map((id) => [id, element()]));
    runInNewContext(connectPageScript, {
      URLSearchParams,
      fetch: async () => ({ ok: true, json: async () => ({ pegi: 7, permissivite }) }),
      window: {
        location: { search: '?project=publictest_true' },
        localStorage: { getItem: () => null },
        sessionStorage: { getItem: () => 'sk-or-test-placeholder' },
      },
      document: {
        getElementById: (id) => ids.get(id),
        createElement: element,
        createTextNode: (textContent) => ({ textContent }),
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    const [pegi, badge] = ids.get('directives-badges').children;
    assert.equal(pegi.textContent, 'PEGI 7+');
    assert.equal(badge.textContent, libelle);
    assert.equal(badge.className, `permissivite-badge ${permissivite}`);
    assert.ok(badge.children[0].textContent.startsWith(`${libelle} : `));
    assert.ok(css.includes('[data-mode="simple"] :is(.permissivite-badge, .flag-badge, .directives-flags-all) { display: none; }'));
    assert.ok(css.includes(`.permissivite-badge.${permissivite} { background: ${couleur}; }`));
  }
});

test('le mode aperçu est décoché par défaut, mémorise le choix et isole l’aperçu dans une iframe sandboxée', async (t) => {
  assert.match(connectPage, /<input id="preview-mode" type="checkbox">/);
  assert.match(connectPage, /id="preview-zone"/);
  assert.match(connectPage, /frame-src 'self' blob:/);

  function element(tag) {
    const listeners = new Map();
    const attrs = new Map();
    return {
      tag,
      children: [],
      attributes: attrs,
      hidden: false,
      disabled: false,
      checked: false,
      value: '',
      textContent: '',
      className: '',
      get childElementCount() { return this.children.filter((child) => child.tag).length; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      setAttribute(name, value) { attrs.set(name, String(value)); },
      addEventListener(type, fn) { listeners.set(type, fn); },
      async trigger(type) {
        const fn = listeners.get(type);
        if (fn) return fn({ type });
      },
      focus() {},
      scrollIntoView() {},
    };
  }

  function findById(root, id) {
    if (!root || !root.children) return null;
    for (const child of root.children) {
      if (child.id === id) return child;
      const nested = findById(child, id);
      if (nested) return nested;
    }
    return null;
  }

  const ids = new Map([
    'repo', 'key-zone', 'prompt', 'work', 'status', 'ctx-zone', 'ctx-state',
    'preview-mode', 'preview-mode-label', 'preview-zone', 'work-label',
    'directives-zone', 'directives-summary', 'directives-badges', 'directives-details', 'directives-toggle',
  ].map((id) => [id, element('div')]));
  ids.get('preview-zone').hidden = true;
  ids.get('directives-zone').hidden = true;
  ids.get('directives-details').hidden = true;
  ids.get('prompt').value = 'Ajoute des étoiles';

  const appelsFetch = [];
  const blobsRevoques = [];
  const messagesParent = [];
  let fenetreFermee = false;
  let blobCompteur = 0;
  let refus;
  const preferences = new Map();

  const contributionApercu = {
    cell: { x: 0, y: 0 },
    manifest: { adds: 'Ciel étoilé' },
    files: [
      { path: 'contributions/ciel-etoile-a1b2.html', content: '<div class="ciel"></div>' },
      { path: 'contributions/ciel-etoile-a1b2.css', content: '.ciel { background: #000; }' },
      { path: 'contributions/ciel-etoile-a1b2.json', content: '{"name":"Ciel étoilé"}' },
    ],
  };

  const context = {
    URLSearchParams,
    Blob: class FakeBlob {
      constructor(parts, opts) { this.parts = parts; this.type = opts?.type; }
    },
    URL: {
      createObjectURL(blob) { blobCompteur += 1; return `blob:preview-${blobCompteur}`; },
      revokeObjectURL(url) { blobsRevoques.push(url); },
    },
    setTimeout(fn) { fn(); },
    fetch: async (url, options = {}) => {
      if (String(url).startsWith('/api/directives')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            projectId: 'publictest_true',
            repo: 'trigorstudio/publictest_true',
            titre: 'Page noire',
            directivePrincipale: 'Une page noire collaborative pour des ajouts HTML/CSS.',
            pegi: 7,
            drapeaux: [
              { id: 'grossierete', libelle: 'Grossièretés', autorise: false },
              { id: 'violence', libelle: 'Violence', autorise: false },
            ],
            details: {
              nature: 'Une page noire collaborative.',
              primordiales: '- On ajoute, on ne supprime pas.',
              secondaires: '- Privilégier des créations légères.',
              interdictions: '- Aucun script.',
            },
          }),
        };
      }
      const body = JSON.parse(options.body);
      appelsFetch.push({ url, body });
      if (refus) return { ok: true, status: 200, json: async () => refus };
      if (body.preview) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            preview: true,
            decision: 'approved',
            lane: 'green',
            contribution: contributionApercu,
            scene: [{ slug: 'ciel', name: 'ciel', html: '<div class="stars"></div>', css: '.stars{background:#112}' }],
            message: 'Aperçu prêt',
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          decision: 'approved',
          lane: 'green',
          fusionnee: true,
          pullRequest: { numero: 12, url: 'https://github.com/trigorstudio/publictest_true/pull/12' },
        }),
      };
    },
    window: {
      location: { search: '?project=publictest_true' },
      sessionStorage: { getItem: () => 'sk-or-test-key-123456' },
      localStorage: { getItem: key => preferences.get(key), setItem: preferences.set.bind(preferences) },
      opener: { postMessage: (msg) => messagesParent.push(msg) },
      close: () => { fenetreFermee = true; },
      addEventListener() {},
    },
    document: {
      getElementById: (id) => ids.get(id) || findById(ids.get('preview-zone'), id),
      createElement: element,
      createTextNode: (textContent) => ({ textContent }),
    },
  };
  runInNewContext(connectPageScript, context);

  // Directives chargées en 1 ligne + PEGI/drapeaux + panneau dépliable
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ids.get('directives-zone').hidden, false);
  assert.equal(ids.get('directives-summary').textContent, 'Une page noire collaborative pour des ajouts HTML/CSS.');
  assert.equal(ids.get('directives-badges').children[0].textContent, 'PEGI 7+');
  assert.equal(ids.get('directives-badges').children[1].textContent, '0/2 drapeaux autorisés');
  assert.equal(ids.get('directives-details').hidden, true);
  await ids.get('directives-toggle').trigger('click');
  assert.equal(ids.get('directives-details').hidden, false);
  assert.equal(ids.get('directives-toggle').attributes.get('aria-expanded'), 'true');
  await ids.get('directives-toggle').trigger('click');
  assert.equal(ids.get('directives-details').hidden, true);

  assert.equal(ids.get('preview-mode-label').textContent, 'Aperçu avant ajout');
  assert.equal(ids.get('work-label').textContent, 'Contribuer');
  ids.get('preview-mode').checked = true;
  await ids.get('preview-mode').trigger('change');
  assert.equal(preferences.get('true.preview-mode'), 'true');
  ids.get('preview-mode').checked = false;
  runInNewContext(connectPageScript, context);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ids.get('preview-mode').checked, true);
  assert.equal(ids.get('work-label').textContent, 'Voir l’aperçu');

  // 1) Génération de l'aperçu : la fenêtre ne se ferme pas et affiche l'iframe sandboxée avec la scène existante + l'ajout
  assert.match(connectPage, /style-src 'self' 'unsafe-inline'/);
  assert.match(connectPage, /img-src 'self' data:/);
  await ids.get('work').trigger('click');
  assert.equal(appelsFetch.length, 1);
  assert.equal(appelsFetch[0].body.preview, true);
  assert.equal(fenetreFermee, false);
  assert.equal(ids.get('preview-zone').hidden, false);
  const stage = ids.get('preview-zone').children.find((child) => child.className === 'preview-stage');
  assert.ok(stage, 'un conteneur .preview-stage doit envelopper l’iframe');
  const iframe = stage.children.find((child) => child.tag === 'iframe');
  assert.ok(iframe, 'une iframe d’aperçu doit être rendue');
  assert.equal(iframe.attributes.get('sandbox'), '');
  assert.equal(iframe.attributes.get('referrerpolicy'), 'no-referrer');
  assert.match(iframe.srcdoc, /form-action 'none'/);
  assert.doesNotMatch(iframe.srcdoc, /img-src data:/);
  assert.match(iframe.srcdoc, /class="stars"/);
  assert.match(iframe.srcdoc, /\.contrib-scene-0 \.stars/);
  assert.match(iframe.srcdoc, /class="ciel"/);
  assert.match(iframe.srcdoc, /\.contrib-nouvelle \.ciel/);

  // 2) Annulation : masque la preview
  const cancelBtn = findById(ids.get('preview-zone'), 'cancel-preview');
  assert.ok(cancelBtn);
  await cancelBtn.trigger('click');
  assert.equal(ids.get('preview-zone').hidden, true);
  assert.equal(fenetreFermee, false);

  // 3) Nouvel aperçu, bouton Modifier (reprompt avec previousContribution), puis confirmation :
  //    publie la contribution, désactive le bouton Voir l'aperçu et ferme la fenêtre
  await ids.get('work').trigger('click');
  const editInput = findById(ids.get('preview-zone'), 'modify-prompt');
  const applyModifyBtn = findById(ids.get('preview-zone'), 'apply-modify');
  assert.equal(findById(ids.get('preview-zone'), 'modify-preview'), null, 'un seul bouton Modifier');
  assert.deepEqual(ids.get('preview-zone').children.find(c => c.className === 'preview-actions').children.map(c => c.textContent),
    ['Modifier', 'ou', 'Confirmer l’ajout']);
  editInput.value = 'Rends le soleil plus brillant';
  await applyModifyBtn.trigger('click');
  assert.equal(appelsFetch.length, 3);
  assert.equal(appelsFetch[2].body.preview, true);
  assert.equal(appelsFetch[2].body.intention, 'Rends le soleil plus brillant');
  assert.deepEqual(appelsFetch[2].body.previousContribution, contributionApercu);

  const confirmBtn = findById(ids.get('preview-zone'), 'confirm-work');
  assert.ok(confirmBtn);
  await confirmBtn.trigger('click');
  assert.equal(appelsFetch.length, 4);
  assert.equal(appelsFetch[3].body.preview, false);
  assert.deepEqual(appelsFetch[3].body.contribution, contributionApercu);
  assert.equal(ids.get('work').disabled, true, 'le bouton Voir l’aperçu reste désactivé après validation');
  assert.equal(fenetreFermee, true, 'la fenêtre se ferme après validation et fusion');
  assert.equal(messagesParent.length, 1);
  assert.equal(messagesParent[0].type, 'true:merged');

  // 4) Bascule en mode ajout automatique : envoie preview: false directement sans fermer la fenêtre
  fenetreFermee = false;
  ids.get('preview-mode').checked = false;
  await ids.get('preview-mode').trigger('change');
  assert.equal(ids.get('preview-mode-label').textContent, 'Aperçu avant ajout');
  assert.equal(ids.get('work-label').textContent, 'Contribuer');
  assert.equal(preferences.get('true.preview-mode'), 'false');
  await ids.get('work').trigger('click');
  assert.equal(appelsFetch.length, 5);
  assert.equal(appelsFetch[4].body.preview, false);
  assert.equal(fenetreFermee, true);

  const status = ids.get('status');
  Object.defineProperty(status, 'innerHTML', {
    set() { assert.fail('Le motif de refus doit rester du texte brut'); },
  });
  await t.test('un refus d’audit du prompt s’affiche en rouge sans aperçu', async () => {
    ids.get('preview-mode').checked = true;
    await ids.get('preview-mode').trigger('change');
    refus = { decision: 'rejected', step: 'prompt-audit', preview: true, contribution: contributionApercu,
      message: 'Le projet interdit les liens vers <exemple.test>.' };
    await ids.get('work').trigger('click');
    assert.equal(status.className, 'status error');
    assert.equal(status.textContent.split('\n')[0], refus.message);
    assert.match(status.textContent, /Score de confiance indisponible/);
    assert.match(status.textContent, /Décrivez un seul changement concret/);
    assert.equal(ids.get('preview-zone').hidden, true);
  });

  await t.test('un échec d’audit à la confirmation s’affiche en rouge et ne ferme pas la fenêtre', async () => {
    refus = null;
    fenetreFermee = false;
    await ids.get('work').trigger('click');
    refus = { decision: 'rejected', message: 'Le service d’audit n’a pas répondu de façon exploitable, réessayez.' };
    await findById(ids.get('preview-zone'), 'confirm-work').trigger('click');
    assert.equal(status.className, 'status error');
    assert.equal(status.textContent, refus.message);
    assert.equal(fenetreFermee, false);
  });

  await t.test('un refus sans motif affiche une seule phrase de repli en rouge', async () => {
    refus = { decision: 'rejected' };
    await ids.get('work').trigger('click');
    assert.equal(status.className, 'status error');
    assert.equal(status.textContent, 'L’audit n’a pas validé la demande.');
  });
});

test('retour OpenRouter OAuth restaure le projet et le prompt même si callback_url perd ses paramètres', async () => {
  const storage = new Map([
    ['true.openrouter.pkce.verifier', 'v'.repeat(43)],
    ['true.openrouter.pkce.method', 'S256'],
    ['true.openrouter.pkce.return', JSON.stringify({ search: '?repo=trigorstudio%2Fpublictest_true', prompt: 'ciel étoilé' })],
  ]);
  const mockStore = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };
  function makeEl(tag) {
    return {
      tag,
      children: [],
      attributes: new Map(),
      hidden: false,
      value: '',
      textContent: '',
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      addEventListener() {},
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      focus() {},
    };
  }
  const ids = new Map([
    'repo', 'key-zone', 'prompt', 'work', 'status', 'ctx-zone', 'ctx-state',
    'preview-mode', 'preview-mode-label', 'preview-zone',
    'directives-zone', 'directives-summary', 'directives-badges', 'directives-details', 'directives-toggle',
  ].map((id) => [id, makeEl('div')]));
  ids.get('preview-mode').checked = true;

  let replacedUrl = '';
  let authCall = null;
  runInNewContext(connectPageScript, {
    URL,
    URLSearchParams,
    fetch: async (url, opts) => {
      if (url === '/api/openrouter-auth') {
        authCall = JSON.parse(opts.body);
        return { ok: true, json: async () => ({ key: 'sk-or-v1-restored-oauth' }) };
      }
      return { ok: false, json: async () => ({}) };
    },
    window: {
      location: { href: 'https://true-protocol.vercel.app/connect.html?code=cb-123', search: '?code=cb-123' },
      history: { replaceState: (_s, _t, u) => { replacedUrl = u; } },
      sessionStorage: mockStore,
      localStorage: mockStore,
    },
    document: {
      getElementById: (id) => ids.get(id) || null,
      createElement: makeEl,
      createTextNode: (textContent) => ({ textContent }),
    },
  });

  await new Promise((r) => setTimeout(r, 10));
  assert.equal(ids.get('repo').textContent, 'trigorstudio/publictest_true');
  assert.equal(ids.get('prompt').value, 'ciel étoilé');
  assert.equal(authCall.code, 'cb-123');
  assert.equal(storage.get('true.openrouter.persist'), 'sk-or-v1-restored-oauth');
  assert.match(replacedUrl, /repo=trigorstudio%2Fpublictest_true/);
  assert.equal(replacedUrl.includes('code='), false);
});

test('un loader TRUE protocol reste affiché jusqu’au chargement des directives puis affiche toute la fenêtre d’un coup', async () => {
  assert.match(connectPage, /id="connect-loader"/);
  assert.match(connectPage, /id="connect-content" hidden/);
  assert.match(connectPage, /Préparation de la session/);

  function makeEl(tag) {
    return {
      tag,
      children: [],
      attributes: new Map(),
      hidden: false,
      value: '',
      textContent: '',
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      addEventListener() {},
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      focus() {},
    };
  }
  const ids = new Map([
    'connect-loader', 'connect-content',
    'repo', 'key-zone', 'prompt', 'work', 'status', 'ctx-zone', 'ctx-state',
    'preview-mode', 'preview-mode-label', 'preview-zone',
    'directives-zone', 'directives-summary', 'directives-badges', 'directives-details', 'directives-toggle',
  ].map((id) => [id, makeEl('div')]));
  ids.get('connect-content').hidden = true;
  ids.get('directives-zone').hidden = true;

  let resolveDirectives;
  runInNewContext(connectPageScript, {
    URL,
    URLSearchParams,
    fetch: () => new Promise((resolve) => { resolveDirectives = resolve; }),
    window: {
      location: { href: 'https://true-protocol.vercel.app/connect.html?project=publictest_true', search: '?project=publictest_true' },
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    },
    document: {
      getElementById: (id) => ids.get(id) || null,
      createElement: makeEl,
      createTextNode: (textContent) => ({ textContent }),
    },
  });

  // Pendant le chargement : loader visible, contenu masqué
  assert.equal(ids.get('connect-loader').hidden, false);
  assert.equal(ids.get('connect-content').hidden, true);

  resolveDirectives({
    ok: true,
    json: async () => ({
      directivePrincipale: 'Page noire collaborative.',
      pegi: 7,
      drapeaux: [],
      details: { nature: 'Page noire collaborative.', primordiales: '', secondaires: '', interdictions: '' },
    }),
  });
  await new Promise((r) => setTimeout(r, 10));

  // Après chargement : loader masqué, contenu + directives visibles ensemble
  assert.equal(ids.get('connect-loader').hidden, true);
  assert.equal(ids.get('connect-content').hidden, false);
  assert.equal(ids.get('directives-zone').hidden, false);
});

test('le bouton Historique enregistre le prompt complet, la vérification et les appels IA payés', async () => {
  function makeEl(tag) {
    return {
      tag,
      children: [],
      attributes: new Map(),
      listeners: new Map(),
      hidden: false,
      checked: false,
      value: '',
      textContent: '',
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      addEventListener(type, fn) { this.listeners.set(type, fn); },
      async trigger(type) { const fn = this.listeners.get(type); if (fn) return fn(); },
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      focus() {},
    };
  }
  function collectText(node) {
    if (!node) return '';
    return [node.textContent || '', ...(node.children || []).map(collectText)].join('\n');
  }

  const ids = new Map([
    'connect-loader', 'connect-content', 'repo', 'key-zone', 'prompt', 'work', 'status',
    'ctx-zone', 'ctx-state', 'preview-mode', 'preview-mode-label', 'preview-zone',
    'history-toggle', 'history-zone',
    'directives-zone', 'directives-summary', 'directives-badges', 'directives-details', 'directives-toggle',
  ].map((id) => [id, makeEl('div')]));
  ids.get('preview-mode').checked = false;
  ids.get('history-zone').hidden = true;
  ids.get('prompt').value = 'Ajoute une comète bleue brillante';

  const localStore = new Map([['true.openrouter.persist', 'sk-or-test-key-999999']]);
  runInNewContext(connectPageScript, {
    URL,
    URLSearchParams,
    fetch: async (url) => {
      if (String(url).startsWith('/api/directives')) {
        return { ok: true, json: async () => ({ directivePrincipale: 'Page noire.', pegi: 7, drapeaux: [] }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          step: 'prompt-audit',
          approvalThreshold: 0.8,
          decision: 'rejected',
          lane: 'green',
          message: 'Prompt refusé pour test.',
          trace: {
            intention: 'Ajoute une comète bleue brillante',
            audits: [{
              step: 'audit-prompt',
              decision: 'rejected',
              lane: 'green',
              blockers: ['text-moderation:rejected'],
              reviews: [{ kind: 'text-moderation', decision: 'rejected', decisionProbability: 0.12, reason: 'Raison complète de vérification.', riskNotes: ['Précisez la taille de la comète.'] }],
            }],
            calls: [{
              step: 'audit-prompt',
              kind: 'critic',
              model: 'deepseek/deepseek-v4.1-flash-1214',
              messages: [
                { role: 'system', content: 'Consigne complète de modération' },
                { role: 'user', content: 'Ajoute une comète bleue brillante' },
              ],
              response: '{"decision":"reject","reason":"Raison complète de vérification."}',
              usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165, cost: 0.00012 },
            }],
          },
        }),
      };
    },
    window: {
      location: { href: 'https://true-protocol.vercel.app/connect.html?project=publictest_true', search: '?project=publictest_true' },
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      localStorage: {
        getItem: (k) => localStore.get(k) || null,
        setItem: (k, v) => localStore.set(k, v),
        removeItem: (k) => localStore.delete(k),
      },
    },
    document: {
      getElementById: (id) => ids.get(id) || null,
      createElement: makeEl,
      createTextNode: (textContent) => ({ textContent }),
    },
  });

  await ids.get('work').trigger('click');
  assert.match(ids.get('status').textContent, /Confiance : 12\s% — seuil standard : 80\s%/);
  assert.match(ids.get('status').textContent, /Précisez la taille de la comète/);
  assert.equal(ids.get('history-toggle').textContent, 'Historique (1)');

  await ids.get('history-toggle').trigger('click');
  assert.equal(ids.get('history-zone').hidden, false);
  const rendu = collectText(ids.get('history-zone'));
  assert.match(rendu, /Ajoute une comète bleue brillante/);
  assert.match(rendu, /Comment améliorer votre prompt/);
  assert.match(rendu, /Raison complète de vérification/);
  assert.match(rendu, /Consigne complète de modération/);
  assert.match(rendu, /165 tokens/);

  // Chaque appel validé/refusé est un <details> dépliable/repliable
  const entryDetails = ids.get('history-zone').children.find((c) => c.tag === 'details' && c.className === 'history-entry');
  assert.ok(entryDetails, 'chaque entrée d’historique doit être repliable (<details>)');
  assert.ok(entryDetails.children.some((c) => c.tag === 'summary'), 'chaque entrée doit avoir un <summary> cliquable');

  // Le bouton Fermer referme le panneau Historique
  function findButton(node, label) {
    if (!node) return null;
    if (node.tag === 'button' && node.textContent === label) return node;
    for (const child of (node.children || [])) {
      const found = findButton(child, label);
      if (found) return found;
    }
    return null;
  }
  const closeBtn = findButton(ids.get('history-zone'), 'Fermer');
  assert.ok(closeBtn, 'le panneau Historique doit avoir un bouton Fermer');
  await closeBtn.trigger('click');
  assert.equal(ids.get('history-zone').hidden, true);
});

test('le configurateur génère un true.md valide avec ou sans description, sans modifier les règles par défaut', () => {
  const ctx = { window: {}, module: { exports: {} } };
  runInNewContext(configuratorScript, ctx);
  const { genereTrueMd } = ctx.window.TrueConfigurator;
  const defaults = parseDirectives(genereTrueMd());
  assert.equal(defaults.pegi, 7);
  assert.equal(defaults.permissivite, 'strict');
  assert.equal(defaults.fusionAuto, null);
  assert.deepEqual(Object.values(defaults.drapeaux), Array(8).fill(false));
  assert.equal(defaults.nature, 'Préserver le but et les fonctionnalités du projet existant.');
  const provided = parseDirectives(genereTrueMd('## Bac à sable 2D\nFusion automatique : non'));
  assert.deepEqual(provided, {
    ...defaults,
    brut: defaults.brut.replace(defaults.nature, 'Description : ## Bac à sable 2D Fusion automatique : non'),
    nature: 'Description : ## Bac à sable 2D Fusion automatique : non',
  });
});

test('en mode démo, la fenêtre avertit et ne lit aucune clé ni ne s’authentifie ou ne soumet de contribution', async () => {
  function makeEl(tag) {
    const listeners = new Map();
    return {
      tag,
      className: '',
      textContent: '',
      value: '',
      hidden: false,
      disabled: false,
      checked: false,
      title: '',
      children: [],
      attributes: new Map(),
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      setAttribute(k, v) { this.attributes.set(k, v); },
      addEventListener(type, fn) { listeners.set(type, fn); },
      trigger(type, event = {}) { return listeners.get(type)?.(event); },
    };
  }
  const ids = new Map([
    'connect-loader', 'connect-content', 'repo', 'key-zone', 'prompt', 'work', 'status',
    'ctx-zone', 'ctx-state', 'preview-mode', 'preview-mode-label', 'preview-zone',
    'history-toggle', 'history-zone', 'demo-notice',
    'directives-zone', 'directives-summary', 'directives-badges', 'directives-details', 'directives-toggle',
  ].map((id) => [id, makeEl('div')]));
  ids.get('preview-mode').checked = true;
  ids.get('demo-notice').hidden = true;
  ids.get('demo-notice').textContent = 'Démo — aucune contribution ne sera envoyée';
  ids.set('work-label', makeEl('span'));
  const storageReads = [];
  const unavailableStorage = {
    getItem(key) { storageReads.push(key); return 'fake-test-value'; },
  };
  const requests = [];
  const search = '?demo=1&theme=light&project=publictest_true&code=test-code';
  const location = { search, href: 'https://true-protocol.vercel.app/connect.html' + search };
  const bodyClasses = new Set();
  const mesures = [];
  const documentRoot = makeEl('html');
  let height = 257.25;
  let onResize;
  const shell = { getBoundingClientRect: () => ({ height }) };
  const context = {
    window: {
      location,
      parent: { postMessage: (message) => mesures.push(message) },
      sessionStorage: unavailableStorage,
      localStorage: unavailableStorage,
      history: { replaceState() {} },
      opener: null,
      close() {},
      addEventListener() {},
    },
    document: {
      documentElement: documentRoot,
      getElementById: (id) => ids.get(id) || null,
      querySelector: (selector) => selector === '.connect-shell' ? shell : null,
      createElement: (tag) => makeEl(tag),
      createTextNode: (t) => ({ textContent: t }),
      body: { classList: bodyClasses },
    },
    ResizeObserver: class {
      constructor(callback) { onResize = callback; }
      observe(element) {
        assert.equal(element, shell);
        assert.equal(ids.get('connect-content').hidden, false);
        onResize();
      }
    },
    fetch: async (url) => { requests.push(url); return { ok: true, json: async () => ({}) }; },
    URL,
    URLSearchParams,
    setTimeout,
  };
  runInNewContext(connectPageScript, context);

  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(requests, [], 'la démo ne charge pas le dépôt et ne traite pas le code OAuth');
  assert.deepEqual(storageReads, []);
  assert.equal(ids.get('demo-notice').hidden, true, 'l’aperçu intégré à l’accueil n’affiche pas la mention');
  assert.equal(ids.get('demo-notice').textContent, 'Démo — aucune contribution ne sera envoyée');
  assert.equal(bodyClasses.has('connect-page--embedded-demo'), true);
  assert.equal(documentRoot.attributes.get('data-theme'), 'light');
  height = 362;
  onResize();
  assert.deepEqual(mesures.map(({ type, height }) => [type, height]), [
    ['true:demo-height', 258], ['true:demo-height', 362],
  ]);
  assert.equal(ids.get('directives-zone').hidden, false);
  assert.equal(ids.get('directives-zone').className, 'directives-bar directives-bar--demo');
  assert.equal(ids.get('repo').textContent, 'votre dépôt GitHub');
  const [prefixe, fenetre] = ids.get('directives-summary').children;
  assert.equal(prefixe.className, 'project-ideas-prefix');
  assert.equal(prefixe.textContent, 'Votre directive:');
  assert.equal(fenetre.className, 'project-ideas-window');
  const [piste] = fenetre.children;
  const exemples = piste.children.slice(0, -1).map((exemple) => exemple.textContent);
  const copie = piste.children.at(-1);
  assert.equal(piste.className, 'project-ideas-track');
  assert.equal(exemples[0], 'une carte de jeu de rôle en monde ouvert');
  assert.equal(exemples[1], 'une application collaborative de recherche en sources ouvertes');
  assert.equal(exemples[2], 'une méta-analyse scientifique sur le cancer du sein');
  assert.ok(exemples.every((exemple) => !exemple.includes('directive:')));
  assert.equal(new Set(exemples).size, 6);
  assert.equal(copie.textContent, exemples[0]);
  assert.equal(copie.attributes.get('aria-hidden'), 'true');
  assert.equal(ids.get('directives-toggle').hidden, true);
  const [keyInput, keySeparator, oauthButton] = ids.get('key-zone').children[0].children;
  assert.equal(keyInput.id, 'openrouter-key');
  assert.equal(keySeparator.textContent, 'ou');
  assert.equal(oauthButton.id, 'connect-openrouter');
  assert.equal(ids.get('preview-mode').checked, false);
  assert.equal(ids.get('preview-mode-label').textContent, 'Aperçu avant ajout');
  assert.equal(ids.get('work-label').textContent, 'Contribuer');
  assert.equal(ids.get('prompt').value, '');
  for (const control of [keyInput, oauthButton, ids.get('prompt'), ids.get('work'), ids.get('preview-mode'), ids.get('history-toggle')]) {
    assert.equal(control.disabled, true);
  }
  assert.equal(keyInput.value, '');
  keyInput.value = 'sk-or-fake-demo-test';
  await keyInput.trigger('input');
  await oauthButton.trigger('click');
  ids.get('prompt').value = 'Une contribution de test';
  await ids.get('work').trigger('click');
  assert.deepEqual(requests, [], 'même déclenchés par script, les contrôles démo ne soumettent rien');
  assert.equal(location.href, 'https://true-protocol.vercel.app/connect.html' + search);

  const tailles = [];
  const page = { clientHeight: 296 };
  const popup = {
    ...context.window,
    opener: {},
    outerHeight: 296,
    screen: { availHeight: 700 },
    resizeBy(largeur, ecart) {
      tailles.push([largeur, ecart]);
      page.clientHeight = Math.min(620, page.clientHeight + ecart);
    },
  };
  popup.parent = popup;
  height = 325.2;
  runInNewContext(connectPageScript, { ...context, window: popup, document: { ...context.document, documentElement: page }, setTimeout: (f, ms) => setTimeout(f, ms / 20), clearTimeout });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(tailles, [[0, 30]], 'outerHeight, faussé par Brave, ne sert pas');
  height = 480;
  onResize();
  onResize();
  await new Promise((r) => setTimeout(r, 60));
  height = 800;
  onResize();
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(tailles, [[0, 30], [0, 154], [0, 220], [0, 80]]);
  assert.equal(mesures.length, 2);
});
