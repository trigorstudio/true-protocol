// Les listes sont gardées une minute par le CDN : après un ajout ou un vote, ce navigateur demande une copie neuve.
const CLE = 'true:frais';

export function noteChangement() {
  try { localStorage.setItem(CLE, Date.now()); } catch {}
}

export function frais() {
  try {
    const dernier = Number(localStorage.getItem(CLE)) || 0;
    return Date.now() - dernier < 180_000 ? `&frais=${dernier}` : '';
  } catch { return ''; }
}
