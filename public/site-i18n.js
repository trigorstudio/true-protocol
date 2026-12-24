import { languages, translations } from './site-translations.js';

const storageKey = 'true-site-language';
const themeStorageKey = 'true-site-theme';
const french = {
  widgetButton: 'Contribuer avec TRUE Protocol',
  copied: 'Copié',
  copyFailed: 'Échec de la copie',
};

export function chooseLanguage(query, stored) {
  return [query, stored].find(lang => languages.includes(lang)) || 'fr';
}

function initLanguagePicker(doc, onSelect) {
  const picker = doc.getElementById('language-picker');
  const button = doc.getElementById('site-language');
  const list = doc.getElementById('language-options');
  const flag = doc.getElementById('language-flag');
  const value = doc.getElementById('language-value');
  const options = Array.from(list.querySelectorAll('[role="option"]'));
  let selected = 0;
  let active = 0;

  function open(index = selected) {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    active = index;
    options[active].focus();
  }
  function close(restoreFocus = false) {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button.focus();
  }
  function select(option) {
    onSelect(option.dataset.lang);
    close(true);
  }
  button.addEventListener('click', () => list.hidden ? open() : close(true));
  button.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    }
  });
  list.addEventListener('keydown', event => {
    switch (event.key) {
      case 'ArrowDown': open(Math.min(active + 1, options.length - 1)); break;
      case 'ArrowUp': open(Math.max(active - 1, 0)); break;
      case 'Home': open(0); break;
      case 'End': open(options.length - 1); break;
      case 'Enter':
      case ' ': select(options[active]); break;
      case 'Escape': close(true); break;
      case 'Tab': close(true); return;
      default: return;
    }
    event.preventDefault();
  });
  for (const option of options) option.addEventListener('click', () => select(option));
  picker.addEventListener('focusout', event => {
    if (!list.hidden && !picker.contains(event.relatedTarget)) close();
  });
  doc.addEventListener('pointerdown', event => {
    if (!list.hidden && !picker.contains(event.target)) close();
  });

  return lang => {
    selected = options.findIndex(option => option.dataset.lang === lang);
    for (const [index, option] of options.entries()) {
      option.setAttribute('aria-selected', String(index === selected));
    }
    const option = options[selected];
    flag.setAttribute('src', option.querySelector('img').getAttribute('src'));
    value.textContent = option.querySelector('span').textContent;
    value.setAttribute('lang', lang);
  };
}

export function initSiteLanguage(doc, browser) {
  const themeToggle = doc.getElementById('theme-toggle');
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
  let theme = 'dark';
  try {
    if (browser.localStorage.getItem(themeStorageKey) === 'light') theme = 'light';
  } catch {}
  function syncPreview() {
    const params = new URLSearchParams({ demo: '1' });
    if (lang !== 'fr') params.set('lang', lang);
    if (theme === 'light') params.set('theme', theme);
    const src = `/connect.html?${params}`;
    if (frame.getAttribute('src') !== src) frame.setAttribute('src', src);
    widget.setAttribute('data-theme', theme);
  }
  function applyTheme() {
    doc.documentElement.setAttribute('data-theme', theme);
    themeToggle.setAttribute('aria-pressed', String(theme === 'light'));
  }
  function text(key) {
    return translations[key]?.[languages.indexOf(lang) - 1] ?? french[key];
  }
  function apply(next) {
    lang = next;
    doc.documentElement.lang = lang;
    updatePicker(lang);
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
    syncPreview();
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
  for (const button of doc.querySelectorAll('[data-copy-target]')) {
    button.addEventListener('click', () => copy(button, doc.getElementById(button.dataset.copyTarget).textContent));
  }

  const updatePicker = initLanguagePicker(doc, next => {
    apply(next);
    try { browser.localStorage.setItem(storageKey, lang); } catch {}
    targetUrl.searchParams.set('lang', lang);
    browser.history.replaceState(null, '', targetUrl);
  });
  const initial = chooseLanguage(targetUrl.searchParams.get('lang'), stored);
  applyTheme();
  apply(initial);
  themeToggle.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    applyTheme();
    syncPreview();
    try { browser.localStorage.setItem(themeStorageKey, theme); } catch {}
  });
  if (languages.includes(targetUrl.searchParams.get('lang'))) {
    try { browser.localStorage.setItem(storageKey, initial); } catch {}
  }
}

if (typeof document !== 'undefined') initSiteLanguage(document, window);
