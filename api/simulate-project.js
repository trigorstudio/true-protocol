// Imagine le prochain ajout d'un visiteur sur un projet qui n'existe pas encore.
// Même générateur que les vraies contributions, payé par la clé du créateur. Rien n'est écrit sur GitHub.
import { parseDirectives } from '../src/directives.js';
import { documentFragment } from '../src/frame.js';
import { genereFragment } from '../src/generateur.js';
import { send } from './install-true-md.js';

const LANGUES = { fr: 'français', en: 'anglais', es: 'espagnol', de: 'allemand', pt: 'portugais', ja: 'japonais' };
const texte = (valeur, max) => (typeof valeur === 'string' ? valeur.slice(0, max) : '');

export function simulateProjectHandler({ genere = genereFragment } = {}) {
  return async function handler(req, res) {
    res.setHeader('cache-control', 'no-store');
    if (req.method !== 'POST') return send(res, 405, { error: 'method-not-allowed' });
    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch {}
    const cle = req.headers['x-openrouter-key'];
    if (!cle) return send(res, 401, { error: 'missing-openrouter-key' });
    if (typeof body?.content !== 'string' || !body.content.trim() || body.content.length > 20000
      || !Array.isArray(body.previous) || body.previous.length > 2) {
      return send(res, 400, { error: 'invalid-simulation' });
    }
    const existants = body.previous.map((ajout, i) => ({
      slug: `ajout-${i + 1}`, name: texte(ajout?.name, 80), html: texte(ajout?.html, 8000), css: texte(ajout?.css, 8000),
    }));
    try {
      const { name, html, css, js } = await genere({
        cle, existants, directives: parseDirectives(body.content),
        intention: `Imagine l'ajout n° ${existants.length + 1} d'un visiteur de ce projet : une idée précise et courte, dans l'esprit de sa description, différente des éléments déjà présents et placée à un endroit libre de la scène. Ne remplace rien. Textes en ${LANGUES[body.lang] ?? LANGUES.fr}.`,
      });
      return send(res, 200, { name, html, css, document: documentFragment({ html, css, js }), scripts: Boolean(js) });
    } catch (error) {
      const refus = /OpenRouter (401|402|403|429)/.exec(error.message)?.[1];
      return send(res, refus ? Number(refus) : 502, { error: 'simulation-failed' });
    }
  };
}

export default simulateProjectHandler();
