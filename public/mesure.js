(() => {
  // Le retour de connexion porte un code secret : ni cette page ni aucun paramètre d'adresse ne partent vers la mesure.
  const retour = new URLSearchParams(location.search).has('code') || location.pathname === '/github/callback';
  if (location.hostname !== 'true-protocol.vercel.app' || window.top !== window || retour) return;
  window.va = (...appel) => { (window.vaq = window.vaq || []).push(appel); };
  window.va('beforeSend', evenement => {
    const { origin, pathname } = new URL(evenement.url);
    return { ...evenement, url: origin + pathname };
  });
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.append(script);
})();
