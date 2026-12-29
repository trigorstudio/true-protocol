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
