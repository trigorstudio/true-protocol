(() => {
  const FORMATS = ['fichier', 'camera', 'ia', 'javascript', 'sons', 'apercu'];

  // Formats cochés → réglages lus par la fenêtre TRUE et écrits dans true.md.
  function lisFormats(coches = FORMATS) {
    const a = nom => coches.includes(nom);
    const photo = a('fichier') || a('camera');
    const reinterpretees = photo && a('reinterpretees');
    const sources = { fichier: a('fichier'), camera: a('camera'), ia: a('ia') && !reinterpretees };
    return {
      images: reinterpretees ? 'reinterpretees' : photo || sources.ia ? 'oui' : 'non',
      sources, javascript: a('javascript'), sons: a('javascript') && a('sons'), apercu: a('apercu'), texteImages: a('texte'),
    };
  }

  // Les demandes des visiteurs sont traduites dans la langue où le créateur utilise le site.
  const langueCreateur = () => ({ en: 'anglais', es: 'espagnol', de: 'allemand', pt: 'portugais', ja: 'japonais' })[globalThis.document?.documentElement?.lang] ?? 'français';

  const listeConseils = texte => texte.split('\n').map(ligne => ligne.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim().slice(0, 160)).filter(Boolean).slice(0, 8);

  function genereTrueMd(nature = '', nom = 'Mon projet', coches = undefined, promptDefaut = '', conseils = '') {
    const { images, sources, javascript, sons, apercu, texteImages } = lisFormats(coches);
    const prompt = promptDefaut.trim().replace(/\s+/g, ' ');
    const etapes = listeConseils(conseils);
    const noms = { fichier: 'fichier', camera: 'caméra', ia: 'IA' };
    const permises = Object.keys(noms).filter(source => sources[source]).map(source => noms[source]).join(', ');
    const ouiNon = valeur => (valeur ? 'oui' : 'non');
    const description = nature.trim().replace(/\s+/g, ' ');
    return [
      `# true.md — ${nom}`,
      '',
      '## Nature du projet',
      '',
      description ? `Description : ${description}` : 'Préserver le but et les fonctionnalités du projet existant.',
      '',
      '## Public et modération (obligatoire)',
      '',
      '- **PEGI** : 7',
      '- **Permissivité** : Strict',
      `- **Images** : ${images === 'non' ? 'non' : images === 'reinterpretees' ? `réinterprétées (${permises})` : permises}`,
      `- **JavaScript** : ${ouiNon(javascript)}`,
      `- **Sons** : ${ouiNon(sons)}`,
      `- **Aperçu avant ajout** : ${ouiNon(apercu)}`,
      `- **Texte dans les images** : ${ouiNon(texteImages)}`,
      `- **Langue du créateur** : ${langueCreateur()}`,
      ...(prompt ? [`- **Prompt par défaut** : ${prompt}`] : []),
      '- **Grossièretés** : non',
      '- **Violence** : non',
      '- **Peur / horreur** : non',
      '- **Sexualisation** : non',
      '- **Pornographie** : non',
      '- **Drogues / alcool** : non',
      '- **Jeux d’argent** : non',
      '- **Discrimination / haine** : non',
      '',
      ...(etapes.length ? ['## Conseils au contributeur', '', ...etapes.map((texte, i) => `${i + 1}. ${texte}`), ''] : []),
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

  function nomDepot(nom) {
    return nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '').slice(0, 100).toLowerCase();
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

    initCreation();
    initInstallation(natureInput, ouvreModal);
  }

  function initCreation() {
    const openBtn = document.getElementById('open-new-project');
    const modal = document.getElementById('new-project-modal');
    if (!openBtn || !modal) return;
    const key = 'true_pending_project';
    const nameInput = document.getElementById('new-project-name');
    const natureInput = document.getElementById('new-project-nature');
    const promptInput = document.getElementById('new-project-prompt');
    const visibility = document.getElementById('new-project-visibility');
    const submit = document.getElementById('new-project-submit');
    const pageLinks = { online: document.getElementById('new-project-page'), manual: document.getElementById('new-project-pages') };
    const result = document.getElementById('new-project-result');
    const installLink = document.getElementById('new-project-install');
    const messages = document.querySelectorAll('#new-project-status [data-state]');
    let project;
    const tipsInput = document.getElementById('new-project-tips');
    const formats = initFormats(promptInput, tipsInput);
    const simulation = initSimulation({ nameInput, natureInput, promptInput, tipsInput, visibility, modal, show, submit, formats });

    function show(state, url, pageUrl) {
      for (const message of messages) message.hidden = message.dataset.state !== state;
      installLink.hidden = state !== 'install';
      submit.hidden = !simulation.ready() || ['install', 'created', 'online', 'manual', 'no-page', 'incomplete'].includes(state);
      submit.disabled = state === 'pending';
      result.hidden = !url || new URL(url).origin !== 'https://github.com';
      if (!result.hidden) result.href = url;
      for (const [name, link] of Object.entries(pageLinks)) {
        link.hidden = name !== state || !/^https?:\/\//.test(pageUrl);
        if (!link.hidden) link.href = pageUrl;
      }
    }

    function depart(href, pending) {
      const state = window.crypto.randomUUID();
      const destination = new URL(href, window.location.href);
      destination.searchParams.set('state', state);
      window.localStorage.setItem(key, JSON.stringify({ ...pending, state }));
      window.location.assign(destination.href);
    }

    openBtn.addEventListener('click', () => modal.showModal());
    document.getElementById('close-new-project').addEventListener('click', () => modal.close());
    modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });

    document.getElementById('new-project-form').addEventListener('submit', event => {
      event.preventDefault();
      if (!simulation.ready()) return simulation.run();
      const name = nameInput.value.trim().replace(/\s+/g, ' ');
      const nature = natureInput.value.trim();
      if (!nomDepot(name)) return show('name');
      try {
        depart('/api/create-project', { name, nature, private: visibility.value === 'private', prompt: promptInput.value, tips: tipsInput?.value ?? '', formats: formats.get() });
      } catch {
        show('error');
      }
    });

    installLink.addEventListener('click', event => {
      event.preventDefault();
      try {
        depart(installLink.href, { ...project, installed: true });
      } catch {
        show('error');
      }
    });

    const url = new URL(window.location.href);
    if (url.pathname !== '/github/callback') return;
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    try {
      project = JSON.parse(window.localStorage.getItem(key));
    } catch {}
    if (!state || project?.state !== state) return;
    window.localStorage.removeItem(key);
    for (const name of ['code', 'installation_id', 'state', 'setup_action', 'error', 'error_description', 'error_uri']) {
      url.searchParams.delete(name);
    }
    window.history.replaceState(null, '', url);
    nameInput.value = project.name;
    natureInput.value = project.nature;
    visibility.value = project.private ? 'private' : 'public';
    promptInput.value = project.prompt ?? '';
    if (tipsInput) tipsInput.value = project.tips ?? '';
    formats.set(project.formats);
    simulation.allow();
    modal.showModal();
    if (!code) return show('authorization');
    return create(code);

    async function create(code) {
      show('pending');
      try {
        const response = await window.fetch('/api/create-project', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            code, name: nomDepot(project.name), title: project.name, private: project.private === true,
            lang: document.documentElement.lang, description: project.nature,
            content: genereTrueMd(project.nature, project.name, project.formats, project.prompt, project.tips),
          }),
        });
        const data = await response.json();
        if (response.ok) {
          if (data.action === 'install' && project.installed) return show('authorization');
          if (!['install', 'created', 'online', 'manual', 'no-page', 'incomplete'].includes(data.action)) throw new Error('Invalid creation result');
          return show(data.action, data.url, data.pageUrl);
        }
        show({
          'creation-forbidden': 'permission', 'name-unavailable': 'name', 'missing-configuration': 'unavailable',
          'authorization-required': 'authorization', 'invalid-oauth-code': 'authorization',
        }[data.error] || 'error', data.url);
      } catch {
        show('error');
      }
    }
  }

  // Les cases cochées règlent la fausse fenêtre TRUE affichée à côté.
  function initFormats(promptInput, tipsInput) {
    const inputs = [...document.querySelectorAll('#new-project-formats [data-format]')];
    const frame = document.getElementById('new-project-window');
    const listeners = [];
    const box = name => inputs.find(input => input.dataset.format === name);
    const get = () => inputs.filter(input => input.checked && !input.disabled).map(input => input.dataset.format);
    function refresh() {
      if (!inputs.length) return;
      box('texte').disabled = !box('ia').checked && !box('reinterpretees').checked;
      const photo = box('fichier').checked || box('camera').checked;
      box('reinterpretees').disabled = !photo;
      box('ia').disabled = photo && box('reinterpretees').checked;
      box('sons').disabled = !box('javascript').checked;
      frame.contentWindow?.postMessage({ type: 'true:demo-formats', formats: { ...lisFormats(get()), promptDefaut: promptInput.value.trim(), conseils: listeConseils(tipsInput?.value ?? '') } }, '*');
    }
    for (const input of inputs) input.addEventListener('change', () => { refresh(); listeners.forEach(listen => listen()); });
    window.addEventListener?.('message', event => {
      if (!frame?.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null') return;
      const height = event.data?.height;
      if (event.data?.type === 'true:demo-height' && Number.isSafeInteger(height) && height > 0) frame.style.height = `${height + 2}px`;
    });
    frame?.addEventListener('load', refresh);
    promptInput?.addEventListener('input', refresh);
    tipsInput?.addEventListener('input', refresh);
    refresh();
    return {
      get, onChange: listen => listeners.push(listen),
      set(names) {
        if (!Array.isArray(names)) return;
        for (const input of inputs) input.checked = names.includes(input.dataset.format);
        refresh();
      },
    };
  }

  // Avant toute création : le projet vide, puis avec 1, 2 et 3 ajouts générés comme de vraies contributions.
  function initSimulation({ nameInput, natureInput, promptInput, tipsInput, visibility, modal, show, submit, formats }) {
    const KEY = 'true.openrouter.persist', SESSION = 'true.openrouter.session', PENDING = 'true.simulation';
    const button = document.getElementById('new-project-simulate');
    const zone = document.getElementById('new-project-simulation');
    const scene = document.getElementById('new-project-scene');
    const steps = document.querySelectorAll('#new-project-steps [data-step]');
    const stepName = document.getElementById('new-project-step-name');
    let ready = false, running = false, run = 0, additions = [];

    function display(step) {
      for (const tab of steps) {
        tab.disabled = Number(tab.dataset.step) > additions.length;
        tab.setAttribute('aria-pressed', String(Number(tab.dataset.step) === step));
      }
      scene.querySelectorAll('iframe').forEach((frame, i) => { frame.hidden = i >= step; });
      stepName.textContent = step ? additions[step - 1].name : '';
    }
    function reset() {
      run++; ready = false; running = false; additions = [];
      zone.hidden = true; submit.hidden = true; button.disabled = false;
    }
    function storedKey() {
      try { return window.localStorage.getItem(KEY) || window.sessionStorage.getItem(SESSION) || ''; } catch { return ''; }
    }
    function forgetKey() {
      try { window.localStorage.removeItem(KEY); window.sessionStorage.removeItem(SESSION); } catch {}
    }
    async function connect() {
      const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const verifier = encode(window.crypto.getRandomValues(new Uint8Array(32)));
      const challenge = encode(new Uint8Array(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
      window.sessionStorage.setItem(PENDING, JSON.stringify({
        verifier, name: nameInput.value, nature: natureInput.value, visibility: visibility.value, prompt: promptInput.value, tips: tipsInput?.value ?? '', formats: formats.get(),
      }));
      const url = new URL('https://openrouter.ai/auth');
      url.search = new URLSearchParams({
        callback_url: `${window.location.origin}/?simulation=1`, code_challenge: challenge,
        code_challenge_method: 'S256', key_label: 'TRUE protocol', limit: '10',
      });
      window.location.assign(url.href);
    }
    function settle(state) {
      ready = true; running = false; button.disabled = false;
      show(state);
      (state === 'simulated' ? zone : document.getElementById('new-project-status')).scrollIntoView?.({ block: 'nearest' });
    }
    async function simulate() {
      if (running) return;
      const name = nameInput.value.trim(), nature = natureInput.value.trim();
      if (!nomDepot(name) || nature.length < 3) return show('describe');
      const key = storedKey();
      if (!key) return connect().catch(() => settle('simulation-key'));
      reset();
      const current = run;
      const title = document.createElement('strong');
      title.textContent = name;
      scene.replaceChildren(title);
      zone.hidden = false; button.disabled = true; running = true;
      display(0); show('simulating');
      try {
        while (additions.length < 3) {
          const response = await window.fetch('/api/simulate-project', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-openrouter-key': key },
            body: JSON.stringify({
              content: genereTrueMd(nature, name, formats.get()), lang: document.documentElement.lang,
              previous: additions.map(({ name, html, css }) => ({ name, html, css })),
            }),
          });
          const addition = await response.json().catch(() => ({}));
          if (current !== run) return;
          if (!response.ok || typeof addition.document !== 'string') {
            if (response.status === 401) forgetKey();
            return settle([401, 402, 403].includes(response.status) ? 'simulation-key' : 'simulation-error');
          }
          const frame = document.createElement('iframe');
          frame.setAttribute('sandbox', addition.scripts ? 'allow-scripts' : '');
          frame.setAttribute('referrerpolicy', 'no-referrer');
          frame.tabIndex = -1;
          frame.srcdoc = addition.document;
          scene.append(frame);
          additions.push(addition);
          display(additions.length);
        }
        settle('simulated');
      } catch {
        if (current === run) settle('simulation-error');
      }
    }
    async function resume() {
      const url = new URL(window.location.href);
      if (url.searchParams.get('simulation') !== '1') return;
      const code = url.searchParams.get('code');
      let pending;
      try { pending = JSON.parse(window.sessionStorage.getItem(PENDING)); window.sessionStorage.removeItem(PENDING); } catch {}
      window.history.replaceState(null, '', url.pathname);
      if (!pending) return;
      nameInput.value = pending.name; natureInput.value = pending.nature; visibility.value = pending.visibility;
      promptInput.value = pending.prompt ?? '';
      if (tipsInput) tipsInput.value = pending.tips ?? '';
      formats.set(pending.formats);
      modal.showModal();
      try {
        const response = await window.fetch('/api/openrouter-auth', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ code, code_verifier: pending.verifier, code_challenge_method: 'S256' }),
        });
        const { key } = await response.json();
        if (!response.ok || !key) throw new Error('refused');
        window.sessionStorage.setItem(SESSION, key);
      } catch { return settle('simulation-key'); }
      return simulate();
    }
    button.addEventListener('click', simulate);
    for (const tab of steps) tab.addEventListener('click', () => display(Number(tab.dataset.step)));
    const outdated = () => { if (ready || running) { reset(); show(''); } };
    for (const input of [nameInput, natureInput]) input.addEventListener('input', outdated);
    formats.onChange(outdated);
    Promise.resolve().then(resume);
    return { ready: () => ready, run: simulate, allow() { ready = true; } };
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
