(() => {
  const scriptOrigin = document.currentScript?.src ? new URL(document.currentScript.src).origin : window.location.origin;
  const svgNS = 'http://www.w3.org/2000/svg';
  // Une fenêtre suit la sélection de la page jusqu'à son premier envoi, puis garde son contexte et n'est plus réutilisée.
  let fenetres = [];
  let numero = 0;

  const contexteDe = widget => ({ cell: widget.getAttribute('cell'),
    concept: widget.getAttribute('concept'), anchor: widget.getAttribute('anchor') });

  function envoieContexte({ popup, contexte }) {
    if (!popup.closed) popup.postMessage({ type: 'true:host-cell', ...contexte }, scriptOrigin);
  }

  // Les listes sont gardées une minute par le CDN : après un ajout ou un vote, ce navigateur demande une copie neuve.
  const FRAIS = 'true:frais';
  let dernierAjout = 0;
  try { dernierAjout = Number(localStorage.getItem(FRAIS)) || 0; } catch {}
  function noteAjout() {
    dernierAjout = Date.now();
    try { localStorage.setItem(FRAIS, dernierAjout); } catch {}
  }
  const frais = () => Date.now() - dernierAjout < 180_000 ? { frais: dernierAjout } : {};

  const hotes = new Set();
  let annonce;
  let annonceReduite = false;

  function textesAnnonce(langue) {
    const textes = {
      en: ['1 update waiting', '{n} updates waiting', 'Reload', 'Minimize'],
      es: ['1 novedad pendiente', '{n} novedades pendientes', 'Recargar', 'Minimizar'],
      de: ['1 Neuigkeit verfügbar', '{n} Neuigkeiten verfügbar', 'Neu laden', 'Minimieren'],
      pt: ['1 novidade pendente', '{n} novidades pendentes', 'Recarregar', 'Minimizar'],
      ja: ['新着が1件あります', '新着が{n}件あります', '再読み込み', '最小化'],
    };
    return Object.hasOwn(textes, langue) ? textes[langue]
      : ['1 nouveauté en attente', '{n} nouveautés en attente', 'Recharger', 'Réduire'];
  }

  function creeAnnonce() {
    const element = document.createElement('div');
    element.className = 'true-connect-news';
    const texte = document.createElement('span');
    texte.setAttribute('role', 'status');
    const recharger = document.createElement('button');
    recharger.type = 'button';
    recharger.className = 'true-connect-news-reload';
    recharger.addEventListener('click', () => window.location.reload());
    const reduire = document.createElement('button');
    reduire.type = 'button';
    reduire.addEventListener('click', () => {
      annonceReduite = true;
      afficheNouveautes();
      [...hotes].find(widget => widget.pastille && !widget.pastille.hidden)?.pastille.focus();
    });
    element.append(createLogo(), texte, recharger, reduire);
    document.body.append(element);
    return { element, texte, recharger, reduire };
  }

  function creePastille(widget) {
    const pastille = document.createElement('button');
    pastille.type = 'button';
    pastille.className = 'true-connect-news-count';
    pastille.addEventListener('click', () => {
      annonceReduite = false;
      afficheNouveautes();
      annonce.recharger.focus();
    });
    const rangee = document.createElement('div');
    rangee.className = 'true-connect-row';
    widget.button.before(rangee);
    rangee.append(widget.button, pastille);
    return pastille;
  }

  function afficheNouveautes() {
    let total = 0;
    let suite = '';
    let langue = '';
    for (const widget of hotes) {
      const nombre = widget.nombreNouveautes();
      if (nombre) {
        widget.pastille ??= creePastille(widget);
        const plus = widget.ajoutsSuite ? '+' : '';
        const [un, plusieurs] = textesAnnonce(widget.langue());
        widget.pastille.textContent = `${nombre}${plus}`;
        const titre = nombre === 1 ? un : plusieurs.replace('{n}', `${nombre}${plus}`);
        widget.pastille.setAttribute('aria-label', titre);
        widget.pastille.title = titre;
        total += nombre;
        suite ||= plus;
        langue ||= widget.langue();
      }
      if (widget.pastille) widget.pastille.hidden = !nombre || !annonceReduite;
    }
    if (total) {
      annonce ??= creeAnnonce();
      const [un, plusieurs, recharger, reduire] = textesAnnonce(langue);
      annonce.texte.textContent = total === 1 ? un : plusieurs.replace('{n}', `${total}${suite}`);
      annonce.recharger.textContent = recharger;
      annonce.reduire.textContent = reduire;
    }
    if (annonce) annonce.element.hidden = !total || annonceReduite;
  }

  function createLogo() {
    const logo = document.createElementNS(svgNS, 'svg');
    logo.setAttribute('class', 'true-connect-logo');
    logo.setAttribute('viewBox', '0 0 100 100');
    logo.setAttribute('width', '22');
    logo.setAttribute('height', '22');
    logo.setAttribute('fill', '#79FFE1');
    logo.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', 'M25 8H69L94 33V70L69 94H25L6 74V41H38V84.4H52V74.6H66.7L80 61.3V39.6L66 25.6H9.8ZM52 41V59.2H61.1L64.6 55.7V45.9L59.7 41Z');
    logo.append(path);
    return logo;
  }

  function injectStyles() {
    if (document.getElementById('true-connect-styles')) return;
    const style = document.createElement('style');
    style.id = 'true-connect-styles';
    style.textContent = `
      true-connect{display:inline-block;font-family:Inter,system-ui,sans-serif}
      .true-connect-button{display:inline-flex;align-items:center;gap:.5rem;border:1px solid #69f0c8;background:linear-gradient(135deg,#11271f,#173f34);color:#effff9;border-radius:12px;padding:.85rem 1.05rem;font-weight:750;font-size:1rem;cursor:pointer;box-shadow:0 0 0 1px rgba(121,255,225,.12),0 12px 30px rgba(0,0,0,.25)}
      .true-connect-button--light{border-color:#086653;background:#fff;color:#132b35;box-shadow:0 6px 18px rgba(20,50,60,.14)}
      .true-connect-button--light .true-connect-logo{fill:#086653}
      .true-connect-button:hover{filter:brightness(1.12)}
      .true-connect-logo{flex:none}
      .true-connect-news{position:fixed;z-index:2147483000;top:12px;left:50%;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);display:flex;align-items:center;gap:.6rem;padding:.55rem .65rem .55rem .85rem;border:1px solid #69f0c8;border-radius:14px;background:#11271f;color:#effff9;font:650 .9rem/1.3 Inter,system-ui,sans-serif;box-shadow:0 12px 34px rgba(0,0,0,.4)}
      .true-connect-news button{flex:none;font:inherit;color:inherit;background:transparent;border:1px solid rgba(121,255,225,.45);border-radius:9px;padding:.4rem .65rem;cursor:pointer}
      .true-connect-news .true-connect-news-reload{background:#79ffe1;border-color:#79ffe1;color:#0c2019}
      .true-connect-row{display:inline-flex;align-items:center;gap:8px;max-width:100%}
      .true-connect-news-count{flex:none;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:36px;height:36px;padding:0 6px;border:1px solid #79ffe1;border-radius:18px;background:#79ffe1;color:#0c2019;font:750 .9rem/1 Inter,system-ui,sans-serif;cursor:pointer}
      .true-connect-news[hidden],.true-connect-news-count[hidden]{display:none}
      .true-connect-history{margin-top:.55rem;max-width:24rem;font-size:.85rem;line-height:1.35;overflow-wrap:anywhere}
      .true-connect-history h3{margin:0;font:inherit;font-weight:700}
      .true-connect-history-list{max-height:10rem;overflow:auto;list-style:none;margin:.35rem 0;padding:0}
      .true-connect-history-list li{padding:.25rem 0;border-bottom:1px solid color-mix(in srgb,currentColor 20%,transparent)}
      .true-connect-history button{font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:.35rem;padding:.2rem .45rem;cursor:pointer}
      .true-connect-scene{position:relative;width:min(32rem,90vw);max-width:100%;height:clamp(12rem,45vw,22rem);margin-top:.75rem;overflow:hidden;pointer-events:none}
      .true-connect-scene iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
    `;
    document.head.append(style);
  }

  class TrueConnect extends HTMLElement {
    static observedAttributes = ['label', 'cell', 'concept', 'anchor', 'project', 'repo', 'demo', 'render', 'data-theme'];

    attributeChangedCallback(name) {
      if (name === 'data-theme') this.appliqueTheme();
      if (name === 'label' && this.labelElement) this.labelElement.textContent = this.labelText();
      if (['cell', 'concept', 'anchor'].includes(name)) {
        for (const fenetre of fenetres) {
          if (fenetre.widget !== this || fenetre.engagee) continue;
          fenetre.contexte = contexteDe(this);
          envoieContexte(fenetre);
        }
      }
      if (this.scene && ['project', 'repo', 'demo', 'render'].includes(name)) {
        this.refreshScene(true);
        this.refreshHistory(true);
      }
    }

    // L'attribut data-theme du site hôte passe avant le réglage « Thème » de true.md.
    theme() {
      const choix = this.getAttribute('data-theme');
      return choix === 'light' || choix === 'dark' ? choix : this.themeProjet;
    }

    appliqueTheme() {
      if (this.button) this.button.className = `true-connect-button${this.theme() === 'light' ? ' true-connect-button--light' : ''}`;
    }

    labelText() {
      return this.getAttribute('label') || 'Contribuer avec TRUE Protocol';
    }

    langue() {
      return (this.lang || document.documentElement?.lang || '').split('-')[0];
    }

    // L'historique peut contenir les contributions publiées depuis cette page : on ne les compte pas deux fois.
    nombreNouveautes() {
      if (this.getAttribute('render') !== 'host') return 0;
      return Math.max(this.publiees?.size ?? 0, this.ajouts ?? 0);
    }

    compteAjouts(items, suite) {
      if (!this.connues) {
        this.connues = new Set(items.map(item => item.slug));
        return;
      }
      const premiereConnue = items.findIndex(item => this.connues.has(item.slug));
      this.ajouts = premiereConnue < 0 ? items.length : premiereConnue;
      this.ajoutsSuite = premiereConnue < 0 && suite;
      afficheNouveautes();
    }

    refreshWhenVisible = () => {
      if (!document.hidden) {
        this.refreshScene();
        this.refreshHistory();
      }
    };

    historyLabels() {
      const labels = {
        en: ['Recent contributions', 'Load more', 'Anonymous contributor'],
        es: ['Contribuciones recientes', 'Cargar más', 'Colaborador anónimo'],
        de: ['Neueste Beiträge', 'Mehr laden', 'Anonymer Beitrag'],
        pt: ['Contribuições recentes', 'Carregar mais', 'Colaborador anónimo'],
        ja: ['最近の投稿', 'もっと読み込む', '匿名の投稿者'],
      };
      const language = this.langue();
      return Object.hasOwn(labels, language) ? labels[language] : ['Dernières contributions', 'Charger plus', 'Contributeur anonyme'];
    }

    async refreshHistory(clear = false, more = false) {
      this.historyRequest?.abort();
      if (clear) {
        this.history.hidden = true;
        this.historyItems = [];
        this.historyCursor = null;
        this.connues = this.publiees = this.themeProjet = undefined;
        this.ajouts = 0;
        this.ajoutsSuite = false;
        afficheNouveautes();
      }
      const project = this.getAttribute('project') || this.getAttribute('repo');
      if (!project || this.hasAttribute('demo') || (more && !this.historyCursor)) return;
      const request = new AbortController();
      this.historyRequest = request;
      const timeout = setTimeout(() => request.abort(), 6500);
      this.historyMore.disabled = true;
      try {
        const params = new URLSearchParams({ project, view: 'history', ...frais() });
        if (more) params.set('before', this.historyCursor);
        const response = await fetch(`${scriptOrigin}/api/contributions?${params}`, {
          signal: request.signal, credentials: 'omit',
        });
        if (response.status === 409 && more && !request.signal.aborted) {
          this.refreshHistory();
          return;
        }
        if (!response.ok) return;
        const { items, next, theme } = await response.json();
        if (request.signal.aborted || !Array.isArray(items) || !items.every(item =>
          typeof item?.slug === 'string' && typeof item?.name === 'string' && typeof item?.author === 'string')) return;
        if (theme === 'light' || theme === 'dark') this.themeProjet = theme;
        this.appliqueTheme();
        const [heading, loadMore, anonymous] = this.historyLabels();
        if (more) {
          const known = new Set(this.historyItems.map(item => item.slug));
          const added = items.filter(item => !known.has(item.slug));
          this.historyItems.push(...added);
          this.historyList.append(...added.map(renderItem));
        } else {
          this.compteAjouts(items, typeof next === 'string');
          this.historyItems = items;
          this.historyList.replaceChildren(...items.map(renderItem));
        }
        function renderItem({ name, author }) {
          const row = document.createElement('li');
          const known = author === 'contributeur-web' ? '' : author;
          const signed = name === 'Anonyme' ? !known : known.split('#')[0] === name;
          row.textContent = signed ? known || anonymous : `${name} — ${author || anonymous}`;
          return row;
        }
        this.historyHeading.textContent = heading;
        this.historyMore.textContent = loadMore;
        this.historyCursor = typeof next === 'string' ? next : null;
        this.historyMore.hidden = !this.historyCursor;
        this.history.hidden = !this.historyItems.length;
      } catch {
        // A temporary outage does not hide already loaded history.
      } finally {
        clearTimeout(timeout);
        if (this.historyRequest === request) this.historyMore.disabled = false;
      }
    }

    async refreshScene(clear = false) {
      if (!this.scene) return;
      this.sceneRequest?.abort();
      if (clear) {
        this.scene.replaceChildren();
        this.scene.hidden = true;
        this.sceneRevision = undefined;
      }
      const project = this.getAttribute('project') || this.getAttribute('repo');
      if (!project || this.hasAttribute('demo') || this.getAttribute('render') === 'host') return;
      const request = new AbortController();
      this.sceneRequest = request;
      const timeout = setTimeout(() => request.abort(), 6500);
      try {
        const response = await fetch(`${scriptOrigin}/api/contributions?${new URLSearchParams({ project, ...frais() })}`, {
          signal: request.signal, credentials: 'omit',
        });
        if (!response.ok) return;
        const { contributions } = await response.json();
        if (request.signal.aborted || !Array.isArray(contributions) ||
          !contributions.every(c => typeof c?.html === 'string' && typeof c?.css === 'string')) return;
        const revision = JSON.stringify(contributions);
        if (revision === this.sceneRevision) return;
        const frames = contributions.map(({ html, css, document: isolated, scripts }) => {
          if (typeof isolated === 'string') {
            const frame = document.createElement('iframe');
            frame.setAttribute('sandbox', scripts ? 'allow-scripts' : '');
            frame.setAttribute('referrerpolicy', 'no-referrer');
            if (scripts) frame.style.pointerEvents = 'auto';
            frame.srcdoc = isolated;
            return frame;
          }
          const fragment = document.createElement('template');
          fragment.innerHTML = html;
          for (const node of fragment.content.querySelectorAll('meta, base, link, script, iframe, frame, object, embed, form, template')) node.remove();
          const frame = document.createElement('iframe');
          frame.setAttribute('sandbox', '');
          frame.setAttribute('referrerpolicy', 'no-referrer');
          frame.tabIndex = -1;
          frame.srcdoc = '<!doctype html><meta charset="utf-8">'
            + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
            + '<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style>'
            + `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>${fragment.innerHTML}`;
          return frame;
        });
        this.scene.replaceChildren(...frames);
        this.scene.hidden = !frames.length;
        this.sceneRevision = revision;
      } catch {
        // Keep the last visible scene if GitHub or the network is unavailable.
      } finally {
        clearTimeout(timeout);
      }
    }

    connectedCallback() {
      injectStyles();
      hotes.add(this);
      document.addEventListener('visibilitychange', this.refreshWhenVisible);
      if (this.rendered) {
        this.refreshScene();
        this.refreshHistory();
        return;
      }
      this.rendered = true;
      const button = document.createElement('button');
      this.button = button;
      button.type = 'button';
      this.appliqueTheme();
      this.labelElement = document.createElement('span');
      this.labelElement.textContent = this.labelText();
      button.append(createLogo(), this.labelElement);
      this.open = ({ camera = false } = {}) => {
        const params = new URLSearchParams();
        const projet = this.getAttribute('project');
        const repo = this.getAttribute('repo');
        const contexte = this.getAttribute('context');
        const demo = this.hasAttribute('demo');
        if (this.lang) params.set('lang', this.lang);
        if (demo) {
          params.set('demo', '1');
        }
        else if (projet) params.set('project', projet);
        else if (repo) params.set('repo', repo);
        const theme = this.theme();
        if (theme === 'light' || (theme && !demo)) params.set('theme', theme);
        if (contexte) params.set('ctx', contexte);
        if (!demo) params.set('hostOrigin', window.location.origin);
        if (camera && !demo) params.set('camera', '1');
        fenetres = fenetres.filter(({ popup }) => !popup.closed);
        const nom = fenetres.find(({ engagee }) => !engagee)?.nom ?? `true-connect-${Date.now()}-${++numero}`;
        const decalage = fenetres.length ? `,left=${window.screenX + 40 * fenetres.length},top=${window.screenY + 40 * fenetres.length}` : '';
        const popup = window.open(`${scriptOrigin}/connect.html?${params}`, nom, (camera ? 'width=500,height=720' : 'width=500,height=360') + decalage);
        fenetres = fenetres.filter(fenetre => fenetre.nom !== nom);
        if (popup) fenetres.push({ popup, nom, widget: this, contexte: contexteDe(this), engagee: false });
      };
      button.addEventListener('click', () => this.open());
      this.scene = document.createElement('div');
      this.scene.className = 'true-connect-scene';
      this.scene.setAttribute('aria-hidden', 'true');
      this.scene.inert = true;
      this.scene.hidden = true;
      this.history = document.createElement('section');
      this.history.className = 'true-connect-history';
      this.history.hidden = true;
      this.historyItems = [];
      this.historyHeading = document.createElement('h3');
      this.historyList = document.createElement('ul');
      this.historyList.className = 'true-connect-history-list';
      this.historyList.tabIndex = 0;
      this.historyMore = document.createElement('button');
      this.historyMore.type = 'button';
      this.historyMore.addEventListener('click', () => this.refreshHistory(false, true));
      this.history.append(this.historyHeading, this.historyList, this.historyMore);
      this.append(button, this.history, this.scene);
      this.refreshScene();
      this.refreshHistory();
    }

    disconnectedCallback() {
      hotes.delete(this);
      afficheNouveautes();
      document.removeEventListener('visibilitychange', this.refreshWhenVisible);
      this.sceneRequest?.abort();
      this.historyRequest?.abort();
    }
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== scriptOrigin || !event.source) return;
    const fenetre = fenetres.find(({ popup }) => popup === event.source);
    // Après un rechargement de la page, ses fenêtres encore ouvertes ne sont reconnues que par leur opener.
    if (!fenetre && event.source.opener !== window) return;
    const data = event.data || {};
    if (data.type === 'true:host-ready' && fenetre) envoieContexte(fenetre);
    if (data.type === 'true:engagee' && fenetre) fenetre.engagee = true;
    if (data.type === 'true:merged') {
      noteAjout();
      const widgets = fenetre ? [fenetre.widget] : [...document.querySelectorAll('true-connect')];
      for (const widget of widgets) {
        (widget.publiees ??= new Set()).add(data.numero);
        widget.refreshScene();
        widget.refreshHistory();
      }
      afficheNouveautes();
    }
  });

  if (!customElements.get('true-connect')) customElements.define('true-connect', TrueConnect);
})();
