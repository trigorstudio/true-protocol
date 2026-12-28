import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idConcept, nouveauConcept } from '../public/concept.js';

test('« ajoute le concept de… » désigne un nouveau concept dans les six langues', () => {
  for (const [demande, nom] of [
    ['ajoute le concept de anticonstitutionellement', 'Anticonstitutionellement'],
    ['Ajoute le concept d’entropie, avec une chambre en désordre.', 'Entropie'],
    ['ajouter un concept : mise en abyme', 'Mise en abyme'],
    ['crée le concept de la gravité expliqué par un trampoline', 'Gravité'],
    ['Add the concept of black holes explained with a bathtub', 'Black holes'],
    ['añade el concepto de la gravedad', 'Gravedad'],
    ['adicione o conceito de gravidade', 'Gravidade'],
    ['Füge das Konzept Schwerkraft hinzu', 'Schwerkraft'],
    ['重力の概念を追加して', '重力'],
  ]) assert.equal(nouveauConcept(demande)?.name, nom, demande);
  assert.equal(idConcept('Trou noir'), 'trou-noir');
});

test('une explication du concept sélectionné ne crée rien', () => {
  for (const demande of ['', 'une baguette qui coûte plus cher', 'ajoute une explication du concept', 'explique ce concept avec un stade', 'ajoute le concept'])
    assert.equal(nouveauConcept(demande), null, demande);
});
