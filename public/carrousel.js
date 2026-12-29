const carrousel = document.getElementById('carrousel');
const fleches = [document.getElementById('carrousel-avant'), document.getElementById('carrousel-apres')];
const majFleches = () => {
  fleches[0].disabled = carrousel.scrollLeft < 2;
  fleches[1].disabled = carrousel.scrollLeft + carrousel.clientWidth > carrousel.scrollWidth - 2;
};
fleches.forEach((fleche, i) => fleche.addEventListener('click', () => {
  carrousel.scrollBy({ left: (i ? 1 : -1) * carrousel.clientWidth * .8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}));
carrousel.addEventListener('scroll', majFleches, { passive: true });
new ResizeObserver(majFleches).observe(carrousel);

// La molette fait défiler les cartes. À chaque bout, un nouveau geste rend la main à la page.
let dernierGeste = -Infinity;
carrousel.addEventListener('wheel', event => {
  if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  const fin = carrousel.scrollWidth - carrousel.clientWidth;
  if (fin < 2) return;
  const auBout = event.deltaY < 0 ? carrousel.scrollLeft < 2 : carrousel.scrollLeft > fin - 2;
  if (auBout && event.timeStamp - dernierGeste > 200) return;
  event.preventDefault();
  dernierGeste = event.timeStamp;
  // Sans cela, chaque petit pas d'un pavé tactile sauterait à la carte suivante.
  carrousel.style.scrollSnapType = 'none';
  carrousel.scrollLeft += event.deltaY * [1, 16, carrousel.clientWidth][event.deltaMode];
}, { passive: false });
carrousel.addEventListener('touchstart', () => { carrousel.style.scrollSnapType = ''; }, { passive: true });
