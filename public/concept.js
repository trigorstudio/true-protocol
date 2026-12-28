// Demande d'ajout d'un concept, dans les langues de la fenêtre TRUE : « ajoute le concept de trou noir ».
const DEBUT = [
  /^(?:s'il te pla[iî]t,?\s+)?(?:je (?:veux|voudrais) )?(?:ajoute[rz]?|cr[ée]{1,2}(?:e|er|ez)?|rajoute[rz]?)[- ](?:moi )?(?:le |un |ce )?(?:nouveau )?concept\s*(?::|(?:de la |de l'|du |des |de |d'))?\s*(.+)$/i,
  /^(?:please )?(?:i want to )?(?:add|create) (?:the |a |this )?(?:new )?concept\s*(?::|of the |of an? |of )?\s*(.+)$/i,
  /^(?:añade|agrega|crea|añadir|agregar|crear) (?:el |un )?(?:nuevo )?concepto\s*(?::|de la |del |de )?\s*(.+)$/i,
  /^(?:adicion[ae]r?|cri[ae]r?|acrescent[ae]r?) (?:o |um )?(?:novo )?conceito\s*(?::|da |do |de )?\s*(.+)$/i,
  /^füge? (?:das |ein )?(?:neues )?konzept\s*(?::|der |des |von )?\s*(.+?)\s+hinzu$/i,
  /^(?:コンセプト|概念)[「『]?(.+?)[」』]?を(?:追加|作成)/,
  /^[「『]?(.+?)[」』]?(?:という|の)(?:コンセプト|概念)を(?:追加|作成)/,
];
const SUITE = /\s*(?:[.,;:!?\n(]|\s(?:expliqu|avec |explained |using |with |explicad|con |com |erklärt|mit )).*$/isu;

export function idConcept(nom) {
  const slug = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  return slug || `c-${[...nom].map(c => c.codePointAt(0).toString(36)).join('').slice(0, 70)}`;
}

export function nouveauConcept(demande) {
  const texte = String(demande ?? '').normalize('NFC').replaceAll('’', "'").trim();
  for (const debut of DEBUT) {
    const nom = debut.exec(texte.split('\n')[0].replace(/[.!\s]+$/, ''))?.[1].replace(SUITE, '').replace(/^["'«“\s]+|["'»”\s]+$/g, '');
    if (nom && nom.length <= 60 && !/[\u0000-\u001f\u007f]/.test(nom)) return { id: idConcept(nom), name: nom[0].toUpperCase() + nom.slice(1) };
  }
  return null;
}

// La fenêtre TRUE est un script classique : elle lit la fonction ici.
if (typeof window !== 'undefined') window.nouveauConcept = nouveauConcept;
