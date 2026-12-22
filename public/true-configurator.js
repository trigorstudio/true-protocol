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
    const copyBtn = document.getElementById('cfg-copy');
    const downloadBtn = document.getElementById('cfg-download');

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

    modal.addEventListener('input', majApercu);
    modal.addEventListener('change', majApercu);

    openBtn.addEventListener('click', () => {
      majApercu();
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.hidden = false;
    });

    closeBtn?.addEventListener('click', () => {
      if (typeof modal.close === 'function') modal.close();
      else modal.hidden = true;
    });

    modal.addEventListener('click', (event) => {
      if (event.target === modal && typeof modal.close === 'function') modal.close();
    });

    copyBtn?.addEventListener('click', async () => {
      const md = genereTrueMd(lireConfig());
      if (window.TrueSiteI18n) return window.TrueSiteI18n.copy(copyBtn, md);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
      }
      copyBtn.textContent = 'Copié';
      setTimeout(() => { copyBtn.textContent = 'Copier true.md'; }, 1400);
    });

    downloadBtn?.addEventListener('click', () => {
      const md = genereTrueMd(lireConfig());
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'true.md';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    majApercu();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
