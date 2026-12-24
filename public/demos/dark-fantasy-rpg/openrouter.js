const PENDING = 'rpg.openrouter.pending';
const SESSION = 'true.openrouter.session', PERSIST = 'true.openrouter.persist';
const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export class OpenRouterSession {
  constructor({ session, local, cryptoImpl = globalThis.crypto, fetchImpl = globalThis.fetch, now = Date.now } = {}) {
    try { this.session = session || globalThis.sessionStorage; this.local = local || globalThis.localStorage; } catch {}
    this.crypto = cryptoImpl; this.fetch = fetchImpl; this.now = now;
    try { this.key = this.session?.getItem(SESSION) || this.local?.getItem(PERSIST) || ''; } catch { this.key = ''; }
  }
  get remembered() { try { return !!this.local?.getItem(PERSIST); } catch { return false; } }
  save(key, remember = false) {
    this.key = key.trim();
    try {
      this.session?.setItem(SESSION, this.key);
      if (remember && this.key) this.local?.setItem(PERSIST, this.key);
      else this.local?.removeItem(PERSIST);
    } catch { /* In-memory play still works when browser storage is disabled. */ }
  }
  forget() {
    this.key = '';
    try { this.session?.removeItem(SESSION); this.local?.removeItem(PERSIST); this.session?.removeItem(PENDING); } catch {}
  }
  async authorize({ callback, returnTo = callback, remember = false }) {
    const target = new URL(callback), back = new URL(returnTo);
    if (target.origin !== back.origin || target.username || target.password || back.username || back.password ||
        !(target.protocol === 'https:' || (target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname))))
      throw Error('Connexion indisponible sur cette adresse. Utilise la clé API.');
    target.search = ''; target.hash = '';
    const verifier = base64url(this.crypto.getRandomValues(new Uint8Array(32)));
    const challenge = base64url(await this.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const state = base64url(this.crypto.getRandomValues(new Uint8Array(24)));
    try {
      if (!this.session) throw Error();
      this.session.setItem(PENDING, JSON.stringify({ verifier, state, callback: target.href, returnTo: back.href, remember, created: this.now() }));
    } catch { throw Error('Autorise le stockage de session ou utilise une clé API.'); }
    const url = new URL('https://openrouter.ai/auth');
    Object.entries({ callback_url: target.href, code_challenge: challenge, code_challenge_method: 'S256', state, key_label: 'TRUE Space — Jeu de rôle' }).forEach(([k, v]) => url.searchParams.set(k, v));
    return url.href;
  }
  async complete(callback) {
    const url = new URL(callback);
    if (!url.searchParams.has('code') && !url.searchParams.has('error')) return null;
    let pending;
    try { pending = JSON.parse(this.session?.getItem(PENDING) || 'null'); } catch {}
    try {
      if (url.searchParams.has('error')) throw Error('Connexion OpenRouter annulée.');
      if (!pending || !pending.verifier || !pending.state || url.searchParams.get('state') !== pending.state ||
          this.now() - pending.created > 10 * 60 * 1000 || this.now() < pending.created ||
          url.origin + url.pathname !== pending.callback)
        throw Error('Connexion expirée ou non reconnue. Reconnecte OpenRouter.');
      const response = await this.fetch('https://openrouter.ai/api/v1/auth/keys', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ code: url.searchParams.get('code'), code_verifier: pending.verifier, code_challenge_method: 'S256' })
      });
      if (!response.ok) throw Error('Connexion refusée par OpenRouter. Réessaie.');
      const result = await response.json();
      if (typeof result.key !== 'string' || !result.key.startsWith('sk-or-')) throw Error('OpenRouter n’a pas fourni de clé. Réessaie.');
      this.save(result.key, pending.remember);
      const back = new URL(pending.returnTo);
      return back.origin === url.origin && !back.username && !back.password ? back.href : pending.callback;
    } finally { try { this.session?.removeItem(PENDING); } catch {} }
  }
}
