// Sur un dépôt GitHub qui contient true.md, propose de contribuer.
const presences = new Map();
let hote;

function depotAffiche() {
  const [compte, nom] = location.pathname.split('/').filter(Boolean);
  return /^[\w-]+$/.test(compte ?? '') && /^[\w.-]+$/.test(nom ?? '') ? `${compte}/${nom}` : '';
}

function contientTrueMd(repo) {
  if (!presences.has(repo)) {
    // Un dépôt vide répond 200 pour n'importe quel fichier ; seul un fichier présent redirige vers son contenu.
    presences.set(repo, fetch(`/${repo}/raw/HEAD/true.md`, { method: 'HEAD', redirect: 'manual' }).then(r => r.type === 'opaqueredirect', () => { presences.delete(repo); return false; }));
  }
  return presences.get(repo);
}

function bouton(repo) {
  const element = document.createElement('div');
  const racine = element.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `button { position: fixed; z-index: 2147483000; right: 20px; bottom: 20px; min-height: 44px; padding: 0 18px;
    border: 1px solid #0b3b31; border-radius: 22px; background: #79ffe1; color: #06231c; font: 700 14px system-ui, sans-serif;
    box-shadow: 0 6px 20px #0005; cursor: pointer; } button:focus-visible { outline: 3px solid #155483; outline-offset: 2px; }`;
  const action = document.createElement('button');
  action.type = 'button';
  action.textContent = chrome.i18n.getMessage('contribuer');
  action.addEventListener('click', () => {
    const adresse = new URL('https://true-protocol.vercel.app/connect.html');
    adresse.search = new URLSearchParams({ repo: `https://github.com/${repo}`, lang: chrome.i18n.getMessage('langue') });
    window.open(adresse, '_blank', 'popup,width=500,height=720');
  });
  racine.append(style, action);
  return element;
}

async function actualise() {
  const repo = depotAffiche();
  if (hote?.repo === repo && hote.element.isConnected) return;
  hote?.element.remove();
  hote = null;
  if (!repo || !await contientTrueMd(repo) || depotAffiche() !== repo || hote) return;
  hote = { repo, element: bouton(repo) };
  document.documentElement.append(hote.element);
}

// GitHub change de page sans recharger.
navigation.addEventListener('navigatesuccess', actualise);
actualise();
