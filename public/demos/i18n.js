import { languages } from '../site-translations.js';
import { language } from './navigation.js';

export function translator(rows, lang = language) {
  const index = languages.indexOf(lang);
  const messages = new Map(rows.map(row => [row[0], row[index] ?? row[0]]));
  return (source, ...values) => {
    const message = messages.get(source) ?? source;
    return values.length ? message.replace(/\{(\d+)\}/g, (slot, i) => values[i] ?? slot) : message;
  };
}

export function translatePage(t, doc = document) {
  doc.title = t(doc.title);
  for (const element of doc.body.querySelectorAll(':not(.demo-back, .demo-back *, script, style)')) {
    for (const attribute of ['aria-label', 'placeholder', 'title']) {
      if (element.hasAttribute(attribute)) element.setAttribute(attribute, t(element.getAttribute(attribute)));
    }
    for (const child of element.childNodes) {
      if (child.nodeType === 3 && child.data.trim()) {
        child.data = child.data.replace(child.data.trim(), match => t(match));
      }
    }
  }
}
