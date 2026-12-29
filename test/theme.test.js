import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseDirectives } from '../src/directives.js';

const regles = readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8');
const avec = valeur => parseDirectives(regles.replace('- **Votes** : oui', `- **Votes** : oui\n- **Thème** : ${valeur}`)).theme;

test('true.md choisit le thème du bouton et de la fenêtre', () => {
  assert.equal(parseDirectives(regles).theme, null);
  assert.deepEqual(['clair', 'Light mode', 'sombre', 'dark', 'rose'].map(avec), ['light', 'light', 'dark', 'dark', null]);
});
