export function pageLayout({ width, height, items, gap = 12, minimum = 180, maxColumns = 3 }) {
  const columns = Math.max(1, Math.min(maxColumns, items, Math.floor((width + gap) / (minimum + gap))));
  const rows = Math.max(1, Math.min(Math.ceil(items / columns), Math.floor((height + gap) / (minimum + gap))));
  const capacity = columns * rows;
  return { columns, capacity, count: Math.max(1, Math.ceil(items / capacity)),
    side: Math.max(1, Math.floor(Math.min((width - gap * (columns - 1)) / columns, (height - gap * (rows - 1)) / rows, 340))) };
}

if (typeof document !== 'undefined') {
// Keep every card reachable without growing the document or shrinking it unreadably.
const labels = {
  fr: ['Page précédente', 'Page suivante', 'Pages'], en: ['Previous page', 'Next page', 'Pages'],
  es: ['Página anterior', 'Página siguiente', 'Páginas'], de: ['Vorherige Seite', 'Nächste Seite', 'Seiten'],
  pt: ['Página anterior', 'Página seguinte', 'Páginas'], ja: ['前のページ', '次のページ', 'ページ'],
}[document.documentElement.lang] || ['Previous page', 'Next page', 'Pages'];

for (const area of document.querySelectorAll('[data-pages]')) {
  const grid = area.querySelector('[data-page-grid]');
  const nav = document.createElement('nav');
  nav.className = 'page-nav';
  nav.setAttribute('aria-label', labels[2]);
  const previous = document.createElement('button'), next = document.createElement('button');
  const counter = document.createElement('output');
  previous.type = next.type = 'button';
  previous.textContent = '←'; next.textContent = '→';
  previous.setAttribute('aria-label', labels[0]); next.setAttribute('aria-label', labels[1]);
  nav.append(previous, counter, next); area.after(nav);
  let page = 0, known = new Set();
  function render() {
    const { width, height } = area.getBoundingClientRect();
    if (!width || !height) return;
    const items = [...grid.children].filter(el => el.matches(area.dataset.pages));
    const gap = parseFloat(getComputedStyle(grid).gap) || 0;
    const minimum = Number(area.dataset.pageMin) || 180;
    const { columns, capacity, count, side } = pageLayout({ width, height, items: items.length, gap, minimum, maxColumns: Number(area.dataset.pageColumns) || 3 });
    const keys = items.map(el => el.dataset.widget || el.dataset.character || el.querySelector('img')?.getAttribute('src') || el.textContent);
    const added = known.size ? keys.findIndex(key => !known.has(key)) : -1;
    if (added >= 0) page = Math.floor(added / capacity);
    page = Math.min(page, count - 1);
    grid.style.setProperty('--page-side', `${Math.max(1, side)}px`);
    grid.style.gridTemplateColumns = `repeat(${columns}, var(--page-side))`;
    grid.style.gridAutoRows = 'var(--page-side)';
    items.forEach((el, i) => { el.hidden = Math.floor(i / capacity) !== page; });
    nav.setAttribute('aria-hidden', String(count === 1));
    previous.disabled = count === 1 || page === 0;
    next.disabled = count === 1 || page === count - 1;
    counter.textContent = `${page + 1} / ${count}`;
    known = new Set(keys);
  }
  previous.onclick = () => { page--; render(); };
  next.onclick = () => { page++; render(); };
  new MutationObserver(render).observe(grid, { childList: true });
  new ResizeObserver(render).observe(area);
  render();
}

}
