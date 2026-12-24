(() => {
  const scriptOrigin = document.currentScript?.src ? new URL(document.currentScript.src).origin : window.location.origin;
  const svgNS = 'http://www.w3.org/2000/svg';
  let popup;
  let activeWidget;

  function updatePopupContext() {
    if (popup && !popup.closed) {
      popup.postMessage({ type: 'true:host-cell', cell: activeWidget.getAttribute('cell'),
        concept: activeWidget.getAttribute('concept') }, scriptOrigin);
    }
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
      .true-connect-button:hover{filter:brightness(1.12)}
      .true-connect-logo{flex:none}
    `;
    document.head.append(style);
  }

  class TrueConnect extends HTMLElement {
    static observedAttributes = ['label', 'cell', 'concept'];

    attributeChangedCallback(name) {
      if (name === 'label' && this.labelElement) this.labelElement.textContent = this.labelText();
      if ((name === 'cell' || name === 'concept') && this === activeWidget) updatePopupContext();
    }

    labelText() {
      return this.getAttribute('label') || 'Contribuer avec TRUE Protocol';
    }

    connectedCallback() {
      injectStyles();
      if (this.rendered) return;
      this.rendered = true;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'true-connect-button';
      this.labelElement = document.createElement('span');
      this.labelElement.textContent = this.labelText();
      button.append(createLogo(), this.labelElement);
      button.addEventListener('click', () => {
        const params = new URLSearchParams();
        const projet = this.getAttribute('project');
        const repo = this.getAttribute('repo');
        const contexte = this.getAttribute('context');
        const demo = this.hasAttribute('demo');
        if (this.lang) params.set('lang', this.lang);
        if (demo) {
          params.set('demo', '1');
          if (this.getAttribute('data-theme') === 'light') params.set('theme', 'light');
        }
        else if (projet) params.set('project', projet);
        else if (repo) params.set('repo', repo);
        if (contexte) params.set('ctx', contexte);
        if (!demo) params.set('hostOrigin', window.location.origin);
        popup = window.open(`${scriptOrigin}/connect.html?${params}`, 'true-connect', 'width=500,height=360');
        activeWidget = this;
      });
      this.append(button);
    }
  }

  // Après une contribution fusionnée, la fenêtre TRUE renvoie un signal : le site se
  // recharge pour afficher la nouveauté sans que l'utilisateur ait à faire F5.
  window.addEventListener('message', (event) => {
    if (event.origin !== scriptOrigin) return;
    const data = event.data || {};
    if (data.type === 'true:host-ready' && event.source === popup) updatePopupContext();
    if (data.type === 'true:merged') {
      window.location.reload();
    }
  });

  if (!customElements.get('true-connect')) customElements.define('true-connect', TrueConnect);
})();
