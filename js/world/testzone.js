// Petite zone d'essai (http://localhost:8000/?zone=test) : pilotage, murs et tremplins.
export function buildTestZone(w) {
  w.addLand(-300, 300, -300, 300);
  w.addBox(40, 60, -80, 80, 20);           // grand mur à l'est
  w.addBox(-60, -40, -80, 80, 20);         // grand mur à l'ouest
  w.addBox(-40, 40, 200, 215, 20);         // mur frontal
  w.addProfile({ axis: 'z', dir: 1, start: 20, c: 0, w: 8, L1: 15, flat: 1.2, L2: 15, H: 3.8 });
  w.addProfile({ axis: 'z', dir: 1, start: -100, c: 100, w: 8, L1: 30, H: 5.5 });
  w.addProfile({ kind: 'arch', axis: 'z', dir: 1, start: -150, c: -120, w: 18, L1: 290, H: 15 });
  w.addBox(140, 180, -40, 40, 6.5);
  w.addProfile({ axis: 'z', dir: 1, start: -130, c: 160, w: 12, L1: 63, H: 9 });
}
