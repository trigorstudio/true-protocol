import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';

const dossier = new URL('../extension/', import.meta.url);

test('le fichier à télécharger contient l’extension actuelle', () => {
  const zip = readFileSync(new URL('../public/extension-true.zip', import.meta.url));
  const fichiers = readdirSync(dossier, { recursive: true }).filter(nom => statSync(new URL(nom, dossier)).isFile());
  for (const nom of fichiers) {
    assert.ok(zip.includes(Buffer.from(nom)) && zip.includes(readFileSync(new URL(nom, dossier))),
      `${nom} a changé : (cd extension && rm ../public/extension-true.zip && zip -0 -X -r ../public/extension-true.zip .)`);
  }
});
