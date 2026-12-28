const SITE = 'https://true-protocol.vercel.app';
const TEXTES = {
  fr: ['Contribuer avec TRUE Protocol', 'Les contributions approuvées apparaissent ici.', 'Voir le code sur GitHub'],
  en: ['Contribute with TRUE Protocol', 'Approved contributions appear here.', 'View the code on GitHub'],
  es: ['Contribuir con TRUE Protocol', 'Las contribuciones aprobadas aparecen aquí.', 'Ver el código en GitHub'],
  de: ['Mit TRUE Protocol beitragen', 'Genehmigte Beiträge erscheinen hier.', 'Code auf GitHub ansehen'],
  pt: ['Contribuir com TRUE Protocol', 'As contribuições aprovadas aparecem aqui.', 'Ver o código no GitHub'],
  ja: ['TRUE Protocol で貢献する', '承認された貢献がここに表示されます。', 'GitHub でコードを見る'],
};
const echappe = texte => texte.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function pageDepart({ titre, description, repo, langue }) {
  const lang = Object.hasOwn(TEXTES, langue) ? langue : 'fr';
  const [bouton, accueil, code] = TEXTES[lang];
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${echappe(titre)}</title>
  <style>
    :root { font-family: Inter, system-ui, sans-serif; background: #080c16; color: #e6eefb; }
    body { margin: 0; }
    main { box-sizing: border-box; max-width: 60rem; margin: auto; padding: clamp(2rem, 8vw, 5rem) 1.25rem; }
    h1 { margin: 0 0 .75rem; font-size: clamp(2rem, 7vw, 3.5rem); line-height: 1.1; overflow-wrap: anywhere; }
    p { margin: 0 0 1.5rem; line-height: 1.6; color: #a9b8d0; overflow-wrap: anywhere; }
    a { color: #79ffe1; }
    footer { margin-top: 2rem; }
    main true-connect { display: block; }
    main .true-connect-scene { width: 100%; height: clamp(16rem, 55vw, 34rem); }
  </style>
  <script src="${SITE}/connect.js" defer></script>
</head>
<body>
<main>
  <h1>${echappe(titre)}</h1>
${description ? `  <p>${echappe(description)}</p>\n` : ''}  <p>${accueil}</p>
  <true-connect repo="${echappe(repo)}" lang="${lang}" label="${bouton}"></true-connect>
  <footer><a href="https://github.com/${echappe(repo)}">${code}</a></footer>
</main>
</body>
</html>
`;
}
