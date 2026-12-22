// Niveaux de difficulté, communs aux trois modes. Le niveau 3 est la référence (« Normal »).
export const NIVEAUX = [
  { nom: 'Balade', duel: { force: 0.58, avance: 0.03, retard: 0.12, virage: -4, nitro: -80 }, cavale: { temps: 70, bonus: 1.25, declin: 1.9, chaleur: 0.55, police: -6 }, traque: { force: -0.1, degats: 1.6, virage: -3, temps: 125, perte: 20 } },
  { nom: 'Facile', duel: { force: 0.65, avance: 0.05, retard: 0.12, virage: -2, nitro: -50 }, cavale: { temps: 60, bonus: 1.12, declin: 1.4, chaleur: 0.78, police: -3 }, traque: { force: -0.05, degats: 1.25, virage: -1.5, temps: 118, perte: 14 } },
  { nom: 'Normal', duel: { force: 0.72, avance: 0.07, retard: 0.12, virage: 0, nitro: -25 }, cavale: { temps: 50, bonus: 1, declin: 1, chaleur: 1, police: 0 }, traque: { force: 0, degats: 1, virage: 0, temps: 110, perte: 10 } },
  { nom: 'Difficile', duel: { force: 0.85, avance: 0.1, retard: 0.09, virage: 3, nitro: 10 }, cavale: { temps: 44, bonus: 0.93, declin: 1, chaleur: 1.35, police: 2 }, traque: { force: 0.04, degats: 0.85, virage: 1.5, temps: 105, perte: 9 } },
  { nom: 'Infernal', duel: { force: 0.99, avance: 0.14, retard: 0.05, virage: 8, nitro: 300 }, cavale: { temps: 38, bonus: 0.82, declin: 1, chaleur: 1.8, police: 4 }, traque: { force: 0.08, degats: 0.72, virage: 3, temps: 100, perte: 8 } },
];
export const borneNiveau = (n) => Math.min(5, Math.max(1, Math.round(Number(n)) || 3));
