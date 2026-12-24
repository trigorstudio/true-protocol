(() => {
  function genereTrueMd(nature = '') {
    const description = nature.trim().replace(/\s+/g, ' ');
    return [
      '# true.md — Mon projet',
      '',
      '## Nature du projet',
      '',
      description ? `Description : ${description}` : 'Préserver le but et les fonctionnalités du projet existant.',
      '',
      '## Public et modération (obligatoire)',
      '',
      '- **PEGI** : 7',
      '- **Permissivité** : Strict',
      '- **Fusion automatique** : oui',
      '- **Grossièretés** : non',
      '- **Violence** : non',
      '- **Peur / horreur** : non',
      '- **Sexualisation** : non',
      '- **Pornographie** : non',
      '- **Drogues / alcool** : non',
      '- **Jeux d’argent** : non',
      '- **Discrimination / haine** : non',
      '',
      '## Priorités primordiales',
      '',
      '- Respecter la nature du projet et enrichir l’existant sans le détériorer.',
      '',
      '## Priorités secondaires',
      '',
      '- Privilégier des apports légers, clairs et faciles à maintenir.',
      '',
      '## Interdictions',
      '',
      '- Aucun lien externe malveillant, publicité ou contenu dépassant la classification PEGI.',
      '',
    ].join('\n');
  }

  if (typeof window !== 'undefined') {
    window.TrueConfigurator = { genereTrueMd };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { genereTrueMd };
  }

  if (typeof document === 'undefined') return;

  function init() {
    const openBtn = document.getElementById('open-true-config');
    const footerInstall = document.getElementById('footer-install');
    const modal = document.getElementById('true-config-modal');
    if (!openBtn || !modal) return;

    const closeBtn = document.getElementById('close-true-config');
    const natureInput = document.getElementById('cfg-nature');

    function ouvreModal() {
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.hidden = false;
    }

    openBtn.addEventListener('click', ouvreModal);
    footerInstall?.addEventListener('click', ouvreModal);

    closeBtn?.addEventListener('click', () => {
      if (typeof modal.close === 'function') modal.close();
      else modal.hidden = true;
    });

    modal.addEventListener('click', (event) => {
      if (event.target === modal && typeof modal.close === 'function') modal.close();
    });

    initInstallation(natureInput, ouvreModal);
  }

  function initInstallation(natureInput, ouvreModal) {
    const installButton = document.getElementById('cfg-install-app');
    if (!installButton) return;
    const key = 'true_pending_true_md';
    const picker = document.getElementById('cfg-install-repo');
    const choice = document.getElementById('cfg-install-choice');
    const result = document.getElementById('cfg-install-result');
    const messages = document.querySelectorAll('#cfg-install-status [data-state]');
    let selection;

    function show(state) {
      for (const message of messages) message.hidden = message.dataset.state !== state;
      picker.hidden = state !== 'selection';
      result.hidden = true;
      natureInput.disabled = state === 'pending' || state === 'selection';
    }

    installButton.addEventListener('click', event => {
      event.preventDefault();
      try {
        const nature = natureInput.value.trim();
        const content = genereTrueMd(nature);
        if (new TextEncoder().encode(content).length > 64 * 1024) {
          show('error');
          return;
        }
        const state = window.crypto.randomUUID();
        const destination = new URL(installButton.href);
        destination.searchParams.set('state', state);
        window.localStorage.setItem(key, JSON.stringify({ state, content, nature }));
        window.location.assign(destination.href);
      } catch {
        show('error');
      }
    });

    async function install(payload) {
      show('pending');
      try {
        const response = await window.fetch('/api/install-true-md', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          show(response.status === 503 ? 'unavailable'
            : [401, 403].includes(response.status) ? 'authorization' : 'error');
          return;
        }
        const data = await response.json();
        if (data.needsRepoSelection) {
          selection = { installToken: data.installToken, content: payload.content };
          choice.replaceChildren(...data.repositories.map(repo => {
            const option = document.createElement('option');
            option.value = option.textContent = repo;
            return option;
          }));
          show('selection');
          return;
        }
        if (!['pr', 'created'].includes(data.action)) throw new Error('Invalid installation result');
        show(data.action);
        const url = new URL(data.prUrl || data.url);
        if (url.origin === 'https://github.com') {
          result.href = url.href;
          result.hidden = false;
        }
      } catch {
        show('error');
      }
    }

    picker.addEventListener('submit', event => {
      event.preventDefault();
      if (!selection || !choice.value) return;
      const payload = { ...selection, repo: choice.value };
      selection = null;
      return install(payload);
    });

    const url = new URL(window.location.href);
    if (url.pathname !== '/github/callback') return;
    const { searchParams } = url;
    const code = searchParams.get('code');
    const installation_id = searchParams.get('installation_id');
    const state = searchParams.get('state');
    if (!['code', 'installation_id', 'error', 'state'].some(key => searchParams.has(key))) return;
    for (const key of ['code', 'installation_id', 'state', 'setup_action', 'error', 'error_description', 'error_uri']) {
      searchParams.delete(key);
    }
    window.history.replaceState(null, '', url);
    ouvreModal();
    let pending;
    try {
      pending = JSON.parse(window.localStorage.getItem(key));
      if (!state || pending?.state !== state) {
        show('authorization');
        return;
      }
      window.localStorage.removeItem(key);
    } catch {
      show('error');
      return;
    }
    natureInput.value = pending.nature ?? pending.config?.nature ?? '';
    if (!code || !installation_id) {
      show('authorization');
      return;
    }
    return install({ code, installation_id, content: pending.content });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
