(() => {
  const CLE_SESSION = 'true.openrouter.session';
  const CLE_PERSIST = 'true.openrouter.persist';
  const CLE_PKCE_VERIFIER = 'true.openrouter.pkce.verifier';
  const CLE_PKCE_METHOD = 'true.openrouter.pkce.method';
  const CLE_PKCE_RETURN = 'true.openrouter.pkce.return';
  const CLE_HISTORIQUE = 'true.history.v1';
  const CLE_APERCU = 'true.preview-mode';
  const CLE_PHOTO = 'true.pending-photo';
  const CLE_MODE = 'true.window-mode';
  const PHOTO_MAX = 3.9e6;
  const CLE_PSEUDO = 'true.contributor-nickname';

  const params = new URLSearchParams(window.location.search);
  const estDemo = params.get('demo') === '1';
  let promptRestaure = '';
  let ongletRestaure = '';
  if (!estDemo && params.get('code')) {
    let brut = '';
    try {
      brut = window.sessionStorage.getItem(CLE_PKCE_RETURN) || '';
      window.sessionStorage.removeItem(CLE_PKCE_RETURN);
    } catch (error) { /* ignore */ }
    try {
      if (!brut) brut = window.localStorage.getItem(CLE_PKCE_RETURN) || '';
      window.localStorage.removeItem(CLE_PKCE_RETURN);
    } catch (error) { /* ignore */ }
    if (brut) {
      try {
        const etat = JSON.parse(brut);
        const origParams = new URLSearchParams(etat.search || '');
        for (const [k, v] of origParams.entries()) {
          if (k !== 'code' && !params.has(k)) params.set(k, v);
        }
        if (typeof etat.prompt === 'string') promptRestaure = etat.prompt;
        ongletRestaure = etat.onglet;
      } catch (error) { /* ignore */ }
    }
  }

  const repoHistorique = 'trigorstudio/publictest_true';
  function normaliseRepoClient(valeur) {
    if (typeof valeur !== 'string') return '';
    let brut = valeur.trim();
    if (!brut) return '';
    if (/^https?:\/\//i.test(brut)) {
      try {
        const u = new URL(brut);
        if (u.hostname.toLowerCase() !== 'github.com' && u.hostname.toLowerCase() !== 'www.github.com') return '';
        brut = u.pathname.replace(/^\/+|\/+$/g, '');
      } catch (error) {
        return '';
      }
    }
    const parties = brut.split('/').filter(Boolean);
    if (parties.length !== 2) return '';
    const owner = parties[0];
    const nom = parties[1].replace(/\.git$/i, '');
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(nom) || nom === '.' || nom === '..') return '';
    return `${owner}/${nom}`;
  }
  const appliqueTheme = theme => document.documentElement?.setAttribute?.('data-theme', theme === 'light' ? 'light' : 'dark');
  if (['light', 'dark'].includes(params.get('theme'))) appliqueTheme(params.get('theme'));
  let lang = params.get('lang');
  const languesApercu = window.TruePreviewTranslations;
  if (!lang && !estDemo) {
    try { lang = window.localStorage.getItem('true-site-language'); } catch {}
  }
  const locale = languesApercu && Object.hasOwn(languesApercu, lang) ? languesApercu[lang] : null;
  const langueConseils = languesApercu && Object.hasOwn(languesApercu, lang) ? lang : 'fr';
  const traduire = (cle, francais) => locale?.[cle] ?? francais;
  const phrase = window.TruePhrases?.pour(langueConseils) ?? (texte => texte);
  let titreProjet = '';
  const texteContribution = (cle, francais) => languesApercu?.[langueConseils]?.[cle] ?? francais;
  const brutParam = estDemo ? '' : (params.get('project') || params.get('repo') || '');
  const repoNormalise = normaliseRepoClient(brutParam);
  const projectId = params.get('project')
    || (repoNormalise.toLowerCase() === repoHistorique ? 'publictest_true' : repoNormalise);
  const repo = projectId === 'publictest_true' ? repoHistorique : repoNormalise;
  // Données fournies par le site hôte : TRUE les affiche, l'utilisateur ne les modifie pas.
  let contexte = {};
  try {
    contexte = JSON.parse(params.get('ctx') || '{}') || {};
  } catch (error) {
    contexte = {};
  }

  // --- persistance de la clé -------------------------------------------------
  // Mémorisée par défaut dans localStorage pour ce navigateur (plus sessionStorage),
  // avec un bouton « Oublier la clé » pour l'effacer à tout moment.

  function lireStockage() {
    try {
      const persistante = window.localStorage.getItem(CLE_PERSIST);
      if (persistante) return { cle: persistante, origine: 'navigateur' };
      const enSession = window.sessionStorage.getItem(CLE_SESSION);
      if (enSession) return { cle: enSession, origine: 'session' };
    } catch (error) {
      // stockage refusé (navigation privée stricte) : on continue sans persistance
    }
    return { cle: '', origine: '' };
  }

  const restauree = estDemo ? {} : lireStockage();
  let openRouterKey = restauree.cle || '';
  let origine = restauree.origine;
  let memoriser = origine !== 'session';

  function ecrireStockage(cle) {
    try {
      if (cle) window.sessionStorage.setItem(CLE_SESSION, cle);
      else window.sessionStorage.removeItem(CLE_SESSION);
    } catch (error) { /* stockage indisponible */ }
    try {
      if (cle && memoriser) window.localStorage.setItem(CLE_PERSIST, cle);
      else window.localStorage.removeItem(CLE_PERSIST);
    } catch (error) { /* stockage indisponible */ }
  }

  function oublier() {
    openRouterKey = '';
    origine = '';
    memoriser = true;
    ecrireStockage('');
    renderKeyZone(true);
    setStatus(traduire('forgotten', 'Clé effacée de ce navigateur.'), '');
  }

  function encodeBase64Url(bytes) {
    let binaire = '';
    for (let i = 0; i < bytes.length; i += 1) binaire += String.fromCharCode(bytes[i]);
    return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function genereVerificateurPkce() {
    const bytes = new Uint8Array(32);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return encodeBase64Url(bytes);
  }

  async function demarrerConnexionOpenRouter() {
    setStatus('Redirection vers OpenRouter…');
    try {
      const verifier = genereVerificateurPkce();
      let challenge = verifier;
      let method = 'plain';
      if (window.crypto?.subtle && typeof TextEncoder === 'function') {
        const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        challenge = encodeBase64Url(new Uint8Array(digest));
        method = 'S256';
      }
      const etatRetour = JSON.stringify({
        search: window.location.search || '',
        prompt: promptElement ? promptElement.value : '',
        onglet: document.body?.dataset?.onglet,
      });
      try {
        window.sessionStorage.setItem(CLE_PKCE_VERIFIER, verifier);
        window.sessionStorage.setItem(CLE_PKCE_METHOD, method);
        window.sessionStorage.setItem(CLE_PKCE_RETURN, etatRetour);
      } catch (error) { /* ignore */ }
      try {
        window.localStorage.setItem(CLE_PKCE_VERIFIER, verifier);
        window.localStorage.setItem(CLE_PKCE_METHOD, method);
        window.localStorage.setItem(CLE_PKCE_RETURN, etatRetour);
      } catch (error) { /* ignore */ }

      // La photo survit à l'aller-retour OpenRouter, dans cet onglet seulement.
      try { if (photo) window.sessionStorage.setItem(CLE_PHOTO, `${photoSource}|${photo}`); } catch { /* ignore */ }

      const callbackUrl = new URL(window.location.href);
      callbackUrl.search = '';
      const authUrl = new URL('https://openrouter.ai/auth');
      authUrl.searchParams.set('callback_url', callbackUrl.toString());
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', method);
      authUrl.searchParams.set('key_label', 'TRUE protocol');
      authUrl.searchParams.set('limit', '10');
      window.location.href = authUrl.toString();
    } catch (error) {
      setStatus('Impossible de lancer la connexion OpenRouter.', 'error');
    }
  }

  async function finaliserConnexionOpenRouter() {
    const code = params.get('code');
    if (!code) return;
    let verifier = '';
    let method = 'S256';
    try {
      verifier = window.sessionStorage.getItem(CLE_PKCE_VERIFIER) || '';
      method = window.sessionStorage.getItem(CLE_PKCE_METHOD) || method;
      window.sessionStorage.removeItem(CLE_PKCE_VERIFIER);
      window.sessionStorage.removeItem(CLE_PKCE_METHOD);
    } catch (error) { /* ignore */ }
    try {
      if (!verifier) {
        verifier = window.localStorage.getItem(CLE_PKCE_VERIFIER) || '';
        method = window.localStorage.getItem(CLE_PKCE_METHOD) || method;
      }
      window.localStorage.removeItem(CLE_PKCE_VERIFIER);
      window.localStorage.removeItem(CLE_PKCE_METHOD);
    } catch (error) { /* ignore */ }

    try {
      const propre = new URL(window.location.href);
      propre.search = '';
      for (const [k, v] of params.entries()) {
        if (k !== 'code') propre.searchParams.set(k, v);
      }
      window.history?.replaceState?.({}, '', propre.toString());
    } catch (error) { /* ignore */ }

    if (!verifier) {
      setStatus('Session de connexion OpenRouter expirée. Réessayez.', 'error');
      return;
    }

    setStatus('Connexion à OpenRouter…', 'encours');
    try {
      const r = await fetch('/api/openrouter-auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: method }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.key) {
        return setStatus(data.message || 'Connexion OpenRouter refusée.', 'error');
      }
      openRouterKey = data.key;
      memoriser = true;
      origine = 'navigateur';
      ecrireStockage(data.key);
      renderKeyZone();
      setStatus('Connecté via OpenRouter (clé mémorisée sur ce navigateur).', 'ok');
    } catch (error) {
      setStatus('Erreur pendant la connexion OpenRouter.', 'error');
    }
  }

  const lockIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2" stroke="#79ffe1" stroke-width="2"/><rect x="5" y="10" width="14" height="10" rx="2" fill="#173f34" stroke="#79ffe1" stroke-width="1.5"/><path d="M12 14v2" stroke="#bfffe9" stroke-width="2" stroke-linecap="round"/></svg>';
  const connectLoader = document.getElementById('connect-loader');
  const connectContent = document.getElementById('connect-content');
  const repoElement = document.getElementById('repo');
  const keyZone = document.getElementById('key-zone');
  const promptElement = document.getElementById('prompt');
  const nicknameInput = document.getElementById('nickname');
  const workButton = document.getElementById('work');
  const workLabel = document.getElementById('work-label');
  const statusElement = document.getElementById('status');
  const previewModeInput = document.getElementById('preview-mode');
  const previewModeLabel = document.getElementById('preview-mode-label');
  const previewZone = document.getElementById('preview-zone');
  const historyToggle = document.getElementById('history-toggle');
  const historyZone = document.getElementById('history-zone');
  const directivesZone = document.getElementById('directives-zone');
  const directivesSummary = document.getElementById('directives-summary');
  const directivesBadges = document.getElementById('directives-badges');
  directivesBadges?.setAttribute?.('aria-label', phrase('PEGI, permissivité et drapeaux de contenu'));
  const directivesDetails = document.getElementById('directives-details');
  const directivesToggle = document.getElementById('directives-toggle');

  if (estDemo) {
    document.body.classList.add('connect-page--demo');
    if (window.parent !== window) document.body.classList.add('connect-page--embedded-demo');
    if (params.get('leger') === '1') document.body.classList.add('connect-page--leger');
    if (previewModeInput) previewModeInput.checked = false;
  }
  if (locale) {
    if (document.documentElement) document.documentElement.lang = lang;
    document.title = locale.heading;
    const entete = document.getElementById('connect-heading');
    if (entete) entete.textContent = locale.heading;
    const chargement = document.getElementById('connect-loading-label');
    if (chargement) chargement.textContent = locale.loading;
    promptElement.placeholder = locale.prompt;
    promptElement.setAttribute?.('aria-label', locale.prompt);
  }
  if (!estDemo && previewModeInput) {
    try {
      const choix = window.localStorage.getItem(CLE_APERCU);
      if (choix === 'true' || choix === 'false') previewModeInput.checked = choix === 'true';
    } catch {}
  }
  if (!estDemo && nicknameInput) {
    document.getElementById('nickname-zone').hidden = false;
    document.getElementById('nickname-label').textContent = texteContribution('nickname', 'Pseudo public (facultatif)');
    nicknameInput.placeholder = texteContribution('nicknamePlaceholder', 'Votre pseudo');
    try { nicknameInput.value = window.localStorage.getItem(CLE_PSEUDO) || ''; } catch {}
    nicknameInput.addEventListener('input', () => {
      try { window.localStorage.setItem(CLE_PSEUDO, nicknameInput.value); } catch {}
    });
  }
  const imageZone = document.getElementById('image-zone');
  const photoInput = document.getElementById('photo');
  const photoPreview = document.getElementById('photo-preview');
  const imageMode = document.getElementById('image-mode');
  let photo = null;
  let modeImages = 'non';
  let photoFacultative = false;
  let promptDefaut = '';
  let sources = {};
  let photoSource = 'fichier';

  function majImage() {
    if (!imageZone) return;
    imageZone.hidden = modeImages === 'non' || imagesMasquees();
    document.getElementById('image-toggle').hidden = !sources.ia;
    if (!sources.ia) imageMode.checked = false;
    document.getElementById('photo-pick').hidden = !sources.fichier && !photo;
    if (camera?.hidden) cameraOpen.hidden = !sources.camera;
    document.getElementById('image-label').textContent = texteContribution('aiImage', 'Image IA');
    cameraOpen.textContent = texteContribution('camera', 'Caméra');
    document.getElementById('photo-label').textContent = photo ? '×' : texteContribution('photo', '+ Photo');
    document.getElementById('photo-note').textContent = !photo ? ''
      : modeImages === 'reinterpretees' || imageMode.checked
        ? texteContribution('photoPrivate', 'Envoyée à l’IA, jamais publiée')
        : texteContribution('photoPublic', 'Publiée telle quelle');
    photoPreview.hidden = !photo;
    if (photo) photoPreview.src = photo;
  }

  // Redessinée dans le navigateur : les métadonnées de l'original ne quittent pas l'appareil.
  // La taille reste celle de la photo, sauf au-delà de 16 millions de pixels ou des 3 Mo acceptés par TRUE.
  function reduitPhoto(source, width, height) {
    let echelle = Math.min(1, Math.sqrt(16e6 / (width * height)));
    const canvas = document.createElement('canvas');
    do {
      canvas.width = Math.round(width * echelle);
      canvas.height = Math.round(height * echelle);
      canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
      for (const qualite of [0.92, 0.85, 0.75]) {
        photo = canvas.toDataURL('image/jpeg', qualite);
        if (photo.length <= PHOTO_MAX) break;
      }
      echelle *= 0.8;
    } while (photo.length > PHOTO_MAX);
    setStatus('');
  }

  async function choisirPhoto() {
    const fichier = photoInput.files?.[0];
    photoInput.value = '';
    if (!fichier) return;
    try {
      const source = await createImageBitmap(fichier);
      reduitPhoto(source, source.width, source.height);
      photoSource = 'fichier';
    } catch {
      setStatus(texteContribution('photoInvalid', 'Cette photo ne peut pas être lue.'), 'error');
    }
    majImage();
  }

  const camera = document.getElementById('camera');
  const cameraVideo = document.getElementById('camera-video');
  const cameraShoot = document.getElementById('camera-shoot');
  const cameraCount = document.getElementById('camera-count');
  const cameraOpen = document.getElementById('camera-open');
  let cameraFlux = null;
  let cameraDemande = 0;

  function fermeCamera() {
    cameraDemande++;
    cameraFlux?.getTracks().forEach(track => track.stop());
    cameraFlux = null;
    cameraVideo.srcObject = null;
    camera.hidden = true;
    cameraCount.hidden = true;
    cameraCount.replaceChildren();
    cameraOpen.hidden = !sources.camera;
  }

  async function ouvreCamera() {
    fermeCamera();
    const demande = cameraDemande;
    camera.hidden = false;
    cameraOpen.hidden = true;
    cameraShoot.disabled = true;
    setStatus('');
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 } }, audio: false });
      if (demande !== cameraDemande) return flux.getTracks().forEach(track => track.stop());
      cameraFlux = flux;
      cameraVideo.srcObject = flux;
    } catch {
      if (demande !== cameraDemande) return;
      fermeCamera();
      setStatus(texteContribution('cameraDenied', 'Caméra indisponible ou refusée. Autorisez-la dans le navigateur, ou utilisez « + Photo ».'), 'error');
    }
  }

  if (!estDemo && camera) {
    cameraShoot.textContent = texteContribution('cameraShoot', 'Prendre la photo');
    document.getElementById('camera-close').textContent = texteContribution('cameraClose', 'Annuler');
    cameraOpen.addEventListener('click', ouvreCamera);
    document.getElementById('camera-close').addEventListener('click', fermeCamera);
    cameraVideo.addEventListener('loadeddata', () => {
      cameraShoot.disabled = !cameraFlux;
      camera.scrollIntoView({ block: 'end' });
    });
    cameraShoot.addEventListener('click', async () => {
      const demande = cameraDemande;
      cameraShoot.disabled = true;
      cameraCount.hidden = false;
      for (const reste of [3, 2, 1]) {
        const chiffre = document.createElement('span');
        chiffre.textContent = String(reste);
        cameraCount.replaceChildren(chiffre);
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (demande !== cameraDemande) return;
      }
      reduitPhoto(cameraVideo, cameraVideo.videoWidth, cameraVideo.videoHeight);
      photoSource = 'camera';
      fermeCamera();
      majImage();
      promptElement?.focus();
    });
    window.addEventListener('pagehide', fermeCamera);
    try {
      const enAttente = window.sessionStorage.getItem(CLE_PHOTO);
      window.sessionStorage.removeItem(CLE_PHOTO);
      const [, source, image] = /^(camera|fichier)\|(data:image\/jpeg;base64,.+)$/.exec(enAttente ?? '') ?? [];
      if (params.get('code') && image) { photo = image; photoSource = source; }
    } catch { /* ignore */ }
  }

  if (!estDemo && imageZone) {
    photoInput.addEventListener('change', choisirPhoto);
    photoInput.addEventListener('click', event => {
      if (!photo) return;
      event.preventDefault();
      photo = null;
      majImage();
    });
    imageMode.addEventListener('change', majImage);
  }
  // Le mode simple ne montre que la connexion, le prompt et l'envoi, plus la photo si le projet en part.
  const modeToggle = document.getElementById('mode-toggle');
  let simple = !estDemo && Boolean(modeToggle);
  if (simple) try { simple = window.localStorage.getItem(CLE_MODE) !== 'avance'; } catch {}
  function appliqueMode() {
    if (estDemo || !modeToggle) return;
    document.body.dataset.mode = simple ? 'simple' : 'avance';
    modeToggle.hidden = false;
    modeToggle.textContent = simple ? texteContribution('advancedMode', 'Mode avancé') : texteContribution('simpleMode', 'Mode simple');
    majImage();
    majModeApercu();
  }
  function changeMode(versSimple) {
    simple = versSimple;
    if (simple) {
      demandes?.ouvre('contribuer');
      fermeCamera();
    }
    try { window.localStorage.setItem(CLE_MODE, simple ? 'simple' : 'avance'); } catch {}
    appliqueMode();
  }
  modeToggle?.addEventListener('click', () => changeMode(!simple));
  // Un champ masqué ne doit rien envoyer.
  const imagesMasquees = () => simple && modeImages !== 'reinterpretees';
  const demandeImage = () => imagesMasquees() ? {} : ({ ...(photo && { photo, photoSource }), ...(modeImages === 'oui' && imageMode?.checked && { image: true }) });
  const attribution = () => nicknameInput?.value.trim() ? { nickname: nicknameInput.value.trim() } : {};
  let apercuAvant;
  let apercuEnAttente = null;
  let apercuUrl = null;

  repoElement.textContent = estDemo ? traduire('repo', 'votre dépôt GitHub') : repo || projectId || phrase('projet non configuré');

  const aideCle = document.getElementById('key-help');
  const texteAide = document.getElementById('key-help-text');
  if (aideCle && texteAide) {
    document.getElementById('key-help-title').textContent = phrase('C’est quoi OpenRouter ?');
    texteAide.textContent = phrase('OpenRouter est un service qui donne accès à de nombreuses IA avec un seul compte, que vous créditez vous-même.');
  }

  function renderKeyZone(editing = false) {
    keyZone.textContent = '';
    if (aideCle) aideCle.hidden = estDemo || Boolean(openRouterKey && !editing);
    if (openRouterKey && !editing) {
      const barre = document.createElement('div');
      barre.className = 'secure-key-row';
      const box = document.createElement('button');
      box.type = 'button';
      box.className = 'secure-key-box';
      box.innerHTML = `${lockIcon}<span><strong>${traduire('secured', 'Clé OpenRouter sécurisée')}</strong> <small>· ${traduire('editKey', 'Cliquer pour modifier la clé')}</small></span>`;
      box.addEventListener('click', () => renderKeyZone(true));

      const oublierBouton = document.createElement('button');
      oublierBouton.type = 'button';
      oublierBouton.className = 'forget-key';
      oublierBouton.textContent = traduire('forget', 'Oublier la clé');
      oublierBouton.addEventListener('click', oublier);
      barre.append(box, oublierBouton);
      keyZone.append(barre);
      return;
    }

    const row = document.createElement('div');
    row.className = 'key-row';
    const input = document.createElement('input');
    input.id = 'openrouter-key';
    input.type = 'password';
    input.autocomplete = 'off';
    input.placeholder = traduire('key', 'Clé OpenRouter (sk-or-…)');
    input.value = openRouterKey;

    const separateur = document.createElement('span');
    separateur.className = 'key-separator';
    separateur.textContent = traduire('or', 'ou');

    const oauthBtn = document.createElement('button');
    oauthBtn.type = 'button';
    oauthBtn.id = 'connect-openrouter';
    oauthBtn.className = 'openrouter-connect-btn';
    oauthBtn.textContent = traduire('signIn', 'Connexion avec OpenRouter');
    row.append(input, separateur, oauthBtn);
    if (estDemo) {
      input.disabled = true;
      oauthBtn.disabled = true;
      keyZone.append(row);
      return;
    }
    oauthBtn.addEventListener('click', demarrerConnexionOpenRouter);

    const options = document.createElement('label');
    options.className = 'key-options';
    options.hidden = !input.value.trim();
    const case1 = document.createElement('input');
    case1.type = 'checkbox';
    case1.id = 'remember-key';
    case1.checked = memoriser;
    case1.addEventListener('change', () => {
      memoriser = case1.checked;
      if (openRouterKey) {
        origine = memoriser ? 'navigateur' : 'session';
        ecrireStockage(openRouterKey);
      }
    });
    options.append(case1, document.createTextNode(` ${traduire('remember', 'Se souvenir de la clé sur ce navigateur')}`));

    const syncKey = (strict = false) => {
      const valeur = input.value.trim();
      options.hidden = !valeur;
      if (!valeur) {
        openRouterKey = '';
        origine = '';
        ecrireStockage('');
        return false;
      }
      if (!/^sk-or-[A-Za-z0-9_-]{8,}$/.test(valeur)) {
        if (strict) setStatus(traduire('invalidKey', 'Cette clé ne ressemble pas à une clé OpenRouter (elle commence par sk-or-).'), 'error');
        return false;
      }
      openRouterKey = valeur;
      origine = memoriser ? 'navigateur' : 'session';
      ecrireStockage(valeur);
      if (strict) {
        setStatus(memoriser ? traduire('browserSaved', 'Clé mémorisée sur ce navigateur.') : traduire('sessionSaved', 'Clé enregistrée pour cette session.'), 'ok');
        renderKeyZone();
      }
      return true;
    };

    input.addEventListener('input', () => syncKey(false));
    input.addEventListener('change', () => syncKey(false));
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') syncKey(true); });
    keyZone.append(row, options);
    if (editing) input.focus();
  }

  // Dès le premier envoi, la fenêtre garde sa case : la page hôte en ouvrira une autre.
  function engage() {
    engagee = true;
    previensHote('true:engagee');
  }

  function setStatus(message, kind = '') {
    statusElement.textContent = phrase(message);
    statusElement.className = `status ${kind}`;
  }

  function messageResultat(result, fallback) {
    const message = phrase(result.message || result.error || fallback);
    if (result.step !== 'prompt-audit' || result.decision !== 'rejected') return message;
    const traduireConseil = (cle, francais) => languesApercu?.[langueConseils]?.[cle] ?? francais;
    const audit = result.trace?.audits?.find(entry => entry.step === 'audit-prompt');
    const review = audit?.reviews?.find(entry => entry.kind === 'text-moderation');
    const pourcentage = new Intl.NumberFormat(langueConseils, { style: 'percent', maximumFractionDigits: 1 });
    const estScore = value => typeof value === 'number' && value >= 0 && value <= 1;
    const score = estScore(review?.decisionProbability) && estScore(result.approvalThreshold)
      ? traduireConseil('confidence', 'Confiance : {score} — seuil standard : {threshold}')
        .replace('{score}', pourcentage.format(review.decisionProbability))
        .replace('{threshold}', pourcentage.format(result.approvalThreshold))
      : traduireConseil('noConfidence', 'Score de confiance indisponible.');
    const remarques = (Array.isArray(review?.riskNotes) && !audit.blockers?.includes('witness-failed') ? review.riskNotes : [])
      .filter(note => typeof note === 'string' && note.trim())
      .slice(0, 3)
      .map(note => `– ${note.trim().slice(0, 300)}`);
    const conseil = traduireConseil('guidanceTip', 'Décrivez un seul changement concret, expliquez son lien avec le projet et vérifiez ses règles avant de réessayer.');
    return [message, '', score, traduireConseil('guidanceTitle', 'Comment améliorer votre prompt'), ...remarques, conseil].join('\n');
  }

  const LIBELLES_CONTEXTE = { x: 'x', y: 'y', z: 'z', name: 'nom', description: 'description', image: 'image' };
  let hostCell = null;
  let hostConcept = null;
  let conceptDemande = null;
  let hostAnchor = '';
  let engagee = false;
  let previensHote = () => {};

  function contexteHote() {
    if (!hostCell && !hostConcept && !hostAnchor) return undefined;
    const concept = conceptDemande ?? hostConcept;
    return { ...(hostCell && { cell: hostCell }), ...(concept && { concept }), ...(hostAnchor && { anchor: hostAnchor }) };
  }

  function suisConceptDemande() {
    if (apercuEnAttente) return;
    const demande = hostConcept ? window.nouveauConcept?.(promptElement?.value) ?? null : null;
    if (demande?.id === conceptDemande?.id && demande?.name === conceptDemande?.name) return;
    conceptDemande = demande;
    afficheContexte();
  }
  promptElement?.addEventListener('input', suisConceptDemande);

  function afficheContexte() {
    const zone = document.getElementById('ctx-zone');
    if (!zone) return;
    const chips = document.createElement('div');
    chips.className = 'ctx-chips';

    function ajouteLigne(cle, valeur, label) {
      const chip = document.createElement('span');
      const libelle = document.createElement('b');
      libelle.textContent = label ?? (Object.hasOwn(LIBELLES_CONTEXTE, cle) ? LIBELLES_CONTEXTE[cle] : cle);
      if (hostCell && (cle === 'x' || cle === 'y')) libelle.textContent += ':';
      chip.append(libelle, document.createTextNode(` ${valeur}`));
      chips.append(chip);
    }

    const cell = hostCell || contexte.cell || {};
    for (const cle of Object.keys(cell)) {
      if (cell[cle] === null || cell[cle] === undefined || cell[cle] === '') continue;
      ajouteLigne(cle, String(cell[cle]));
    }
    if (hostConcept) ajouteLigne('concept', (conceptDemande ?? hostConcept).name,
      languesApercu?.[langueConseils]?.hostConcept ?? 'Concept sélectionné :');
    if (hostAnchor) ajouteLigne('anchor', hostAnchor.replace(':', ' · ').replaceAll(',', ' + '), texteContribution('hostAnchor', 'Emplacement :'));
    for (const cle of Object.keys(contexte)) {
      if (cle === 'cell' || cle === 'path' || contexte[cle] === null || contexte[cle] === undefined) continue;
      const valeur = typeof contexte[cle] === 'object' ? JSON.stringify(contexte[cle]) : String(contexte[cle]);
      ajouteLigne(cle, valeur.slice(0, 120));
    }
    zone.hidden = chips.childElementCount === 0;
    if (zone.hidden) return;

    const titre = document.createElement('p');
    titre.className = 'ctx-title';
    titre.textContent = languesApercu?.[langueConseils]?.hostContext ?? 'Contexte fourni par le projet — non modifiable';
    zone.replaceChildren(titre, chips);
  }

  // Si le projet transmet des coordonnées, on montre l'état de la case en lecture seule.
  async function afficheEtatCase() {
    const zone = document.getElementById('ctx-state');
    if (hostCell) {
      if (zone) zone.hidden = true;
      return;
    }
    const cell = contexte.cell || {};
    if (!repo || !Number.isInteger(cell.x) || !Number.isInteger(cell.y)) return;
    try {
      const r = await fetch(`/api/cell?repo=${encodeURIComponent(repo)}&x=${cell.x}&y=${cell.y}`);
      const d = await r.json().catch(() => ({}));
      if (hostCell) return;
      if (d.libre) {
        zone.textContent = phrase('Case libre : personne ne l’a encore prise.');
        zone.hidden = false;
      } else if (d.cellule) {
        zone.textContent = phrase(`Case déjà occupée — ${d.cellule.type || 'case'}`
          + `${d.cellule.variant ? ' / ' + d.cellule.variant : ''}`
          + `${d.cellule.note ? ' : ' + d.cellule.note : ''}. On ne la remplace pas.`);
        zone.hidden = false;
      }
    } catch (error) { /* silencieux : l'état n'est qu'une aide */ }
  }

  function nettoieMarkdown(texte) {
    return String(texte || '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .trim();
  }

  function afficheDirectives(data) {
    if (!directivesZone || !directivesSummary || !directivesBadges || !directivesDetails) return;
    const principale = phrase(data.directivePrincipale || data.titre || 'Directives du projet (true.md)');
    directivesSummary.textContent = principale;
    directivesSummary.title = principale;

    const badges = [];
    if (Number.isInteger(data.pegi)) {
      const pegi = document.createElement('span');
      pegi.className = 'pegi-badge';
      pegi.textContent = `PEGI ${data.pegi}+`;
      badges.push(pegi);
    }
    const niveaux = new Map([
      ['yolo', ['YOLO', 'YOLO : TRUE accepte presque toutes les idées, sauf celles qui enfreignent clairement une règle obligatoire du projet.']],
      ['modere', ['Modéré', 'Modéré : TRUE accepte les idées créatives, drôles ou un peu ambiguës, tant qu’elles peuvent raisonnablement respecter les règles du projet.']],
      ['strict', ['Strict', 'Strict : TRUE n’accepte que les idées clairement conformes aux règles du projet. Au moindre doute, il refuse.']],
    ]);
    if (niveaux.has(data.permissivite)) {
      const permissivite = document.createElement('span');
      permissivite.className = `permissivite-badge ${data.permissivite}`;
      const [nom, explication] = niveaux.get(data.permissivite);
      permissivite.textContent = phrase(nom);
      permissivite.tabIndex = 0;
      const bulle = document.createElement('span');
      bulle.className = 'permissivite-bulle';
      bulle.role = 'tooltip';
      bulle.textContent = phrase(explication);
      permissivite.append(bulle);
      badges.push(permissivite);
    }
    const drapeaux = Array.isArray(data.drapeaux) ? data.drapeaux : [];
    const permis = (d) => d.autorise || d.niveau === 'cartoon';
    const libelle = (d) => phrase(d.niveau === 'cartoon' ? `${d.libelle} (cartoon)` : d.libelle);
    const autorises = drapeaux.filter(permis);
    const interdits = drapeaux.filter((d) => !permis(d));
    if (autorises.length) {
      for (const drapeau of autorises) {
        const pill = document.createElement('span');
        pill.className = 'flag-badge ok';
        pill.textContent = `✓ ${libelle(drapeau)}`;
        badges.push(pill);
      }
      if (interdits.length) {
        const reste = document.createElement('span');
        reste.className = 'flag-badge off';
        reste.textContent = `✕ ${phrase(`${interdits.length} interdit${interdits.length > 1 ? 's' : ''}`)}`;
        badges.push(reste);
      }
    } else if (drapeaux.length) {
      const aucun = document.createElement('span');
      aucun.className = 'flag-badge off';
      aucun.textContent = phrase(`0/${drapeaux.length} drapeaux autorisés`);
      badges.push(aucun);
    }
    directivesBadges.replaceChildren(...badges);

    const blocs = [];
    if (drapeaux.length) {
      const grille = document.createElement('div');
      grille.className = 'directives-flags-all';
      for (const drapeau of drapeaux) {
        const item = document.createElement('span');
        item.className = `flag-badge ${permis(drapeau) ? 'ok' : 'off'}`;
        item.textContent = `${permis(drapeau) ? '✓' : '✕'} ${libelle(drapeau)}`;
        grille.append(item);
      }
      blocs.push(grille);
    }
    const sections = [
      ['Règles de jeu possibles', data.details?.regles],
      ['Directive principale', data.details?.nature],
      ['Priorités primordiales', data.details?.primordiales],
      ['Directives secondaires', data.details?.secondaires],
      ['Interdictions', data.details?.interdictions],
    ];
    for (const [titre, contenu] of sections) {
      const propre = nettoieMarkdown(contenu);
      if (!propre) continue;
      const bloc = document.createElement('div');
      bloc.className = 'directives-section';
      const h = document.createElement('strong');
      h.textContent = phrase(titre);
      const p = document.createElement('p');
      p.textContent = propre.split('\n').map(phrase).join('\n');
      bloc.append(h, p);
      blocs.push(bloc);
    }
    directivesDetails.replaceChildren(...blocs);
    directivesDetails.hidden = true;
    if (directivesToggle) {
      directivesToggle.hidden = blocs.length === 0;
      directivesToggle.setAttribute('aria-expanded', 'false');
      directivesToggle.textContent = phrase('+ Directives');
    }
    directivesZone.hidden = false;
  }

  // Dès que le créateur décrit son projet, son texte remplace les exemples qui défilent.
  let natureDemo = '';
  function afficheNatureDemo(nature) {
    if (!estDemo || !directivesSummary || nature === natureDemo) return;
    natureDemo = nature;
    if (!nature) { chargeDirectivesProjet(); return; }
    const prefixe = document.createElement('span');
    prefixe.className = 'project-ideas-prefix';
    prefixe.textContent = `${traduire('directive', 'Votre directive:')} `;
    directivesSummary.className = 'directives-summary directives-summary--nature';
    directivesSummary.replaceChildren(prefixe, nature);
    directivesZone.className = 'directives-bar directives-bar--demo';
    if (directivesToggle) directivesToggle.hidden = true;
    directivesZone.hidden = false;
  }

  async function chargeDirectivesProjet() {
    if (!directivesZone) return;
    if (estDemo) {
      if (!directivesSummary || natureDemo) return;
      const exemples = locale?.ideas ?? [
        'une carte de jeu de rôle en monde ouvert',
        'une application collaborative de recherche en sources ouvertes',
        'une méta-analyse scientifique sur le cancer du sein',
        'un atlas à code ouvert de la biodiversité',
        'un guide collaboratif de droit numérique',
        'un catalogue de données publiques locales',
      ];
      const prefixe = document.createElement('span');
      prefixe.className = 'project-ideas-prefix';
      prefixe.textContent = traduire('directive', 'Votre directive:');
      const fenetre = document.createElement('span');
      fenetre.className = 'project-ideas-window';
      const piste = document.createElement('span');
      piste.className = 'project-ideas-track';
      for (const [index, exemple] of [...exemples, exemples[0]].entries()) {
        const texte = document.createElement('span');
        texte.textContent = exemple;
        if (index === exemples.length) texte.setAttribute('aria-hidden', 'true');
        piste.append(texte);
      }
      directivesSummary.className = 'directives-summary project-ideas';
      fenetre.append(piste);
      directivesSummary.replaceChildren(prefixe, fenetre);
      directivesZone.className = 'directives-bar directives-bar--demo';
      if (directivesToggle) directivesToggle.hidden = true;
      directivesZone.hidden = false;
      return;
    }
    if (!projectId || typeof fetch !== 'function') return;
    try {
      const r = await fetch(`/api/directives?project=${encodeURIComponent(projectId)}`);
      if (!r.ok) return;
      const d = await r.json().catch(() => null);
      titreProjet = d?.titre || '';
      if (d?.theme && !params.has('theme')) appliqueTheme(d.theme);
      if (d?.images) appliqueFormats(d);
      const exemple = d?.exempleSuggestion || '';
      demandes?.exemple(d?.langueCreateur === langueConseils || window.TruePhrases?.connait(exemple) ? phrase(exemple) : '');
      if (d && (d.directivePrincipale || Number.isInteger(d.pegi))) afficheDirectives(d);
    } catch (error) { /* silencieux : le serveur vérifiera true.md à l'envoi */ }
  }

  // Ces démos savent dessiner un ajout dans leur propre page : on le montre à sa vraie place.
  const pageApercu = projet => {
    const demo = /(?:^|\/)true-preview-(creature|sandbox-2d|explique-autrement|donjon|5-seconds)$/.exec(projet)?.[1];
    return demo && /(?:^|\/)trigorstudio\//.test(projet) ? `/demos/${demo}` : '';
  };
  let ecouteHote = null;

  function libereApercuUrl() {
    if (ecouteHote) window.removeEventListener('message', ecouteHote);
    ecouteHote = null;
    if (apercuUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(apercuUrl);
    }
    apercuUrl = null;
  }

  function effaceApercu() {
    apercuEnAttente = null;
    libereApercuUrl();
    if (previewZone) {
      previewZone.hidden = true;
      previewZone.replaceChildren();
    }
  }

  function afficheConseils(conseils) {
    const liste = document.getElementById('directives-tips');
    if (!liste) return;
    const textes = Array.isArray(conseils) ? conseils : [];
    liste.hidden = !textes.length;
    liste.replaceChildren(...textes.map(texte => {
      const point = document.createElement('li');
      point.textContent = phrase(texte);
      return point;
    }));
  }

  function appliqueFormats({ images, personnages, sources: permises, apercu, promptDefaut: prompt, conseils, theme, nature }) {
    if (estDemo && theme) appliqueTheme(theme);
    if (typeof nature === 'string') afficheNatureDemo(nature);
    afficheConseils(conseils);
    promptDefaut = phrase(prompt || '');
    promptElement.placeholder = promptDefaut || locale?.prompt || 'Prompt du contributeur';
    modeImages = images;
    photoFacultative = Boolean(personnages);
    sources = permises ?? {};
    majImage();
    if (!previewModeInput) return;
    if (apercu === false) previewModeInput.checked = false;
    previewModeInput.closest('label').hidden = apercu === false;
    majModeApercu();
  }

  function majModeApercu() {
    apercuAvant = !simple && Boolean(previewModeInput?.checked);
    if (previewModeLabel) {
      previewModeLabel.textContent = traduire('preview', 'Aperçu avant ajout');
    }
    if (workLabel) workLabel.textContent = apercuAvant ? traduire('viewPreview', 'Voir l’aperçu') : traduire('contribute', 'Contribuer');
  }

  function scopedCss(css, prefixe) {
    const source = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
    let sortie = '';
    let i = 0;
    while (i < source.length) {
      const ouvrante = source.indexOf('{', i);
      const at = source.indexOf('@', i);
      if (ouvrante === -1) { sortie += source.slice(i); break; }
      if (at !== -1 && at < ouvrante) {
        const nom = (/^@[\w-]+/.exec(source.slice(at)) || [''])[0];
        let profondeur = 0;
        let j = ouvrante;
        for (; j < source.length; j += 1) {
          if (source[j] === '{') profondeur += 1;
          else if (source[j] === '}') { profondeur -= 1; if (profondeur === 0) break; }
        }
        if (nom === '@media' || nom === '@supports') {
          sortie += `${nom} ${source.slice(at + nom.length, ouvrante).trim()} {${scopedCss(source.slice(ouvrante + 1, j), prefixe)}}`;
        } else {
          sortie += source.slice(at, j + 1);
        }
        i = j + 1;
        continue;
      }
      const selecteurs = source.slice(i, ouvrante).trim();
      const fermante = source.indexOf('}', ouvrante);
      if (fermante === -1) { sortie += source.slice(i); break; }
      const corps = source.slice(ouvrante + 1, fermante);
      const liste = selecteurs.split(',').map((s) => {
        const propre = s.trim();
        if (!propre) return '';
        if (/^(html|body|:root)$/i.test(propre)) return prefixe;
        return `${prefixe} ${propre}`;
      }).filter(Boolean).join(', ');
      sortie += `${liste} {${corps}}`;
      i = fermante + 1;
    }
    return sortie;
  }

  function documentApercu(html, css, scene = []) {
    const blocsCss = [];
    const blocsHtml = [];
    const existants = Array.isArray(scene) ? scene : [];
    existants.forEach((item, idx) => {
      const classe = `contrib-scene-${idx}`;
      if (item?.css) {
        blocsCss.push(`<style>${scopedCss(item.css, `.${classe}`).replace(/<\/style/gi, '<\\/style')}</style>`);
      }
      if (item?.html) {
        blocsHtml.push(`<div class="contrib ${classe}">${item.html}</div>`);
      }
    });
    const cssNouvelle = scopedCss(css || '', '.contrib-nouvelle').replace(/<\/style/gi, '<\\/style');
    blocsCss.push(`<style>${cssNouvelle}</style>`);
    blocsHtml.push(`<div class="contrib contrib-nouvelle">${html || ''}</div>`);

    return '<!doctype html><html lang="fr"><head><meta charset="utf-8">'
      + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
      + '<style>*{box-sizing:border-box}html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000;color:#e8eef4;font-family:ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace}'
      + '#scène{position:relative;width:100%;height:100%;overflow:hidden}'
      + '#contributions{position:absolute;inset:0}</style>'
      + blocsCss.join('')
      + `</head><body><main id="scène"><div id="contributions">${blocsHtml.join('')}</div></main></body></html>`;
  }

  const LIBELLES_ETAPES = {
    'audit-prompt': 'Audit du prompt',
    'audit-image': 'Examen de l’image',
    generation: 'Génération du code',
    'audit-contribution': 'Audit de la contribution',
  };

  function lireHistorique() {
    try {
      const brut = window.localStorage.getItem(CLE_HISTORIQUE);
      const parsed = brut ? JSON.parse(brut) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function ecrireHistorique(liste) {
    try {
      window.localStorage.setItem(CLE_HISTORIQUE, JSON.stringify(liste.slice(0, 20)));
    } catch (error) { /* stockage plein ou désactivé */ }
  }

  let historique = estDemo ? [] : lireHistorique();

  function resumeUsage(calls) {
    const liste = Array.isArray(calls) ? calls : [];
    let totalTokens = 0;
    let totalCost = 0;
    let aCost = false;
    for (const c of liste) {
      const u = c?.usage;
      if (!u) continue;
      if (typeof u.total_tokens === 'number') totalTokens += u.total_tokens;
      else if (typeof u.prompt_tokens === 'number' || typeof u.completion_tokens === 'number') {
        totalTokens += (u.prompt_tokens || 0) + (u.completion_tokens || 0);
      }
      if (typeof u.cost === 'number') { totalCost += u.cost; aCost = true; }
    }
    const morceaux = [];
    if (liste.length) morceaux.push(phrase(`${liste.length} appel${liste.length > 1 ? 's' : ''} IA`));
    if (totalTokens) morceaux.push(`${totalTokens} tokens`);
    if (aCost) morceaux.push(`$${totalCost.toFixed(5)}`);
    return morceaux.join(' · ');
  }

  function afficheCout(calls) {
    const zone = document.getElementById('cost');
    if (!zone) return;
    const couts = (Array.isArray(calls) ? calls : []).map(c => c?.usage?.cost).filter(c => typeof c === 'number');
    const total = couts.reduce((somme, c) => somme + c, 0);
    const montant = new Intl.NumberFormat(langueConseils, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: total < 0.01 ? 5 : 3 });
    zone.hidden = !couts.length;
    zone.textContent = couts.length ? phrase(`Coût de cette demande : ${montant.format(total)}, payé avec votre compte OpenRouter.`) : '';
  }

  function majBoutonHistorique() {
    if (!historyToggle) return;
    const n = historique.length;
    const titre = traduire('history', 'Historique');
    historyToggle.textContent = n ? `${titre} (${n})` : titre;
    historyToggle.className = n ? 'history-toggle has-items' : 'history-toggle';
  }

  function ajouteHistorique(entree) {
    afficheCout(entree.trace?.calls);
    historique = [entree, ...lireHistorique()].slice(0, 20);
    ecrireHistorique(historique);
    majBoutonHistorique();
    if (historyZone && !historyZone.hidden) renderHistorique();
  }

  function formatePromptAppel(call) {
    if (Array.isArray(call?.messages)) {
      return call.messages.map((m) => `[${m.role || 'message'}]\n${m.content || ''}`).join('\n\n');
    }
    const blocs = [];
    if (call?.instructions) blocs.push(`[instructions]\n${call.instructions}`);
    if (call?.state !== undefined) blocs.push(`[state]\n${JSON.stringify(call.state, null, 2)}`);
    return blocs.join('\n\n');
  }

  function renderHistorique() {
    if (!historyZone) return;
    const head = document.createElement('div');
    head.className = 'history-head';
    const titre = document.createElement('strong');
    titre.textContent = `${traduire('history', 'Historique')} (${historique.length})`;
    const actionsHead = document.createElement('div');
    actionsHead.className = 'history-head-actions';
    if (historique.length) {
      const vider = document.createElement('button');
      vider.type = 'button';
      vider.className = 'history-clear';
      vider.textContent = traduire('clearHistory', 'Vider');
      vider.addEventListener('click', () => {
        historique = [];
        ecrireHistorique([]);
        majBoutonHistorique();
        renderHistorique();
      });
      actionsHead.append(vider);
    }
    const fermer = document.createElement('button');
    fermer.type = 'button';
    fermer.className = 'history-close';
    fermer.textContent = traduire('close', 'Fermer');
    fermer.addEventListener('click', () => {
      historyZone.hidden = true;
      historyToggle?.setAttribute('aria-expanded', 'false');
    });
    actionsHead.append(fermer);
    head.append(titre, actionsHead);

    if (!historique.length) {
      const vide = document.createElement('p');
      vide.className = 'history-empty';
      vide.textContent = traduire('emptyHistory', 'Aucun envoi enregistré pour l’instant.');
      historyZone.replaceChildren(head, vide);
      return;
    }

    const items = historique.map((item) => {
      const card = document.createElement('details');
      card.className = 'history-entry';

      const entete = document.createElement('summary');
      entete.className = 'history-entry-head';
      const topRow = document.createElement('span');
      topRow.className = 'history-entry-top';
      const badge = document.createElement('span');
      badge.className = `history-badge ${item.kind || ''}`;
      badge.textContent = phrase(item.label || 'Envoi');
      const meta = document.createElement('span');
      meta.className = 'history-meta';
      const heure = item.date ? item.date.slice(11, 19) : '';
      const usageTxt = resumeUsage(item.trace?.calls);
      meta.textContent = [phrase(item.mode), heure, usageTxt].filter(Boolean).join(' · ');
      topRow.append(badge, meta);
      entete.append(topRow);
      if (item.intention) {
        const preview = document.createElement('span');
        preview.className = 'history-entry-preview';
        preview.textContent = item.intention;
        entete.append(preview);
      }
      card.append(entete);

      const body = document.createElement('div');
      body.className = 'history-entry-body';

      if (item.intention) {
        const lblPrompt = document.createElement('p');
        lblPrompt.className = 'history-label';
        lblPrompt.textContent = phrase('Prompt envoyé');
        const txtPrompt = document.createElement('p');
        txtPrompt.className = 'history-text';
        txtPrompt.textContent = item.intention;
        body.append(lblPrompt, txtPrompt);
      }

      if (item.message) {
        const lblRes = document.createElement('p');
        lblRes.className = 'history-label';
        lblRes.textContent = phrase('Résultat');
        const txtRes = document.createElement('p');
        txtRes.className = 'history-text';
        txtRes.textContent = phrase(item.message);
        body.append(lblRes, txtRes);
      }

      const audits = Array.isArray(item.trace?.audits) ? item.trace.audits : [];
      if (audits.length) {
        const lblVerif = document.createElement('p');
        lblVerif.className = 'history-label';
        lblVerif.textContent = phrase('Vérification TRUE');
        const lignes = [];
        for (const a of audits) {
          const nom = LIBELLES_ETAPES[a.step] || a.step;
          lignes.push(phrase(`${nom} : ${a.decision} (voie ${a.lane})`));
          if (a.blockers?.length) lignes.push(`  ${phrase(`Bloquants : ${a.blockers.join(', ')}`)}`);
          for (const r of (a.reviews || [])) {
            const prob = typeof r.decisionProbability === 'number' ? ` · p=${r.decisionProbability.toFixed(2)}` : '';
            lignes.push(`  - [${r.kind}${prob}] ${r.reason || r.decision}`);
          }
        }
        const preVerif = document.createElement('pre');
        preVerif.className = 'history-pre';
        preVerif.textContent = lignes.join('\n');
        body.append(lblVerif, preVerif);
      }

      const calls = Array.isArray(item.trace?.calls) ? item.trace.calls : [];
      if (calls.length) {
        const details = document.createElement('details');
        details.className = 'history-details';
        const summary = document.createElement('summary');
        summary.textContent = phrase(`Voir le détail complet payé (${calls.length} appel${calls.length > 1 ? 's' : ''} IA)`);
        details.append(summary);

        for (const call of calls) {
          const bloc = document.createElement('div');
          bloc.className = 'history-call';
          const h = document.createElement('div');
          h.className = 'history-call-head';
          const nomEtape = phrase(LIBELLES_ETAPES[call.step]) || call.step || call.kind;
          const u = call.usage;
          const tok = u ? [
            typeof u.prompt_tokens === 'number' ? `in:${u.prompt_tokens}` : '',
            typeof u.completion_tokens === 'number' ? `out:${u.completion_tokens}` : '',
            typeof u.cost === 'number' ? `$${u.cost.toFixed(5)}` : '',
          ].filter(Boolean).join(' ') : '';
          h.textContent = [nomEtape, call.model, tok].filter(Boolean).join(' · ');
          bloc.append(h);

          const promptTxt = formatePromptAppel(call);
          if (promptTxt) {
            const lp = document.createElement('p');
            lp.className = 'history-label';
            lp.textContent = phrase('Prompt complet envoyé au modèle');
            const pp = document.createElement('pre');
            pp.className = 'history-pre';
            pp.textContent = promptTxt;
            bloc.append(lp, pp);
          }

          const repTxt = typeof call.response === 'string'
            ? call.response
            : (call.response ? JSON.stringify(call.response, null, 2) : '');
          if (repTxt) {
            const lr = document.createElement('p');
            lr.className = 'history-label';
            lr.textContent = phrase('Réponse du modèle');
            const pr = document.createElement('pre');
            pr.className = 'history-pre';
            pr.textContent = repTxt;
            bloc.append(lr, pr);
          }
          details.append(bloc);
        }
        body.append(details);
      }

      card.append(body);
      return card;
    });

    historyZone.replaceChildren(head, ...items);
  }

  let publiee = false;

  function traiterPublication(response, result) {
    if (result.decision && result.decision !== 'approved') {
      setStatus(messageResultat(result, 'L’audit n’a pas validé la demande.'), 'error');
      return;
    }
    if (result.pullRequest) {
      publiee = true;
      workButton.disabled = true;
      // « Mes projets », dans l'appli TRUE, relit cette liste sur le même appareil.
      try {
        const connus = JSON.parse(window.localStorage.getItem('true.projets')) ?? [];
        window.localStorage.setItem('true.projets', JSON.stringify([repo, ...connus.filter(r => r !== repo)].slice(0, 200)));
      } catch {}
      const suite = result.fusionnee ? 'fusionnée' : 'en attente de relecture';
      setStatus(`Verdict ${result.decision} (voie ${result.lane}) — pull request #${result.pullRequest.numero} ${suite}. `
        + (result.fusionnee
          ? 'Fermeture de la fenêtre…'
          : result.pullRequest.url),
      response.ok ? 'ok' : 'error');
      if (result.fusionnee) {
        // On prévient la page hôte pour qu'elle se mette à jour, puis on ferme la fenêtre
        // pour éviter un second envoi accidentel (l'historique reste conservé dans localStorage).
        try {
          if (window.opener) window.opener.postMessage({ type: 'true:merged', repo, numero: result.pullRequest.numero }, '*');
        } catch (error) { /* fenêtre ouverte sans parent */ }
        setTimeout(() => { try { window.close(); } catch (error) { /* ignore */ } }, 1200);
      }
    } else {
      setStatus(result.message || result.error || `Réponse ${response.status}`, response.ok ? 'ok' : 'error');
    }
  }

  function afficheApercu(result) {
    if (!previewZone) return;
    libereApercuUrl();
    apercuEnAttente = result;

    const contribution = result.contribution || {};
    const fichiers = Array.isArray(contribution.files) ? contribution.files : [];
    const fichierHtml = fichiers.find((f) => typeof f?.path === 'string' && f.path.endsWith('.html'));
    const fichierCss = fichiers.find((f) => typeof f?.path === 'string' && f.path.endsWith('.css'));

    const entete = document.createElement('div');
    entete.className = 'preview-header';
    const titre = document.createElement('h2');
    titre.className = 'preview-title';
    titre.textContent = phrase(contribution.manifest?.adds
      ? `Aperçu : ${contribution.manifest.adds}`
      : 'Aperçu de votre ajout');
    const meta = document.createElement('span');
    meta.className = 'preview-meta';
    meta.textContent = phrase(`Verdict ${result.decision} · voie ${result.lane}`);
    entete.append(titre, meta);

    let visuel;
    const hote = pageApercu(projectId);
    if (hote && fichierHtml) {
      const stage = document.createElement('div');
      stage.className = 'preview-stage preview-host';
      const iframe = document.createElement('iframe');
      iframe.title = phrase('Aperçu dans le projet');
      ecouteHote = event => {
        if (event.source !== iframe.contentWindow || event.origin !== window.location.origin || event.data?.type !== 'true:draft-ready') return;
        const { cell, anchor, concept } = contexteHote() ?? {};
        const lit = extension => fichiers.find(f => typeof f?.path === 'string' && f.path.endsWith(extension))?.content;
        let meta = {};
        try { meta = JSON.parse(lit('.json')) ?? {}; } catch { /* aperçu sans fiche */ }
        iframe.contentWindow.postMessage({ type: 'true:draft', contribution: {
          slug: fichierHtml.path.replace(/^contributions\/|\.html$/g, ''), name: contribution.manifest?.adds || '',
          html: fichierHtml.content, css: fichierCss?.content || '', cell, anchor, concept, texts: meta.texts, textOnly: meta.textOnly, salle: meta.salle, instrument: meta.instrument, jeu: meta.jeu,
          image: lit('.webp') && `data:image/webp;base64,${lit('.webp')}`, document: result.document,
        } }, window.location.origin);
      };
      window.addEventListener('message', ecouteHote);
      iframe.src = `${hote}?apercu=1&lang=${encodeURIComponent(lang || 'fr')}`;
      stage.append(iframe);
      visuel = stage;
    } else if (typeof result.document === 'string') {
      const stage = document.createElement('div');
      stage.className = 'preview-stage';
      const iframe = document.createElement('iframe');
      iframe.className = 'preview-frame';
      iframe.title = phrase('Aperçu de la contribution');
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.addEventListener('load', () => iframe.contentWindow.postMessage(result.document, '*'), { once: true });
      iframe.src = '/preview-frame.html';
      stage.append(iframe);
      visuel = stage;
    } else if (fichierHtml) {
      const stage = document.createElement('div');
      stage.className = 'preview-stage';
      const iframe = document.createElement('iframe');
      iframe.className = 'preview-frame';
      iframe.title = phrase('Aperçu de la contribution');
      iframe.setAttribute('sandbox', '');
      iframe.setAttribute('referrerpolicy', 'no-referrer');
      iframe.srcdoc = documentApercu(fichierHtml.content, fichierCss?.content || '', result.scene);
      stage.append(iframe);
      visuel = stage;
    } else {
      const pre = document.createElement('pre');
      pre.className = 'preview-code';
      pre.textContent = JSON.stringify(result.cellule || contribution, null, 2);
      visuel = pre;
    }

    const note = document.createElement('p');
    note.className = 'preview-note';
    note.textContent = phrase('Rien n’a encore été envoyé sur le site. Décrivez une modification, ou confirmez pour publier.');

    const actions = document.createElement('div');
    actions.className = 'preview-actions';
    const confirmer = document.createElement('button');
    confirmer.id = 'confirm-work';
    confirmer.type = 'button';
    confirmer.className = 'work-button';
    confirmer.textContent = phrase('Confirmer l’ajout');
    confirmer.addEventListener('click', confirmerApercu);

    const annuler = document.createElement('button');
    annuler.id = 'cancel-preview';
    annuler.type = 'button';
    annuler.className = 'cancel-button';
    annuler.textContent = phrase('Annuler');
    annuler.addEventListener('click', () => {
      effaceApercu();
      setStatus('Aperçu annulé : rien n’a été envoyé.', '');
      promptElement.focus?.();
    });

    const editInput = document.createElement('textarea');
    editInput.id = 'modify-prompt';
    editInput.className = 'preview-edit-input';
    editInput.setAttribute('aria-label', phrase('Modification à apporter'));
    editInput.placeholder = phrase('Décrivez la modification à apporter à cet aperçu…');
    const editApply = document.createElement('button');
    editApply.id = 'apply-modify';
    editApply.type = 'button';
    editApply.className = 'modify-button';
    editApply.textContent = phrase('Modifier');
    editApply.addEventListener('click', () => modifierApercu(editInput.value));

    const ou = document.createElement('span');
    ou.className = 'preview-or';
    ou.textContent = phrase('ou');
    actions.append(editApply, ou, confirmer);
    previewZone.replaceChildren(entete, visuel, note, editInput, actions, annuler);
    previewZone.hidden = false;
    previewZone.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }

  async function modifierApercu(texteModif) {
    if (!apercuEnAttente?.contribution) return;
    if (!openRouterKey) return setStatus('Ajoutez d’abord votre clé OpenRouter.', 'error');
    const modif = String(texteModif || '').trim();
    if (!modif) return setStatus('Décrivez d’abord la modification souhaitée.', 'error');

    const confirmerBtn = document.getElementById('confirm-work');
    const annulerBtn = document.getElementById('cancel-preview');
    const applyBtn = document.getElementById('apply-modify');
    workButton.disabled = true;
    if (confirmerBtn) confirmerBtn.disabled = true;
    if (annulerBtn) annulerBtn.disabled = true;
    if (applyBtn) applyBtn.disabled = true;
    setStatus('Modification et audit TRUE…', 'encours');
    try {
      const response = await fetch('/api/work', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-openrouter-key': openRouterKey },
        body: JSON.stringify({
          projectId,
          protocol: 'TRUE/0.1', langue: langueConseils,
          intention: modif,
          previousContribution: apercuEnAttente.contribution,
          context: contexte,
          hostContext: contexteHote(),
          preview: true,
        }),
      });
      const result = await response.json().catch(() => ({}));
      const estOkModif = response.ok && result.preview && result.decision === 'approved' && result.contribution;
      ajouteHistorique({
        date: new Date().toISOString(),
        mode: 'Modification',
        intention: modif,
        kind: estOkModif ? 'ok' : 'error',
        label: estOkModif ? 'Aperçu modifié' : result.decision === 'rejected' ? 'Refusé' : 'Erreur',
        message: messageResultat(result, `Réponse ${response.status}`),
        trace: result.trace || null,
      });
      if (estOkModif) {
        afficheApercu(result);
        setStatus(result.message || 'Aperçu mis à jour : vérifiez le rendu puis confirmez ou modifiez encore.', 'ok');
      } else {
        setStatus(messageResultat(result, 'Modification refusée par TRUE.'), 'error');
      }
    } catch (error) {
      setStatus(`Impossible de contacter TRUE : ${error.message}`, 'error');
    } finally {
      workButton.disabled = false;
      const c = document.getElementById('confirm-work');
      const a = document.getElementById('cancel-preview');
      const ap = document.getElementById('apply-modify');
      if (c) c.disabled = false;
      if (a) a.disabled = false;
      if (ap) ap.disabled = false;
    }
  }

  async function confirmerApercu() {
    if (!apercuEnAttente?.contribution) return;
    if (!openRouterKey) return setStatus('Ajoutez d’abord votre clé OpenRouter.', 'error');
    const confirmerBtn = document.getElementById('confirm-work');
    const annulerBtn = document.getElementById('cancel-preview');
    const modifierBtn = document.getElementById('apply-modify');
    workButton.disabled = true;
    if (confirmerBtn) confirmerBtn.disabled = true;
    if (annulerBtn) annulerBtn.disabled = true;
    if (modifierBtn) modifierBtn.disabled = true;
    setStatus('Validation finale et publication…', 'encours');
    try {
      const response = await fetch('/api/work', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-openrouter-key': openRouterKey },
        body: JSON.stringify({
          projectId,
          protocol: 'TRUE/0.1', langue: langueConseils,
          contribution: apercuEnAttente.contribution,
          context: contexte,
          ...attribution(),
          preview: false,
        }),
      });
      const result = await response.json().catch(() => ({}));
      const intentionConfirmee = apercuEnAttente?.contribution?.manifest?.intention || promptElement.value.trim() || promptDefaut;
      ajouteHistorique({
        date: new Date().toISOString(),
        mode: 'Confirmation',
        intention: intentionConfirmee,
        kind: response.ok && result.pullRequest ? 'ok' : 'error',
        label: result.fusionnee ? 'Accepté & fusionné' : result.pullRequest ? 'PR créée' : result.decision === 'rejected' ? 'Refusé' : 'Erreur',
        message: result.pullRequest
          ? `PR #${result.pullRequest.numero} (${result.fusionnee ? 'fusionnée' : 'en attente'})`
          : (result.message || result.error || `Réponse ${response.status}`),
        trace: result.trace || null,
      });
      if (response.ok && result.pullRequest) effaceApercu();
      traiterPublication(response, result);
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      if (!publiee) workButton.disabled = false;
      if (confirmerBtn) confirmerBtn.disabled = false;
      if (modifierBtn) modifierBtn.disabled = false;
      if (annulerBtn) annulerBtn.disabled = false;
      afficheEtatCase();
    }
  }

  let demandes = null;

  async function work() {
    const intention = promptElement.value.trim() || promptDefaut;
    setStatus('');
    if (!openRouterKey) {
      const champCle = document.getElementById('openrouter-key');
      const saisie = champCle ? champCle.value.trim() : '';
      if (saisie && /^sk-or-[A-Za-z0-9_-]{8,}$/.test(saisie)) {
        openRouterKey = saisie;
        origine = memoriser ? 'navigateur' : 'session';
        ecrireStockage(saisie);
        renderKeyZone();
      } else if (saisie) {
        return setStatus(traduire('invalidKey', 'Cette clé ne ressemble pas à une clé OpenRouter (elle commence par sk-or-).'), 'error');
      } else {
        return setStatus(traduire('keyNeeded', 'Ajoutez d’abord votre clé OpenRouter ou cliquez sur « Connexion avec OpenRouter ».'), 'error');
      }
    }
    if (!projectId) return setStatus('Indiquez l’identifiant d’un projet enregistré dans le code à intégrer.', 'error');
    if (intention.length < 3) return setStatus('Décrivez ce que vous voulez construire.', 'error');
    if (modeImages === 'reinterpretees' && !photoFacultative && !photo) return setStatus(texteContribution('photoNeeded', 'Ajoutez une photo : seule sa version illustrée sera publiée.'), 'error');

    effaceApercu();
    demandes?.propose(false);
    workButton.disabled = true;
    const preview = apercuAvant;
    suisConceptDemande();
    engage();
    setStatus('Construction et audit…', 'encours');
    try {
      const response = await fetch('/api/work', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-openrouter-key': openRouterKey },
        body: JSON.stringify({ projectId, protocol: 'TRUE/0.1', langue: langueConseils, intention, context: contexte,
          hostContext: contexteHote(), preview, ...demandeImage(), ...attribution() })
      });
      const result = await response.json().catch(() => ({}));
      const estOkApercu = response.ok && result.decision === 'approved' && result.preview && result.contribution;
      const estOkPub = response.ok && Boolean(result.pullRequest);
      const signale = result.signalement && demandes?.signalement(result.signalement.statut);
      const estSignale = result.signalement?.statut === 'envoye';
      if (signale) result.message = signale.message;
      ajouteHistorique({
        date: new Date().toISOString(),
        mode: apercuAvant ? 'Aperçu' : 'Envoi direct',
        intention,
        kind: estOkApercu || estOkPub || estSignale ? 'ok' : 'error',
        label: estSignale
          ? signale?.label ?? 'Signalé'
          : estOkApercu
          ? 'Aperçu prêt'
          : result.fusionnee
            ? 'Accepté & fusionné'
          : result.pullRequest
              ? 'PR créée'
              : result.decision === 'rejected'
                ? 'Refusé'
                : 'Erreur',
        message: result.pullRequest
          ? `PR #${result.pullRequest.numero} (${result.fusionnee ? 'fusionnée' : 'en attente'})`
          : messageResultat(result, `Réponse ${response.status}`),
        trace: result.trace || null,
      });
      if (estOkApercu) {
        afficheApercu(result);
        setStatus(result.message || 'Aperçu prêt : confirmez pour publier ou annulez.', 'ok');
      } else if (result.signalement) {
        setStatus(result.message, estSignale ? 'ok' : 'error');
      } else {
        traiterPublication(response, result);
        if (result.decision === 'rejected') demandes?.propose(true, typeof result.promptAcceptable === 'string' ? result.promptAcceptable : '');
      }
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      if (!publiee) workButton.disabled = false;
      afficheEtatCase();
    }
  }

  function afficherInterface() {
    if (connectLoader) connectLoader.hidden = true;
    if (connectContent) connectContent.hidden = false;
    const embeddedDemo = estDemo && window.parent !== window;
    const popup = window.parent === window && window.opener && typeof window.resizeBy === 'function';
    if ((!embeddedDemo && !popup) || typeof ResizeObserver !== 'function') return;
    const shell = document.querySelector('.connect-shell');
    let ajustement;
    // Brave fausse outerHeight : on corrige donc l'écart entre la page visible et son contenu.
    const ajuste = () => {
      const ecart = Math.min(window.screen.availHeight, Math.ceil(shell.getBoundingClientRect().height)) - document.documentElement.clientHeight;
      if (Math.abs(ecart) > 1) window.resizeBy(0, ecart);
    };
    new ResizeObserver(() => {
      const height = Math.ceil(shell.getBoundingClientRect().height);
      if (embeddedDemo) {
        window.parent.postMessage({ type: 'true:demo-height', height }, '*');
        return;
      }
      clearTimeout(ajustement);
      ajustement = setTimeout(() => { ajuste(); ajustement = setTimeout(ajuste, 300); }, 60);
    }).observe(shell);
  }

  majModeApercu();
  majBoutonHistorique();
  renderKeyZone();
  if (estDemo) {
    const notice = document.getElementById('demo-notice');
    notice.textContent = traduire('demoNotice', notice.textContent);
    notice.hidden = window.parent !== window;
    // Le formulaire de création montre en direct les champs que le futur projet autorise.
    window.addEventListener?.('message', event => {
      if (event.source === window.parent && event.data?.type === 'true:demo-formats') appliqueFormats(event.data.formats);
    });
    for (const control of [promptElement, workButton, previewModeInput, historyToggle, photoInput, imageMode, cameraOpen]) {
      if (control) control.disabled = true;
    }
    chargeDirectivesProjet().finally(afficherInterface);
    return;
  }

  const micro = document.getElementById('micro');
  if (micro && window.TrueDictee?.possible) {
    let arrete = null, occupe = false;
    const etat = (nom) => {
      micro.dataset.etat = nom;
      micro.disabled = nom === 'transcrit';
      const libelle = nom === 'ecoute' ? texteContribution('microStop', 'Arrêter et transcrire') : texteContribution('micro', 'Dicter au micro');
      micro.title = libelle;
      micro.setAttribute('aria-label', libelle);
    };
    const transcrit = async (blob) => {
      arrete = null;
      etat('transcrit');
      setStatus(texteContribution('microWait', 'Transcription…'), 'encours');
      try {
        const reponse = await fetch('/api/transcribe', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-openrouter-key': openRouterKey },
          body: JSON.stringify({ audio: await window.TrueDictee.enWav(blob), projet: titreProjet }),
        });
        const { texte } = await reponse.json();
        if (!reponse.ok) throw Error();
        if (!texte) return setStatus(texteContribution('microEmpty', 'Aucune parole entendue. Réessayez plus près du micro.'), 'error');
        promptElement.value = [promptElement.value.trim(), texte].filter(Boolean).join(' ');
        promptElement.dispatchEvent(new Event('input', { bubbles: true }));
        promptElement.focus();
        setStatus('');
      } catch {
        setStatus(texteContribution('microFailed', 'La transcription a échoué. Réessayez, ou écrivez votre demande.'), 'error');
      } finally { etat('pret'); }
    };
    etat('pret');
    micro.hidden = false;
    micro.addEventListener('click', async () => {
      if (arrete) return arrete();
      if (occupe) return;
      if (!openRouterKey) return setStatus(traduire('keyNeeded', 'Ajoutez d’abord votre clé OpenRouter ou cliquez sur « Connexion avec OpenRouter ».'), 'error');
      occupe = true;
      try {
        arrete = await window.TrueDictee.demarre({ surFin: transcrit });
        etat('ecoute');
        setStatus(texteContribution('microListen', 'Je vous écoute. Appuyez de nouveau pour arrêter (90 secondes maximum).'));
      } catch {
        setStatus(texteContribution('microDenied', 'Micro indisponible ou refusé. Autorisez-le dans le navigateur.'), 'error');
      } finally { occupe = false; }
    });
  }

  appliqueMode();
  workButton.addEventListener('click', work);
  if (repo) {
    demandes = window.TrueDemandes?.demarre({
      repo, langue: langueConseils, champ: promptElement, setStatus, engage,
      cle: () => openRouterKey, pseudo: () => nicknameInput?.value ?? '',
      sansCle: () => traduire('keyNeeded', 'Ajoutez d’abord votre clé OpenRouter ou cliquez sur « Connexion avec OpenRouter ».'),
    }) ?? null;
    if (ongletRestaure === 'demander') {
      demandes?.ouvre('demander');
      changeMode(false);
    }
    document.getElementById('demande-proposer')?.addEventListener?.('click', () => changeMode(false));
  }
  if (previewModeInput) {
    previewModeInput.addEventListener('change', () => {
      majModeApercu();
      try { window.localStorage.setItem(CLE_APERCU, String(apercuAvant)); } catch {}
      if (!apercuAvant) effaceApercu();
    });
  }
  if (historyToggle && historyZone) {
    historyToggle.addEventListener('click', () => {
      const ouvert = historyZone.hidden;
      historyZone.hidden = !ouvert;
      historyToggle.setAttribute('aria-expanded', String(ouvert));
      if (ouvert) {
        renderHistorique();
        historyZone.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }
  if (directivesToggle && directivesDetails) {
    directivesToggle.addEventListener('click', () => {
      const ouvert = directivesDetails.hidden;
      directivesDetails.hidden = !ouvert;
      directivesToggle.setAttribute('aria-expanded', String(ouvert));
      directivesToggle.textContent = phrase(ouvert ? '− Réduire' : '+ Directives');
    });
  }
  window.addEventListener?.('beforeunload', libereApercuUrl);
  if (promptRestaure && promptElement && !promptElement.value) {
    promptElement.value = promptRestaure;
  }
  afficheContexte();
  afficheEtatCase();
  const hostOrigin = params.get('hostOrigin');
  let hostUrl;
  try { if (hostOrigin) hostUrl = new URL(hostOrigin); } catch {}
  if (!estDemo && window.opener && hostUrl?.origin === hostOrigin && /^https?:$/.test(hostUrl.protocol)) {
    const opener = window.opener;
    window.addEventListener('message', event => {
      if (event.source !== opener || event.origin !== hostOrigin || event.data?.type !== 'true:host-cell' || engagee) return;
      const match = typeof event.data.cell === 'string' && /^(\d{1,6}),(\d{1,6})$/.exec(event.data.cell);
      const cell = match ? { x: Number(match[1]), y: Number(match[2]) } : null;
      let concept = null;
      try {
        const raw = event.data.concept;
        const value = typeof raw === 'string' && raw.length <= 1200 ? JSON.parse(raw) : null;
        if (typeof value?.id === 'string' && /^[a-z0-9_-]{1,80}$/i.test(value.id)
          && typeof value.name === 'string' && value.name.trim() && value.name.length <= 120
          && !/[\u0000-\u001f\u007f]/.test(value.name)) {
          concept = { id: value.id, name: value.name.trim() };
        }
      } catch {}
      const anchor = typeof event.data.anchor === 'string' && /^[a-z]{1,20}:[a-z0-9_-]{1,80}(?:,[a-z0-9_-]{1,80}){1,3}$/.test(event.data.anchor) ? event.data.anchor : '';
      if (anchor === hostAnchor && cell?.x === hostCell?.x && cell?.y === hostCell?.y
        && concept?.id === hostConcept?.id && concept?.name === hostConcept?.name) return;
      hostCell = cell;
      hostConcept = concept;
      hostAnchor = anchor;
      effaceApercu();
      conceptDemande = null;
      suisConceptDemande();
      afficheContexte();
      afficheEtatCase();
      setStatus('');
    });
    previensHote = type => opener.postMessage({ type }, hostOrigin);
    previensHote('true:host-ready');
  }
  Promise.allSettled([chargeDirectivesProjet(), finaliserConnexionOpenRouter()])
    .finally(() => {
      afficherInterface();
      if (camera && params.get('camera') === '1' && sources.camera && !photo) ouvreCamera();
    });
})();