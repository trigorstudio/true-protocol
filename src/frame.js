// Document isolé d'une contribution qui contient du JavaScript ou une image.
export const IMAGE_LOCALE = 'true:image';
const attribut = texte => texte.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

export function documentFragment({ html = '', css = '', js = '', image = '' }) {
  const source = image.startsWith('data:') ? 'data:' : image;
  const csp = `default-src 'none'; style-src 'unsafe-inline'; ${js ? "script-src 'unsafe-inline'; " : ''}${image ? `img-src ${source}; ` : ''}base-uri 'none'; form-action 'none'; webrtc 'block'`;
  const page = contenu => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}">`
    + '<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}</style>'
    + contenu;
  const corps = page(`<style>${css.replace(/<\/style/gi, '<\\/style')}</style>${html.replaceAll(`src="${IMAGE_LOCALE}"`, image ? `src="${attribut(image)}"` : '')}`
    + (js ? `<script>${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>` : ''));
  // Le cadre extérieur porte une CSP sans frame-src : le script ne peut pas emmener son propre cadre ailleurs.
  return js ? page(`<iframe sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc="${attribut(corps)}"></iframe>`) : corps;
}
