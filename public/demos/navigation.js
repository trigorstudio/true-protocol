import { chooseLanguage } from '/site-i18n.js';
import { languages, translations } from '/site-translations.js';

const params = new URLSearchParams(location.search);
let saved;
try { saved = localStorage.getItem('true-site-language'); } catch {}
const language = chooseLanguage(params.get('lang'), saved);
const back = document.querySelector('.demo-back a');
back.textContent = translations.backDemos[languages.indexOf(language) - 1] ?? back.textContent;
back.lang = language;
back.search = `?lang=${language}`;
document.querySelector('true-connect')?.setAttribute('lang', language);
