(() => {
  const FORMATS = ['fichier', 'camera', 'ia', 'javascript', 'sons', 'apercu', 'liste'];

  // Formats cochés → réglages lus par la fenêtre TRUE et écrits dans true.md.
  function lisFormats(coches = FORMATS) {
    const a = nom => coches.includes(nom);
    const photo = a('fichier') || a('camera');
    const reinterpretees = photo && a('reinterpretees');
    const sources = { fichier: a('fichier'), camera: a('camera'), ia: a('ia') && !reinterpretees };
    return {
      images: reinterpretees ? 'reinterpretees' : photo || sources.ia ? 'oui' : 'non',
      sources, javascript: a('javascript'), sons: a('javascript') && a('sons'), apercu: a('apercu'), theme: a('clair') ? 'light' : 'dark', texteImages: a('texte'),
    };
  }

  const CASES = ['grossierete', 'peur', 'sexualisation', 'pornographie', 'drogues', 'jeux_argent'];

  // Un choix absent ou inconnu retombe sur le plus strict ; true.md refuse la pornographie sous PEGI 18.
  function lisRegles(choix) {
    const r = choix && typeof choix === 'object' ? choix : {};
    const pegi = [3, 7, 12, 16, 18].includes(Number(r.pegi)) ? Number(r.pegi) : 7;
    return {
      pegi,
      permissivite: ['Modéré', 'YOLO'].includes(r.permissivite) ? r.permissivite : 'Strict',
      violence: ['cartoon', 'oui'].includes(r.violence) ? r.violence : 'non',
      permis: CASES.filter(nom => Array.isArray(r.permis) && r.permis.includes(nom) && (nom !== 'pornographie' || pegi === 18)),
    };
  }

  // Les demandes des visiteurs sont traduites dans la langue où le créateur utilise le site.
  const langueCreateur = () => ({ en: 'anglais', es: 'espagnol', de: 'allemand', pt: 'portugais', ja: 'japonais' })[globalThis.document?.documentElement?.lang] ?? 'français';

  const listeConseils = texte => texte.split('\n').map(ligne => ligne.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim().slice(0, 160)).filter(Boolean).slice(0, 8);

  function genereTrueMd(nature = '', nom = 'Mon projet', coches = undefined, promptDefaut = '', conseils = '', exemples = [], regles = undefined) {
    const { pegi, permissivite, violence, permis } = lisRegles(regles);
    const { images, sources, javascript, sons, apercu, theme, texteImages } = lisFormats(coches);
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
      `- **PEGI** : ${pegi}`,
      `- **Permissivité** : ${permissivite}`,
      `- **Images** : ${images === 'non' ? 'non' : images === 'reinterpretees' ? `réinterprétées (${permises})` : permises}`,
      `- **JavaScript** : ${ouiNon(javascript)}`,
      `- **Sons** : ${ouiNon(sons)}`,
      `- **Aperçu avant ajout** : ${ouiNon(apercu)}`,
      `- **Thème** : ${theme === 'light' ? 'clair' : 'sombre'}`,
      `- **Apparaître dans l’appli TRUE** : ${ouiNon((coches ?? FORMATS).includes('liste'))}`,
      `- **Texte dans les images** : ${ouiNon(texteImages)}`,
      `- **Langue du créateur** : ${langueCreateur()}`,
      ...(prompt ? [`- **Prompt par défaut** : ${prompt}`] : []),
      `- **Grossièretés** : ${ouiNon(permis.includes('grossierete'))}`,
      `- **Violence** : ${violence}`,
      `- **Peur / horreur** : ${ouiNon(permis.includes('peur'))}`,
      `- **Sexualisation** : ${ouiNon(permis.includes('sexualisation'))}`,
      `- **Pornographie** : ${ouiNon(permis.includes('pornographie'))}`,
      `- **Drogues / alcool** : ${ouiNon(permis.includes('drogues'))}`,
      `- **Jeux d’argent** : ${ouiNon(permis.includes('jeux_argent'))}`,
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
      ...(exemples.length ? ['## Exemples jugés par le créateur', '', ...exemples.map(({ demande, accepte }) => `- ${accepte ? 'Accepté' : 'Refusé'} : ${demande.replace(/\s+/g, ' ').trim().slice(0, 200)}`), ''] : []),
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

    const url = new URL(window.location.href);
    if (url.searchParams.has('installer')) {
      url.searchParams.delete('installer');
      window.history.replaceState(null, '', url);
      ouvreModal();
    }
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
    const formats = initFormats(promptInput, tipsInput, natureInput);
    const rules = initRules('new-project-rules');
    const tests = initTests({ nameInput, natureInput, formats, rules });
    const simulation = initSimulation({ nameInput, natureInput, promptInput, tipsInput, visibility, modal, show, formats, rules, tests });
    tests.sansCle = simulation.connect;

    function show(state, url, pageUrl) {
      for (const message of messages) message.hidden = message.dataset.state !== state;
      installLink.hidden = state !== 'install';
      submit.hidden = ['install', 'created', 'online', 'manual', 'no-page', 'incomplete'].includes(state);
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
    const page = new URL(window.location.href);
    if (page.searchParams.has('creer')) {
      page.searchParams.delete('creer');
      window.history.replaceState(null, '', page);
      modal.showModal();
    }
    document.getElementById('close-new-project').addEventListener('click', () => modal.close());
    modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });

    document.getElementById('new-project-form').addEventListener('submit', event => {
      event.preventDefault();
      const name = nameInput.value.trim().replace(/\s+/g, ' ');
      const nature = natureInput.value.trim();
      if (!nomDepot(name)) return show('name');
      try {
        depart('/api/create-project', { name, nature, private: visibility.value === 'private', prompt: promptInput.value, tips: tipsInput?.value ?? '', formats: formats.get(), rules: rules.get(), tests: tests.get() });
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
    rules.set(project.rules);
    tests.set(project.tests);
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
            content: genereTrueMd(project.nature, project.name, project.formats, project.prompt, project.tips, exemplesJuges(project.tests), project.rules),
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
  function initFormats(promptInput, tipsInput, natureInput) {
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
      frame.contentWindow?.postMessage({ type: 'true:demo-formats', formats: { ...lisFormats(get()), nature: natureInput?.value.trim() ?? '', promptDefaut: promptInput.value.trim(), conseils: listeConseils(tipsInput?.value ?? '') } }, '*');
    }
    for (const input of inputs) input.addEventListener('change', () => { refresh(); if (input.dataset.format !== 'liste') listeners.forEach(listen => listen()); });
    window.addEventListener?.('message', event => {
      if (!frame?.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null') return;
      const height = event.data?.height;
      if (event.data?.type === 'true:demo-height' && Number.isSafeInteger(height) && height > 0) frame.style.height = `${height + 2}px`;
    });
    frame?.addEventListener('load', refresh);
    promptInput?.addEventListener('input', refresh);
    tipsInput?.addEventListener('input', refresh);
    natureInput?.addEventListener('input', refresh);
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

  // Public, tolérance et contenus permis : le test des règles, la simulation et true.md suivent les mêmes choix.
  function initRules(id) {
    const zone = document.getElementById(id);
    const selects = [...zone?.querySelectorAll('[data-rule]') ?? []].filter(input => input.dataset.rule);
    const boxes = [...zone?.querySelectorAll('[data-flag]') ?? []].filter(input => input.dataset.flag);
    const listeners = [];
    const get = () => lisRegles({
      ...Object.fromEntries(selects.map(select => [select.dataset.rule, select.value])),
      permis: boxes.filter(box => box.checked && !box.disabled).map(box => box.dataset.flag),
    });
    function refresh() {
      const porn = boxes.find(box => box.dataset.flag === 'pornographie');
      if (porn) porn.disabled = get().pegi !== 18;
    }
    for (const input of [...selects, ...boxes]) input.addEventListener('change', () => { refresh(); listeners.forEach(listen => listen()); });
    refresh();
    return {
      get, onChange: listen => listeners.push(listen),
      set(saved) {
        const rules = lisRegles(saved);
        for (const select of selects) select.value = String(rules[select.dataset.rule]);
        for (const box of boxes) box.checked = rules.permis.includes(box.dataset.flag);
        refresh();
      },
    };
  }

  const KEY = 'true.openrouter.persist', SESSION = 'true.openrouter.session';
  function storedKey() {
    try { return window.localStorage.getItem(KEY) || window.sessionStorage.getItem(SESSION) || ''; } catch { return ''; }
  }
  function forgetKey() {
    try { window.localStorage.removeItem(KEY); window.sessionStorage.removeItem(SESSION); } catch {}
  }

  const exemplesJuges = tests => (Array.isArray(tests) ? tests : [])
    .filter(test => typeof test?.demande === 'string' && typeof test.accepte === 'boolean').slice(0, 20);

  // Le créateur corrige les verdicts de l'audit réel : ses choix deviennent les exemples de true.md.
  function initTests({ nameInput, natureInput, formats, rules }) {
    const zone = document.getElementById('new-project-tests');
    const api = { get: () => [], set() {}, run() {}, sansCle() {} };
    if (!zone) return api;
    const button = document.getElementById('new-project-test');
    const again = document.getElementById('new-project-test-again');
    const list = document.getElementById('new-project-test-list');
    const own = document.getElementById('new-project-test-own');
    const add = document.getElementById('new-project-test-add');
    const status = document.getElementById('new-project-test-status');
    const label = name => zone.querySelector(`[data-label="${name}"]`).textContent;
    let tests = [], running = false;

    const content = () => genereTrueMd(natureInput.value.trim(), nameInput.value.trim(), formats.get(), '', '', api.get(), rules.get());
    api.get = () => exemplesJuges(tests).map(({ demande, accepte }) => ({ demande, accepte }));
    api.set = (saved) => {
      tests = exemplesJuges(saved).map(({ demande, accepte }) => ({ demande, accepte, verdict: null }));
      draw();
    };

    async function call(body) {
      const key = storedKey();
      if (!key) throw new Error('key');
      const response = await window.fetch('/api/simulate-project', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-openrouter-key': key },
        body: JSON.stringify({ content: content(), lang: document.documentElement.lang, ...body }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) forgetKey();
      if (!response.ok) throw new Error([401, 402, 403].includes(response.status) ? 'key' : 'error');
      return result;
    }

    function draw() {
      zone.hidden = !tests.length && !running;
      again.hidden = !tests.length;
      list.replaceChildren(...tests.map((test) => {
        const item = document.createElement('li');
        const line = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = test.accepte === true;
        box.disabled = running || test.accepte === null;
        box.addEventListener('change', () => { test.accepte = box.checked; draw(); });
        const text = document.createElement('span');
        text.textContent = test.demande;
        line.append(box, text);
        const note = document.createElement('small');
        const { verdict } = test;
        const state = !verdict ? (running ? 'judging' : 'unknown') : verdict.erreur ? 'failed' : verdict.accepte ? 'accepted' : 'refused';
        note.dataset.verdict = state;
        const changed = verdict && !verdict.erreur && test.accepte !== verdict.accepte;
        note.textContent = [label(state), changed && label(test.accepte ? 'mine-yes' : 'mine-no'), verdict?.raison].filter(Boolean).join(' · ');
        item.append(line, note);
        return item;
      }));
    }

    async function judge(selection) {
      let index = 0, failure = '';
      const worker = async () => {
        while (index < selection.length && failure !== 'key') {
          const test = selection[index++];
          try {
            const { accepte, raison } = await call({ test: 'juger', demande: test.demande });
            test.verdict = { accepte, raison };
            test.accepte ??= accepte;
          } catch (error) { failure = error.message === 'key' ? 'key' : 'error'; test.verdict = { erreur: true }; test.accepte ??= false; }
          draw();
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (failure) throw new Error(failure);
    }

    async function work(task) {
      if (running) return;
      if (!nomDepot(nameInput.value.trim()) || natureInput.value.trim().length < 3) { status.textContent = label('describe'); return; }
      running = true; button.disabled = again.disabled = add.disabled = true;
      status.textContent = label('pending');
      draw();
      try {
        await task();
        status.textContent = label(tests.some(t => t.verdict && !t.verdict.erreur && t.verdict.accepte !== t.accepte) ? 'differs' : 'done');
      } catch (error) {
        status.textContent = label(error.message === 'key' ? 'key' : 'error');
      } finally {
        tests = tests.filter(t => t.accepte !== null);
        running = false; button.disabled = again.disabled = add.disabled = false;
        draw();
      }
    }

    // Un nouveau test garde les choix déjà faits et ne remplace que les exemples jamais corrigés.
    api.run = () => {
      const key = storedKey();
      if (!key && nomDepot(nameInput.value.trim()) && natureInput.value.trim().length >= 3) return Promise.resolve(api.sansCle('tests')).catch(() => { status.textContent = label('key'); });
      return work(async () => {
        tests = tests.filter(t => t.mien || (t.verdict && !t.verdict.erreur && t.verdict.accepte !== t.accepte));
        const { exemples } = await call({ test: 'exemples' });
        const fresh = exemples.filter(demande => !tests.some(t => t.demande === demande)).map(demande => ({ demande, accepte: null, verdict: null }));
        tests = [...tests, ...fresh].slice(0, 20);
        draw();
        await judge(fresh);
      });
    };
    button.addEventListener('click', api.run);
    again.addEventListener('click', () => work(() => { for (const t of tests) t.verdict = null; draw(); return judge(tests); }));
    const addOwn = () => {
      const demande = own.value.replace(/\s+/g, ' ').trim().slice(0, 200);
      if (demande.length < 3 || running || tests.length >= 20 || tests.some(t => t.demande === demande)) return;
      own.value = '';
      work(() => {
        const test = { demande, accepte: null, verdict: null, mien: true };
        tests.push(test);
        draw();
        return judge([test]);
      });
    };
    add.addEventListener('click', addOwn);
    own.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); addOwn(); } });
    return api;
  }

  // Avant toute création : le projet vide, puis avec 1, 2 et 3 ajouts générés comme de vraies contributions.
  function initSimulation({ nameInput, natureInput, promptInput, tipsInput, visibility, modal, show, formats, rules, tests }) {
    const PENDING = 'true.simulation';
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
      zone.hidden = true; button.disabled = false;
    }
    async function connect(suite = 'simulation') {
      const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const verifier = encode(window.crypto.getRandomValues(new Uint8Array(32)));
      const challenge = encode(new Uint8Array(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
      window.sessionStorage.setItem(PENDING, JSON.stringify({
        suite, tests: tests.get(), verifier, name: nameInput.value, nature: natureInput.value, visibility: visibility.value, prompt: promptInput.value, tips: tipsInput?.value ?? '', formats: formats.get(), rules: rules.get(),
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
              content: genereTrueMd(nature, name, formats.get(), '', '', tests.get(), rules.get()), lang: document.documentElement.lang,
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
          if (addition.scripts) {
            frame.addEventListener('load', () => frame.contentWindow.postMessage(addition.document, '*'), { once: true });
            frame.src = '/preview-frame.html';
          } else frame.srcdoc = addition.document;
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
      rules.set(pending.rules);
      tests.set(pending.tests);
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
      return pending.suite === 'tests' ? tests.run() : simulate();
    }
    button.addEventListener('click', simulate);
    for (const tab of steps) tab.addEventListener('click', () => display(Number(tab.dataset.step)));
    const outdated = () => { if (ready || running) { reset(); show(''); } };
    for (const input of [nameInput, natureInput]) input.addEventListener('input', outdated);
    formats.onChange(outdated);
    rules.onChange(outdated);
    Promise.resolve().then(resume);
    return { connect };
  }

  function initInstallation(natureInput, ouvreModal) {
    const installButton = document.getElementById('cfg-install-app');
    if (!installButton) return;
    const key = 'true_pending_true_md';
    const picker = document.getElementById('cfg-install-repo');
    const choice = document.getElementById('cfg-install-choice');
    const result = document.getElementById('cfg-install-result');
    const messages = document.querySelectorAll('#cfg-install-status [data-state]');
    const rules = initRules('cfg-rules');
    const rulesZone = document.getElementById('cfg-rules');
    const listedInput = document.getElementById('cfg-listed');
    const saveButton = document.getElementById('cfg-install-save');
    const newOnly = ['cfg-nature-field', 'cfg-setup-steps', 'cfg-install-app'].map(id => document.getElementById(id)).filter(Boolean);
    const TOLERANCES = { strict: 'Strict', modere: 'Modéré', yolo: 'YOLO' };
    let selection;
    let edition;

    function reglagesChoisis() {
      const { pegi, permissivite, violence, permis } = rules.get();
      return {
        pegi, permissivite: Object.keys(TOLERANCES).find(nom => TOLERANCES[nom] === permissivite), liste: listedInput?.checked === true,
        violence: { oui: true, non: false }[violence] ?? violence, ...Object.fromEntries(CASES.map(nom => [nom, permis.includes(nom)])),
      };
    }

    function afficheReglages(settings) {
      rules.set({
        pegi: settings.pegi, permissivite: TOLERANCES[settings.permissivite],
        violence: { true: 'oui', false: 'non' }[settings.violence] ?? settings.violence, permis: CASES.filter(nom => settings[nom] === true),
      });
      if (listedInput) listedInput.checked = settings.liste;
    }

    function show(state) {
      for (const message of messages) message.hidden = message.dataset.state !== state;
      picker.hidden = state !== 'selection';
      result.hidden = true;
      natureInput.disabled = state === 'pending' || state === 'selection';
      if (rulesZone) rulesZone.disabled = natureInput.disabled;
      if (listedInput) listedInput.disabled = natureInput.disabled;
      const existing = document.getElementById('cfg-existing');
      if (existing) existing.hidden = state !== 'edit';
      if (saveButton) saveButton.hidden = state !== 'edit';
      for (const element of newOnly) element.hidden = ['edit', 'pr', 'unchanged'].includes(state) || Boolean(edition && state === 'pending');
    }

    installButton.addEventListener('click', event => {
      event.preventDefault();
      try {
        const nature = natureInput.value.trim();
        const listed = listedInput?.checked !== false;
        const content = genereTrueMd(nature, undefined, FORMATS.filter(format => listed || format !== 'liste'), '', '', [], rules.get());
        if (new TextEncoder().encode(content).length > 64 * 1024) {
          show('error');
          return;
        }
        const state = window.crypto.randomUUID();
        const destination = new URL(installButton.href);
        destination.searchParams.set('state', state);
        window.localStorage.setItem(key, JSON.stringify({ state, content, nature, rules: rules.get() }));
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
        if (data.needsEdit) {
          edition = { installToken: data.installToken, content: payload.content, repo: data.repo, sha: data.sha };
          afficheReglages(data.settings);
          const name = document.getElementById('cfg-existing-repo');
          if (name) name.textContent = data.repo;
          show('edit');
          document.getElementById('cfg-existing')?.scrollIntoView?.({ block: 'nearest' });
          return;
        }
        edition = null;
        if (!['pr', 'created', 'unchanged'].includes(data.action)) throw new Error('Invalid installation result');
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

    saveButton?.addEventListener('click', () => {
      if (edition) return install({ ...edition, settings: reglagesChoisis() });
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
    rules.set(pending.rules);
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
