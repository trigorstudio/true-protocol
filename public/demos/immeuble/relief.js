// Fait légèrement pivoter la pièce survolée selon sa carte de profondeur (clair = proche).
// Un seul canevas sert à toutes les fenêtres. Sans carte ou sans WebGL, l'image reste simplement plate.
const SOMMETS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}';
const POINTS = `precision highp float;varying vec2 v;uniform sampler2D piece,carte;uniform vec2 angle;
void main(){
  vec2 c=(v-.5)*.95+.5,pas=angle/24.,q=c+angle*.5;
  float h=1.;
  for(int i=0;i<24;i++){if(texture2D(carte,q).r>=h)break;q-=pas;h-=1./24.;}
  gl_FragColor=texture2D(piece,q);
}`;
const AMPLITUDE = 0.045;

export const adresseProfondeur = image =>
  /\/contributions\/[^/]+\.webp$/.test(image) ? image.replace(/\/contributions\/([^/]+)$/, '/profondeur/$1') : '';

const charge = adresse => new Promise((resolve, reject) => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = adresse;
});

export function creeRelief(doc = document) {
  const canevas = doc.createElement('canvas');
  canevas.setAttribute('aria-hidden', 'true');
  const gl = canevas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return { suit() {}, quitte() {} };
  const programme = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, SOMMETS], [gl.FRAGMENT_SHADER, POINTS]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(programme, shader);
  }
  gl.linkProgram(programme);
  if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) return { suit() {}, quitte() {} };
  gl.useProgram(programme);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(programme, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  ['piece', 'carte'].forEach((nom, rang) => {
    gl.activeTexture(gl.TEXTURE0 + rang);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [cle, valeur] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) {
      gl.texParameteri(gl.TEXTURE_2D, cle, valeur);
    }
    gl.uniform1i(gl.getUniformLocation(programme, nom), rang);
  });
  const angle = gl.getUniformLocation(programme, 'angle');
  const pretes = new Map();
  let cible = null, but = [0, 0], ici = [0, 0], boucle = 0, avant = 0;

  const dessine = (maintenant = 0) => {
    // Même douceur quelle que soit la fréquence de l'écran.
    const part = 1 - Math.exp(-Math.min(100, Math.max(0, maintenant - avant)) / 130);
    avant = maintenant;
    ici = ici.map((valeur, axe) => valeur + (but[axe] - valeur) * part);
    gl.uniform2f(angle, ici[0] * AMPLITUDE, ici[1] * AMPLITUDE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const fini = Math.hypot(but[0] - ici[0], but[1] - ici[1]) < 0.002;
    boucle = fini ? 0 : requestAnimationFrame(dessine);
    if (fini && !cible) canevas.remove();
  };
  const relance = () => {
    if (boucle) return;
    avant = performance.now();
    boucle = requestAnimationFrame(dessine);
  };

  return {
    // x et y vont de -1 à 1, du bord gauche ou haut de la fenêtre au bord opposé.
    async suit(img, x, y) {
      but = [x, y];
      if (cible === img) { if (canevas.parentElement === img.parentElement) relance(); return; }
      cible = img;
      const adresse = adresseProfondeur(img.src);
      if (!adresse) return;
      if (!pretes.has(img)) pretes.set(img, Promise.all([charge(img.src), charge(adresse)]).catch(() => null));
      const images = await pretes.get(img);
      if (!images || cible !== img) return;
      const reprise = canevas.parentElement === img.parentElement;
      if (!reprise) {
        ici = [0, 0];
        canevas.width = images[0].naturalWidth;
        canevas.height = images[0].naturalHeight;
        gl.viewport(0, 0, canevas.width, canevas.height);
        images.forEach((image, rang) => {
          gl.activeTexture(gl.TEXTURE0 + rang);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        });
        cancelAnimationFrame(boucle);
        dessine(avant);
        cancelAnimationFrame(boucle);
        boucle = 0;
        img.after(canevas);
      }
      relance();
    },
    quitte() {
      cible = null;
      but = [0, 0];
      if (canevas.isConnected) relance();
    },
  };
}
