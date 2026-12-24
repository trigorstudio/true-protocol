(() => {
  const DRAPEAUX_CONFIG = [
    { id: 'grossierete', libelle: 'Grossièretés', exemple: 'ex. jurons, insultes ou langage vulgaire' },
    { id: 'violence', libelle: 'Violence', exemple: 'ex. combats sanglants, blessures graves ou gore' },
    { id: 'peur', libelle: 'Peur / horreur', exemple: 'ex. monstres effrayants, ambiance angoissante' },
    { id: 'sexualisation', libelle: 'Sexualisation', exemple: 'ex. tenues suggestives, sous-entendus' },
    { id: 'pornographie', libelle: 'Pornographie', exemple: 'ex. nudité explicite ou scènes sexuelles (impose PEGI 18)' },
    { id: 'drogues', libelle: 'Drogues / alcool', exemple: 'ex. alcool, tabac ou stupéfiants' },
    { id: 'jeux_argent', libelle: 'Jeux d’argent', exemple: 'ex. paris, casino ou mises réelles' },
    { id: 'discrimination', libelle: 'Discrimination / haine', exemple: 'ex. propos haineux, racistes ou harcèlement' },
  ];

  function lignesEnPuces(texte, defaut) {
    const lignes = String(texte || '')
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
      .filter(Boolean);
    const final = lignes.length ? lignes : defaut;
    return final.map((l) => `- ${l}`).join('\n');
  }

  function genereTrueMd(config = {}) {
    const titre = String(config.titre || '').trim() || 'Mon projet';
    const nature = String(config.nature || '').trim() || 'Décrivez ici la nature de votre projet (immuable).';
    const drapeaux = config.drapeaux || {};
    let pegi = [3, 7, 12, 16, 18].includes(Number(config.pegi)) ? Number(config.pegi) : 7;
    if (drapeaux.pornographie) pegi = 18;
    const permissivite = ['Strict', 'Modéré', 'YOLO'].includes(config.permissivite)
      ? config.permissivite
      : 'Strict';
    const fusionAuto = config.fusionAuto ? 'oui' : 'non';

    const lignesDrapeaux = DRAPEAUX_CONFIG
      .map((d) => `- **${d.libelle}** : ${drapeaux[d.id] ? 'oui' : 'non'}`)
      .join('\n');

    const primordiales = lignesEnPuces(config.primordiales, [
      'Respecter la nature du projet et enrichir l’existant sans le détériorer.',
    ]);
    const secondaires = lignesEnPuces(config.secondaires, [
      'Privilégier des apports légers, clairs et faciles à maintenir.',
    ]);
    const interdictions = lignesEnPuces(config.interdictions, [
      'Aucun lien externe malveillant, publicité ou contenu dépassant la classification PEGI.',
    ]);

    return [
      `# true.md — ${titre}`,
      '',
      '## Nature du projet',
      '',
      nature,
      '',
      '## Public et modération (obligatoire)',
      '',
      `- **PEGI** : ${pegi}`,
      `- **Permissivité** : ${permissivite}`,
      `- **Fusion automatique** : ${fusionAuto}`,
      lignesDrapeaux,
      '',
      '## Priorités primordiales',
      '',
      primordiales,
      '',
      '## Priorités secondaires',
      '',
      secondaires,
      '',
      '## Interdictions',
      '',
      interdictions,
      '',
    ].join('\n');
  }

  if (typeof window !== 'undefined') {
    window.TrueConfigurator = { DRAPEAUX_CONFIG, genereTrueMd };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { DRAPEAUX_CONFIG, genereTrueMd };
  }

  if (typeof document === 'undefined') return;

  function init() {
    const openBtn = document.getElementById('open-true-config');
    const footerInstall = document.getElementById('footer-install');
    const modal = document.getElementById('true-config-modal');
    if (!openBtn || !modal) return;

    const closeBtn = document.getElementById('close-true-config');
    const flagsList = document.getElementById('cfg-flags');
    const titleInput = document.getElementById('cfg-title');
    const natureInput = document.getElementById('cfg-nature');
    const pegiSelect = document.getElementById('cfg-pegi');
    const permSelect = document.getElementById('cfg-permissivite');
    const autoMergeInput = document.getElementById('cfg-automerge');
    const primInput = document.getElementById('cfg-primordiales');
    const secInput = document.getElementById('cfg-secondaires');
    const interdInput = document.getElementById('cfg-interdictions');
    const output = document.getElementById('cfg-output');

    const flagInputs = {};
    if (flagsList && !flagsList.childElementCount) {
      for (const d of DRAPEAUX_CONFIG) {
        const label = document.createElement('label');
        label.className = 'cfg-flag-row';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.dataset.flag = d.id;
        flagInputs[d.id] = cb;

        const text = document.createElement('span');
        text.className = 'cfg-flag-text';

        const strong = document.createElement('strong');
        strong.dataset.i18n = d.id;
        strong.textContent = d.libelle;

        const ex = document.createElement('small');
        ex.dataset.i18n = `${d.id}Hint`;
        ex.textContent = d.exemple;

        text.append(strong, ex);
        label.append(cb, text);
        flagsList.append(label);
      }
    }

    function lireConfig() {
      const drapeaux = {};
      for (const d of DRAPEAUX_CONFIG) {
        drapeaux[d.id] = Boolean(flagInputs[d.id]?.checked);
      }
      if (drapeaux.pornographie && pegiSelect && Number(pegiSelect.value) < 18) {
        pegiSelect.value = '18';
      }
      return {
        titre: titleInput?.value || '',
        nature: natureInput?.value || '',
        pegi: Number(pegiSelect?.value || 7),
        permissivite: permSelect?.value || 'Strict',
        fusionAuto: Boolean(autoMergeInput?.checked),
        drapeaux,
        primordiales: primInput?.value || '',
        secondaires: secInput?.value || '',
        interdictions: interdInput?.value || '',
      };
    }

    function majApercu() {
      if (output) output.textContent = genereTrueMd(lireConfig());
    }

    function chargeConfig(config) {
      if (!config) return;
      for (const [input, value] of [
        [titleInput, config.titre], [natureInput, config.nature], [pegiSelect, config.pegi],
        [permSelect, config.permissivite], [primInput, config.primordiales],
        [secInput, config.secondaires], [interdInput, config.interdictions],
      ]) {
        if (input) input.value = value;
      }
      if (autoMergeInput) autoMergeInput.checked = Boolean(config.fusionAuto);
      for (const [id, input] of Object.entries(flagInputs)) {
        input.checked = Boolean(config.drapeaux?.[id]);
      }
    }

    function ouvreModal() {
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.hidden = false;
    }

    modal.addEventListener('input', majApercu);
    modal.addEventListener('change', majApercu);

    function ouvrirConfigurateur() {
      majApercu();
      ouvreModal();
    }

    openBtn.addEventListener('click', ouvrirConfigurateur);
    footerInstall?.addEventListener('click', ouvrirConfigurateur);

    closeBtn?.addEventListener('click', () => {
      if (typeof modal.close === 'function') modal.close();
      else modal.hidden = true;
    });

    modal.addEventListener('click', (event) => {
      if (event.target === modal && typeof modal.close === 'function') modal.close();
    });

    majApercu();
    initInstallation({ modal, output, lireConfig, chargeConfig, ouvreModal });
  }

  function initInstallation({ modal, output, lireConfig, chargeConfig, ouvreModal }) {
    const installButton = document.getElementById('cfg-install-app');
    if (!installButton) return;
    const key = 'true_pending_true_md';
    const picker = document.getElementById('cfg-install-repo');
    const choice = document.getElementById('cfg-install-choice');
    const result = document.getElementById('cfg-install-result');
    const messages = document.querySelectorAll('#cfg-install-status [data-state]');
    const fields = modal.querySelectorAll('.cfg-form, .cfg-directives');
    let selection;

    function show(state) {
      for (const message of messages) message.hidden = message.dataset.state !== state;
      picker.hidden = state !== 'selection';
      result.hidden = true;
      for (const field of fields) field.inert = state === 'pending' || state === 'selection';
    }

    installButton.addEventListener('click', event => {
      event.preventDefault();
      try {
        const config = lireConfig();
        const content = genereTrueMd(config);
        if (new TextEncoder().encode(content).length > 64 * 1024) {
          show('error');
          return;
        }
        const state = window.crypto.randomUUID();
        const destination = new URL(installButton.href);
        destination.searchParams.set('state', state);
        window.localStorage.setItem(key, JSON.stringify({ state, content, config }));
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
    chargeConfig(pending.config);
    output.textContent = pending.content;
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
