// GitHub coupe le lien avec la fenêtre d'origine : elle est prévenue par le stockage partagé du site.
(() => {
  const params = new URLSearchParams(window.location.search);
  const ok = params.get('ok') === '1';
  const messages = {
    fr: ['Connecté à GitHub. Vous pouvez fermer cette fenêtre.', 'Connexion GitHub échouée. Fermez cette fenêtre et réessayez.'],
    en: ['Signed in to GitHub. You can close this window.', 'GitHub sign-in failed. Close this window and try again.'],
    es: ['Conectado a GitHub. Puedes cerrar esta ventana.', 'Falló la conexión con GitHub. Cierra esta ventana e inténtalo de nuevo.'],
    de: ['Bei GitHub angemeldet. Du kannst dieses Fenster schließen.', 'GitHub-Anmeldung fehlgeschlagen. Schließe dieses Fenster und versuche es erneut.'],
    pt: ['Conectado ao GitHub. Você pode fechar esta janela.', 'Falha ao entrar no GitHub. Feche esta janela e tente de novo.'],
    ja: ['GitHubにログインしました。このウィンドウを閉じてください。', 'GitHubへのログインに失敗しました。このウィンドウを閉じて、もう一度お試しください。'],
  };
  const langue = Object.hasOwn(messages, params.get('lang')) ? params.get('lang') : 'fr';
  document.documentElement.lang = langue;
  const message = document.getElementById('github-message');
  message.textContent = messages[langue][ok ? 0 : 1];
  message.classList.add(ok ? 'ok' : 'error');
  if (!ok) return;
  try { window.localStorage.setItem('true.github-connecte', String(Date.now())); } catch {}
  window.close();
})();
