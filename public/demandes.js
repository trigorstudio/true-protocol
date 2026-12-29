// Onglet « Suggestion » de la fenêtre TRUE : demandes traduites, votes et statuts.
window.TrueDemandes = (() => {
  // Ordre des langues : fr, en, es, de, pt, ja.
  const LANGUES = ['fr', 'en', 'es', 'de', 'pt', 'ja'];
  const TEXTES = {
    contribuer: ['Contribuer', 'Contribute', 'Contribuir', 'Beitragen', 'Contribuir', '貢献する'],
    demander: ['Suggestion', 'Suggestion', 'Sugerencia', 'Vorschlag', 'Sugestão', '提案'],
    aide: ['Une idée que TRUE ne peut pas ajouter ? Proposez-la au créateur du projet, votre proposition sera traduite dans toutes les langues de TRUE, et les contributeurs de TRUE pourront voter pour la faire remonter en priorité.', 'An idea TRUE cannot add? Suggest it to the project creator. Your suggestion will be translated into all TRUE languages, and TRUE contributors can vote to move it up the list.', '¿Una idea que TRUE no puede añadir? Propónsela al creador del proyecto. Tu propuesta se traducirá a todos los idiomas de TRUE y los colaboradores de TRUE podrán votarla para darle prioridad.', 'Eine Idee, die TRUE nicht hinzufügen kann? Schlage sie dem Ersteller des Projekts vor. Dein Vorschlag wird in alle Sprachen von TRUE übersetzt, und die Mitwirkenden von TRUE können dafür stimmen, damit er Vorrang bekommt.', 'Uma ideia que o TRUE não pode adicionar? Sugira ao criador do projeto. Sua proposta será traduzida para todos os idiomas do TRUE, e os colaboradores do TRUE poderão votar para dar prioridade a ela.', 'TRUEでは追加できないアイデアがありますか？プロジェクトの作成者に提案しましょう。提案はTRUEの全言語に翻訳され、TRUEの貢献者が投票して優先度を上げられます。'],
    exemple: ['Ex. :', 'E.g.', 'P. ej.:', 'Z. B.', 'Ex.:', '例：'],
    champ: ['Votre suggestion', 'Your suggestion', 'Tu sugerencia', 'Dein Vorschlag', 'Sua sugestão', 'あなたの提案'],
    preparer: ['Traduire et relire', 'Translate and review', 'Traducir y revisar', 'Übersetzen und prüfen', 'Traduzir e revisar', '翻訳して確認'],
    traduction: ['Vérification et traduction…', 'Checking and translating…', 'Verificando y traduciendo…', 'Wird geprüft und übersetzt …', 'Verificando e traduzindo…', '確認と翻訳中…'],
    recu: ['Le créateur lira :', 'The creator will read:', 'El creador leerá:', 'Der Ersteller liest:', 'O criador lerá:', '作成者に届く文章：'],
    publier: ['Envoyer la suggestion', 'Send the suggestion', 'Enviar la sugerencia', 'Vorschlag senden', 'Enviar a sugestão', '提案を送信'],
    annuler: ['Modifier', 'Edit', 'Modificar', 'Bearbeiten', 'Editar', '編集'],
    envoi: ['Envoi…', 'Sending…', 'Enviando…', 'Wird gesendet …', 'Enviando…', '送信中…'],
    envoyee: ['Suggestion envoyée. Elle est maintenant ouverte aux votes.', 'Suggestion sent. It is now open to votes.', 'Sugerencia enviada. Ya se puede votar.', 'Vorschlag gesendet. Er steht jetzt zur Abstimmung.', 'Sugestão enviada. Já está aberta a votos.', '提案を送信しました。投票を受け付けています。'],
    liste: ['Suggestions', 'Suggestions', 'Sugerencias', 'Vorschläge', 'Sugestões', '提案一覧'],
    chargement: ['Chargement des suggestions…', 'Loading suggestions…', 'Cargando sugerencias…', 'Vorschläge werden geladen …', 'Carregando sugestões…', '提案を読み込み中…'],
    vide: ['Aucune suggestion pour l’instant. Écrivez la première.', 'No suggestions yet. Write the first one.', 'Todavía no hay sugerencias. Escribe la primera.', 'Noch keine Vorschläge. Schreibe den ersten.', 'Ainda não há sugestões. Escreva a primeira.', 'まだ提案はありません。最初の提案を書いてください。'],
    traitees: ['Suggestions traitées', 'Closed suggestions', 'Sugerencias cerradas', 'Erledigte Vorschläge', 'Sugestões encerradas', '対応済みの提案'],
    original: ['Message original', 'Original message', 'Mensaje original', 'Originalnachricht', 'Mensagem original', '元のメッセージ'],
    anonyme: ['Anonyme', 'Anonymous', 'Anónimo', 'Anonym', 'Anônimo', '匿名'],
    voter: ['Voter pour cette suggestion', 'Vote for this suggestion', 'Votar por esta sugerencia', 'Für diesen Vorschlag stimmen', 'Votar nesta sugestão', 'この提案に投票'],
    connexion: ['Vous êtes le créateur ? Connectez-vous avec GitHub', 'Are you the creator? Sign in with GitHub', '¿Eres el creador? Conéctate con GitHub', 'Bist du der Ersteller? Mit GitHub anmelden', 'Você é o criador? Entre com o GitHub', '作成者の方はGitHubでログイン'],
    attente: ['Terminez la connexion dans la fenêtre GitHub.', 'Finish signing in in the GitHub window.', 'Termina la conexión en la ventana de GitHub.', 'Schließe die Anmeldung im GitHub-Fenster ab.', 'Conclua o acesso na janela do GitHub.', 'GitHubのウィンドウでログインを完了してください。'],
    bloquee: ['Le navigateur a bloqué la fenêtre GitHub. Autorisez-la puis réessayez.', 'The browser blocked the GitHub window. Allow it and try again.', 'El navegador bloqueó la ventana de GitHub. Permítela e inténtalo de nuevo.', 'Der Browser hat das GitHub-Fenster blockiert. Erlaube es und versuche es erneut.', 'O navegador bloqueou a janela do GitHub. Permita-a e tente de novo.', 'ブラウザがGitHubのウィンドウをブロックしました。許可してからもう一度お試しください。'],
    signalement_envoye: ['Merci, le créateur du projet est averti. Rien n’a été ajouté.', 'Thank you, the project creator has been notified. Nothing was added.', 'Gracias, el creador del proyecto ha sido avisado. No se ha añadido nada.', 'Danke, der Ersteller des Projekts wurde benachrichtigt. Es wurde nichts hinzugefügt.', 'Obrigado, o criador do projeto foi avisado. Nada foi adicionado.', 'ありがとうございます。プロジェクトの作成者に通知しました。何も追加されていません。'],
    signalement_limite: ['Le créateur a déjà reçu plusieurs signalements aujourd’hui. Réessayez demain.', 'The creator has already received several reports today. Try again tomorrow.', 'El creador ya ha recibido varios avisos hoy. Inténtalo de nuevo mañana.', 'Der Ersteller hat heute bereits mehrere Meldungen erhalten. Versuche es morgen erneut.', 'O criador já recebeu vários avisos hoje. Tente de novo amanhã.', '作成者は本日すでに複数の報告を受け取っています。明日もう一度お試しください。'],
    signalement_echec: ['Le signalement n’a pas pu être envoyé au créateur. Réessayez.', 'The report could not be sent to the creator. Try again.', 'No se pudo enviar el aviso al creador. Inténtalo de nuevo.', 'Die Meldung konnte nicht an den Ersteller gesendet werden. Versuche es erneut.', 'Não foi possível enviar o aviso ao criador. Tente de novo.', '作成者に報告を送信できませんでした。もう一度お試しください。'],
    signale: ['Signalé', 'Reported', 'Avisado', 'Gemeldet', 'Avisado', '報告済み'],
    proposer: ['En faire une suggestion', 'Turn it into a suggestion', 'Convertirlo en sugerencia', 'Als Vorschlag senden', 'Transformar em sugestão', '提案として送る'],
    variante: ['Obtenir un prompt acceptable', 'Get an acceptable prompt', 'Obtener un prompt aceptable', 'Zulässigen Prompt anzeigen', 'Obter um prompt aceitável', '受け入れられるプロンプトを見る'],
    varianteTitre: ['Prompt proposé selon les règles du projet', 'Suggested prompt that follows the project rules', 'Prompt propuesto según las reglas del proyecto', 'Vorgeschlagener Prompt nach den Projektregeln', 'Prompt sugerido segundo as regras do projeto', 'プロジェクトのルールに沿った提案'],
    utiliser: ['Utiliser ce prompt', 'Use this prompt', 'Usar este prompt', 'Diesen Prompt verwenden', 'Usar este prompt', 'このプロンプトを使う'],
  };
  const STATUTS = {
    ouverte: ['Ouverte', 'Open', 'Abierta', 'Offen', 'Aberta', '受付中'],
    appliquee: ['Appliquée', 'Applied', 'Aplicada', 'Umgesetzt', 'Aplicada', '対応済み'],
    retiree: ['Retirée', 'Withdrawn', 'Retirada', 'Zurückgezogen', 'Retirada', '取り下げ'],
    bannie: ['Bannie', 'Banned', 'Bloqueada', 'Gesperrt', 'Banida', '禁止'],
  };
  const ACTIONS = {
    ouverte: ['Rouvrir', 'Reopen', 'Reabrir', 'Wieder öffnen', 'Reabrir', '再開'],
    appliquee: ['Appliquée', 'Applied', 'Aplicada', 'Umgesetzt', 'Aplicado', '対応済みにする'],
    retiree: ['Retirer', 'Withdraw', 'Retirar', 'Zurückziehen', 'Retirar', '取り下げる'],
    bannie: ['Bannir', 'Ban', 'Bloquear', 'Sperren', 'Banir', '禁止する'],
  };
  const ERREURS = {
    'request-rejected': ['Suggestion refusée.', 'Suggestion refused.', 'Sugerencia rechazada.', 'Vorschlag abgelehnt.', 'Sugestão recusada.', '提案は受け付けられませんでした。'],
    'code-forbidden': ['Les liens et le code ne sont pas acceptés. Décrivez votre idée avec des mots.', 'Links and code are not accepted. Describe your idea in words.', 'No se aceptan enlaces ni código. Describe tu idea con palabras.', 'Links und Code sind nicht erlaubt. Beschreibe deine Idee in Worten.', 'Links e código não são aceitos. Descreva sua ideia com palavras.', 'リンクとコードは使えません。アイデアを言葉で説明してください。'],
    'invalid-request': ['Écrivez une suggestion de 5 à 800 caractères.', 'Write a suggestion of 5 to 800 characters.', 'Escribe una sugerencia de 5 a 800 caracteres.', 'Schreibe einen Vorschlag mit 5 bis 800 Zeichen.', 'Escreva uma sugestão de 5 a 800 caracteres.', '5〜800文字で提案を書いてください。'],
    'openrouter-refused': ['OpenRouter a refusé la clé, ou elle n’a plus de crédit.', 'OpenRouter refused the key, or it has no credit left.', 'OpenRouter rechazó la clave o no le queda saldo.', 'OpenRouter hat den Schlüssel abgelehnt oder das Guthaben ist aufgebraucht.', 'O OpenRouter recusou a chave ou ela está sem crédito.', 'OpenRouterにキーが拒否されたか、残高がありません。'],
    'translation-failed': ['La vérification a échoué. Réessayez.', 'The check failed. Try again.', 'La verificación falló. Inténtalo de nuevo.', 'Die Prüfung ist fehlgeschlagen. Versuche es erneut.', 'A verificação falhou. Tente de novo.', '確認に失敗しました。もう一度お試しください。'],
    'request-expired': ['Cette relecture a expiré. Relancez la traduction.', 'This review has expired. Translate again.', 'Esta revisión ha caducado. Vuelve a traducir.', 'Diese Prüfung ist abgelaufen. Übersetze erneut.', 'Esta revisão expirou. Traduza de novo.', '確認の有効期限が切れました。もう一度翻訳してください。'],
    'not-owner': ['Ce compte GitHub n’a pas les droits sur ce projet.', 'This GitHub account has no rights on this project.', 'Esta cuenta de GitHub no tiene permisos en este proyecto.', 'Dieses GitHub-Konto hat keine Rechte an diesem Projekt.', 'Esta conta do GitHub não tem permissão neste projeto.', 'このGitHubアカウントにはこのプロジェクトの権限がありません。'],
    'app-missing': ['Ce projet n’a pas encore installé l’app GitHub de TRUE.', 'This project has not installed the TRUE GitHub app yet.', 'Este proyecto aún no ha instalado la app de TRUE en GitHub.', 'Dieses Projekt hat die TRUE-GitHub-App noch nicht installiert.', 'Este projeto ainda não instalou o app do TRUE no GitHub.', 'このプロジェクトにはTRUEのGitHubアプリがまだインストールされていません。'],
    'issues-permission': ['Le créateur doit autoriser les « Issues » pour l’app TRUE sur ce dépôt.', 'The creator must allow “Issues” for the TRUE app on this repository.', 'El creador debe autorizar las «Issues» para la app TRUE en este repositorio.', 'Der Ersteller muss „Issues“ für die TRUE-App in diesem Repository erlauben.', 'O criador precisa permitir “Issues” para o app TRUE neste repositório.', '作成者がこのリポジトリでTRUEアプリに「Issues」を許可する必要があります。'],
    'unknown-request': ['Cette suggestion n’est plus ouverte.', 'This suggestion is no longer open.', 'Esta sugerencia ya no está abierta.', 'Dieser Vorschlag ist nicht mehr offen.', 'Esta sugestão não está mais aberta.', 'この提案は受付を終了しています。'],
    echec: ['GitHub n’a pas répondu. Réessayez.', 'GitHub did not respond. Try again.', 'GitHub no respondió. Inténtalo de nuevo.', 'GitHub hat nicht geantwortet. Versuche es erneut.', 'O GitHub não respondeu. Tente de novo.', 'GitHubから応答がありません。もう一度お試しください。'],
  };

  function demarre({ repo, langue, champ, setStatus, engage, cle, pseudo, sansCle }) {
    const $ = id => document.getElementById(id);
    const onglets = $('connect-tabs');
    if (!onglets) return null;
    const index = Math.max(0, LANGUES.indexOf(langue));
    const dit = nom => TEXTES[nom][index];
    const zone = $('demandes-zone'), preparer = $('demande-preparer'), proposer = $('demande-proposer');
    const boutons = { contribuer: $('tab-contribuer'), demander: $('tab-demander') };
    const cleVotes = `true.demandes.${repo.toLowerCase()}`;
    let mesVotes;
    try { mesVotes = new Set(JSON.parse(window.localStorage.getItem(cleVotes))); } catch { mesVotes = new Set(); }
    let etat = null, brouillon = null, apresConnexion = null, placeholder = champ.placeholder, exemple = '';

    const creer = (balise, classe, texte) => {
      const noeud = document.createElement(balise);
      if (classe) noeud.className = classe;
      if (texte !== undefined) noeud.textContent = texte;
      if (balise === 'button') noeud.type = 'button';
      return noeud;
    };
    const erreur = resultat => setStatus([(ERREURS[resultat?.error] ?? ERREURS.echec)[index],
      resultat?.error === 'request-rejected' ? resultat.missing : ''].filter(Boolean).join(' '), 'error');

    async function envoie(corps, entetes = {}) {
      const reponse = await fetch('/api/votes', {
        method: 'POST', headers: { 'content-type': 'application/json', ...entetes }, body: JSON.stringify({ projet: repo, ...corps }),
      });
      const resultat = await reponse.json().catch(() => ({}));
      return reponse.ok ? resultat : Promise.reject(resultat);
    }

    function connecte(suite) {
      apresConnexion = suite ?? null;
      const fenetre = window.open(`/api/votes?${new URLSearchParams({ login: 'fenetre', lang: LANGUES[index] })}`, 'true-github', 'width=620,height=760');
      setStatus(fenetre ? dit('attente') : dit('bloquee'), fenetre ? '' : 'error');
    }
    window.addEventListener('storage', async (event) => {
      if (event.key !== 'true.github-connecte') return;
      const suite = apresConnexion;
      apresConnexion = null;
      setStatus('');
      await charge();
      if (etat?.connecte && !etat.admin && !suite) return erreur({ error: 'not-owner' });
      suite?.();
    });

    // Une action GitHub : si la session a expiré, on se connecte puis on la rejoue une fois.
    async function agit(bouton, corps, surFin) {
      const essaie = async (premier) => {
        bouton.disabled = true;
        try { surFin(await envoie(corps)); rendu(); } catch (resultat) {
          if (resultat?.error === 'login-required' && premier) connecte(() => essaie(false)); else erreur(resultat);
        } finally { bouton.disabled = false; }
      };
      if (etat?.connecte) await essaie(true); else connecte(() => essaie(false));
    }

    // Se connecter recharge la liste entre le clic et la réponse.
    const actuelle = numero => etat.demandes.find(d => d.numero === numero) ?? {};

    function carte(demande) {
      const item = creer('li', 'demande');
      const mien = mesVotes.has(demande.numero);
      const vote = creer('button', 'demande-vote', `▲ ${demande.votes}`);
      vote.setAttribute('aria-pressed', String(mien));
      vote.setAttribute('aria-label', `${dit('voter')} (${demande.votes})`);
      vote.disabled = demande.statut !== 'ouverte';
      vote.addEventListener('click', () => agit(vote, { action: 'voter', numero: demande.numero, value: !mien }, ({ value, votes }) => {
        actuelle(demande.numero).votes = votes;
        if (value) mesVotes.add(demande.numero); else mesVotes.delete(demande.numero);
        try { window.localStorage.setItem(cleVotes, JSON.stringify([...mesVotes])); } catch {}
        setStatus('');
      }));
      const corps = creer('div', 'demande-corps');
      corps.append(creer('p', '', demande.textes[LANGUES[index]] ?? demande.original));
      const infos = creer('div', 'demande-infos');
      if (demande.statut !== 'ouverte') infos.append(creer('b', `demande-statut ${demande.statut}`, STATUTS[demande.statut][index]));
      infos.append(creer('span', '', demande.auteur || dit('anonyme')),
        creer('span', '', new Date(demande.date).toLocaleDateString(LANGUES[index])));
      const lien = creer('a', '', `GitHub #${demande.numero}`);
      if (/^https:\/\/github\.com\//.test(demande.url)) { lien.href = demande.url; lien.target = '_blank'; lien.rel = 'noopener noreferrer'; }
      infos.append(lien);
      corps.append(infos);
      if (demande.langue !== LANGUES[index]) {
        const details = creer('details', 'demande-original');
        const original = creer('p', '', demande.original);
        original.lang = demande.langue;
        details.append(creer('summary', '', `${dit('original')} (${demande.langue})`), original);
        corps.append(details);
      }
      if (etat.admin) {
        const gestion = creer('div', 'demande-gestion');
        for (const statut of demande.statut === 'ouverte' ? ['appliquee', 'retiree', 'bannie'] : ['ouverte']) {
          const bouton = creer('button', 'history-close', ACTIONS[statut][index]);
          bouton.addEventListener('click', () => agit(bouton, { action: 'statut', numero: demande.numero, statut }, (resultat) => {
            Object.assign(actuelle(demande.numero), resultat.demande);
            setStatus('');
          }));
          gestion.append(bouton);
        }
        corps.append(gestion);
      }
      item.append(vote, corps);
      return item;
    }

    function relecture() {
      const bloc = creer('div', 'demande-relecture');
      const { textes, createur } = brouillon;
      const texte = creer('p', '', textes[createur]);
      texte.lang = createur;
      const annuler = creer('button', 'history-toggle', dit('annuler'));
      annuler.addEventListener('click', () => { brouillon = null; rendu(); champ.focus(); });
      const publier = creer('button', 'work-button', dit('publier'));
      publier.addEventListener('click', async () => {
        publier.disabled = annuler.disabled = true;
        setStatus(dit('envoi'), 'encours');
        try {
          const { demande } = await envoie({ action: 'publier', jeton: brouillon.jeton });
          brouillon = null;
          champ.value = '';
          etat = etat ?? { demandes: [] };
          etat.demandes = [demande, ...etat.demandes.filter(d => d.numero !== demande.numero)];
          rendu();
          setStatus(dit('envoyee'), 'ok');
        } catch (resultat) {
          publier.disabled = annuler.disabled = false;
          erreur(resultat);
        }
      });
      const actions = creer('div', 'demande-relecture-actions');
      actions.append(annuler, publier);
      bloc.append(creer('strong', '', `${dit('recu')} (${createur})`), texte, actions);
      return bloc;
    }

    function rendu() {
      preparer.parentElement.hidden = zone.hidden || Boolean(brouillon);
      const contenu = brouillon ? [relecture()] : [];
      if (etat) {
        const tri = (a, b) => b.votes - a.votes || b.numero - a.numero;
        const ouvertes = etat.demandes.filter(d => d.statut === 'ouverte').sort(tri);
        const fermees = etat.demandes.filter(d => d.statut !== 'ouverte').sort((a, b) => b.numero - a.numero);
        contenu.push(creer('h2', '', `${dit('liste')} (${ouvertes.length})`));
        if (ouvertes.length) {
          const liste = creer('ul', 'demande-liste');
          liste.append(...ouvertes.map(carte));
          contenu.push(liste);
        } else contenu.push(creer('p', 'history-empty', dit('vide')));
        if (fermees.length) {
          const bloc = creer('details', 'demande-fermees');
          bloc.open = Boolean(zone.querySelector('.demande-fermees')?.open);
          const liste = creer('ul', 'demande-liste');
          liste.append(...fermees.map(carte));
          bloc.append(creer('summary', '', `${dit('traitees')} (${fermees.length})`), liste);
          contenu.push(bloc);
        }
        if (!etat.connecte) {
          const lien = creer('button', 'demande-connexion', dit('connexion'));
          lien.addEventListener('click', () => connecte());
          contenu.push(lien);
        }
      }
      zone.replaceChildren(...contenu);
    }

    async function charge() {
      if (!etat) zone.replaceChildren(creer('p', 'history-empty', dit('chargement')));
      try {
        const reponse = await fetch(`/api/votes?projet=${encodeURIComponent(repo)}`, { cache: 'no-store' });
        const resultat = await reponse.json();
        if (!reponse.ok) throw resultat;
        etat = resultat;
      } catch (resultat) { erreur(resultat); }
      rendu();
    }

    async function prepare() {
      const texte = champ.value.trim();
      if (texte.length < 5 || texte.length > 800) return erreur({ error: 'invalid-request' });
      if (!cle()) return setStatus(sansCle(), 'error');
      engage();
      preparer.disabled = champ.readOnly = true;
      setStatus(dit('traduction'), 'encours');
      try {
        brouillon = await envoie({ action: 'preparer', texte, auteur: pseudo(), lang: LANGUES[index] }, { 'x-openrouter-key': cle() });
        setStatus('');
        rendu();
      } catch (resultat) { erreur(resultat); } finally { preparer.disabled = champ.readOnly = false; }
    }

    function invite() {
      const demander = document.body.dataset.onglet === 'demander';
      champ.placeholder = !demander ? placeholder : exemple ? `${dit('exemple')} ${exemple}` : dit('champ');
      champ.setAttribute('aria-label', demander ? dit('champ') : placeholder);
    }

    function ouvre(nom) {
      const demander = nom === 'demander';
      if ((document.body.dataset.onglet === 'demander') === demander) return;
      if (demander) placeholder = champ.placeholder;
      document.body.dataset.onglet = nom;
      for (const [cleOnglet, bouton] of Object.entries(boutons)) {
        bouton.setAttribute('aria-selected', String(cleOnglet === nom));
        bouton.tabIndex = cleOnglet === nom ? 0 : -1;
      }
      invite();
      zone.hidden = $('demande-aide').hidden = !demander;
      refuse(false);
      setStatus('');
      rendu();
      if (demander) charge();
    }

    for (const [nom, bouton] of Object.entries(boutons)) {
      bouton.textContent = dit(nom);
      bouton.addEventListener('click', () => ouvre(nom));
      bouton.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        const autre = nom === 'demander' ? 'contribuer' : 'demander';
        ouvre(autre);
        boutons[autre].focus();
      });
    }
    const voir = $('variante-voir'), variante = $('variante'), utiliser = variante.querySelector('button');
    const refuse = (visible, prompt = '') => {
      proposer.hidden = !visible;
      voir.hidden = !visible || !prompt;
      variante.hidden = true;
      voir.setAttribute('aria-expanded', 'false');
      variante.querySelector('p').textContent = prompt;
    };
    voir.textContent = dit('variante');
    voir.addEventListener('click', () => {
      variante.hidden = !variante.hidden;
      voir.setAttribute('aria-expanded', String(!variante.hidden));
    });
    variante.querySelector('strong').textContent = dit('varianteTitre');
    utiliser.textContent = dit('utiliser');
    utiliser.addEventListener('click', () => {
      champ.value = variante.querySelector('p').textContent;
      champ.dispatchEvent(new Event('input', { bubbles: true }));
      refuse(false);
      setStatus('');
      champ.focus();
    });
    // Le texte relu est celui qui sera publié : le modifier relance la traduction.
    champ.addEventListener('input', () => { if (brouillon) { brouillon = null; rendu(); } });
    $('demande-aide').textContent = dit('aide');
    preparer.textContent = dit('preparer');
    preparer.addEventListener('click', prepare);
    proposer.textContent = dit('proposer');
    proposer.addEventListener('click', () => ouvre('demander'));
    onglets.hidden = false;
    return {
      ouvre,
      // Appelé quand true.md est lu, donc après que la fenêtre a pu changer le texte gris de l'onglet « Contribuer ».
      exemple: (texte) => { exemple = texte || ''; if (champ.placeholder !== dit('champ')) placeholder = champ.placeholder; invite(); },
      propose: refuse,
      signalement: statut => ({ label: dit('signale'), message: dit(`signalement_${statut}`) }),
    };
  }
  return { demarre };
})();
