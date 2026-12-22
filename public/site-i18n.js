import { languages, translations } from './site-translations.js';

const storageKey = 'true-site-language';
const french = {
  widgetButton: 'Contribuer avec TRUE Protocol',
  copied: 'Copié',
  copyFailed: 'Échec de la copie',
};

export function chooseLanguage(query, stored) {
  return [query, stored].find(lang => languages.includes(lang)) || 'fr';
}

export function initSiteLanguage(doc, browser) {
  const picker = doc.getElementById('site-language');
  const frame = doc.querySelector('.widget-preview');
  const widget = doc.querySelector('true-connect[demo]');
  const targetUrl = new URL(browser.location.href);
  const entries = Array.from(doc.querySelectorAll('[data-i18n]'), node => ({
    node,
    key: node.dataset.i18n,
    original: Array.from(node.childNodes),
    slots: Array.from(node.children),
  }));
  const attributes = Object.entries({ label: 'aria-label', title: 'title', placeholder: 'placeholder' })
    .flatMap(([suffix, attr]) => Array.from(doc.querySelectorAll(`[data-i18n-${suffix}]`), node => ({
      node, attr, key: node.getAttribute(`data-i18n-${suffix}`), original: node.getAttribute(attr),
    })));
  let stored;
  try { stored = browser.localStorage.getItem(storageKey); } catch {}

  let lang;
  function text(key) {
    return translations[key]?.[languages.indexOf(lang) - 1] ?? french[key];
  }
  function apply(next) {
    lang = next;
    doc.documentElement.lang = lang;
    picker.value = lang;
    for (const { node, key, original, slots } of entries) {
      const value = text(key);
      node.replaceChildren(...(value === undefined ? original : value.split(/\{(\d+)\}/).map((part, i) => (
        i % 2 ? slots[Number(part)] : part
      ))));
    }
    for (const { node, attr, key, original } of attributes) {
      node.setAttribute(attr, text(key) ?? original);
    }
    widget.setAttribute('label', text('widgetButton'));
    widget.setAttribute('lang', lang);
    const src = lang === 'fr' ? '/connect.html?demo=1' : `/connect.html?demo=1&lang=${lang}`;
    if (frame.getAttribute('src') !== src) frame.setAttribute('src', src);
  }

  async function copy(button, content) {
    let key;
    try {
      await browser.navigator.clipboard.writeText(content);
      key = 'copied';
    } catch {
      key = 'copyFailed';
    }
    const entry = entries.find(({ node }) => node === button);
    button.textContent = text(key);
    browser.setTimeout(() => {
      if (button.textContent === text(key)) button.replaceChildren(...(
        text(entry.key) === undefined ? entry.original : [text(entry.key)]
      ));
    }, 1400);
  }
  browser.TrueSiteI18n = { copy };
  for (const button of doc.querySelectorAll('[data-copy-target]')) {
    button.addEventListener('click', () => copy(button, doc.getElementById(button.dataset.copyTarget).textContent));
  }

  const initial = chooseLanguage(targetUrl.searchParams.get('lang'), stored);
  apply(initial);
  if (languages.includes(targetUrl.searchParams.get('lang'))) {
    try { browser.localStorage.setItem(storageKey, initial); } catch {}
  }
  picker.addEventListener('change', () => {
    if (!languages.includes(picker.value)) return;
    apply(picker.value);
    try { browser.localStorage.setItem(storageKey, lang); } catch {}
    targetUrl.searchParams.set('lang', lang);
    browser.history.replaceState(null, '', targetUrl);
  });
}

if (typeof document !== 'undefined') initSiteLanguage(document, window);
