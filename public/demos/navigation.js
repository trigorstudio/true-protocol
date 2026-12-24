import { chooseLanguage, initLanguagePicker } from '../site-i18n.js';
import { languages, translations } from '../site-translations.js';

const storageKey = 'true-site-language';
const options = [['fr','fr','Français'], ['en','gb','English'], ['es','es','Español'], ['de','de','Deutsch'], ['pt','pt','Português'], ['ja','jp','日本語']];

export function initDemoLanguage(doc, browser) {
  const url = new URL(browser.location.href);
  let saved;
  try { saved = browser.localStorage.getItem(storageKey); } catch {}
  const query = url.searchParams.get('lang');
  const lang = chooseLanguage(query, saved);
  const index = languages.indexOf(lang) - 1;
  doc.documentElement.lang = lang;
  const back = doc.querySelector('.demo-back a');
  back.textContent = translations.backDemos[index] ?? back.textContent;
  back.search = `?lang=${lang}`;
  for (const widget of doc.querySelectorAll('true-connect')) {
    widget.setAttribute('lang', lang);
    widget.setAttribute('label', translations.widgetButton[index] ?? 'Contribuer avec TRUE Protocol');
  }
  if (languages.includes(query)) {
    try { browser.localStorage.setItem(storageKey, lang); } catch {}
  }
  back.insertAdjacentHTML('afterend', `
    <div class="language-picker" id="language-picker">
      <span id="language-label" class="visually-hidden">${translations.language[index] ?? 'Langue du site'}</span>
      <button type="button" class="button language-toggle" id="site-language" aria-labelledby="language-label language-value" aria-haspopup="listbox" aria-controls="language-options" aria-expanded="false">
        <img id="language-flag" alt="" width="18" height="12"><span id="language-value"></span>
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg>
      </button>
      <ul class="language-options" id="language-options" role="listbox" aria-labelledby="language-label" hidden>
        ${options.map(([code, flag, name]) => `<li role="option" data-lang="${code}" lang="${code}" tabindex="-1"><img src="/flags/${flag}.svg" alt="" width="18" height="12"><span>${name}</span></li>`).join('')}
      </ul>
    </div>`);
  initLanguagePicker(doc, next => {
    if (next === lang) return;
    url.searchParams.set('lang', next);
    browser.location.assign(url);
  })(lang);
  return lang;
}

export const language = typeof document === 'undefined' ? 'fr' : initDemoLanguage(document, window);
