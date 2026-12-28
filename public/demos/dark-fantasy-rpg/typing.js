const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Writes a line letter by letter. Screen readers get the whole sentence at once.
export function typeText(element, text, { delay = 24, onStep = () => {} } = {}) {
  const spoken = document.createElement('span'), shown = document.createElement('span');
  spoken.className = 'sr-only'; spoken.textContent = text;
  shown.setAttribute('aria-hidden', 'true');
  element.append(spoken, shown);
  const letters = Array.from(text);
  let count = 0, timer, resolve;
  const done = new Promise(r => { resolve = r; });
  const finish = () => { clearInterval(timer); shown.textContent = text; onStep(); resolve(); };
  if (reduced()) finish();
  else timer = setInterval(() => {
    shown.textContent += letters[count++] ?? '';
    onStep();
    if (count >= letters.length) finish();
  }, delay);
  return { done, finish, stop() { clearInterval(timer); resolve(); } };
}
