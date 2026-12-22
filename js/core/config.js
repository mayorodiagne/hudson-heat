// Constantes de réglage. Unités : mètres, secondes, radians. La moto regarde vers +Z quand yaw = 0.
export const DT = 1 / 60;          // pas fixe de simulation
export const G = 24;               // gravité arcade
export const KMH = 3.6;            // m/s -> km/h affichés
export const WATER_Y = -6;

// Réglages des véhicules pilotés (moto, voiture de police).
export const BIKE = {
  car: false, r: 0.62, h: 1.5, vmax: 58, vnitro: 70, acc: 31, brake: 50,
  turn: 2.75, turnV: 38, grip: 9.5, driftGrip: 3.2, driftTurn: 1.7,
};
export const COP = {
  car: true, r: 1.25, h: 1.5, vmax: 56, vnitro: 66, acc: 25, brake: 42,
  turn: 2.35, turnV: 34, grip: 6.5, driftGrip: 2.4, driftTurn: 1.4,
};

// Géométrie de la grille urbaine.
export const AV_HW = 14, AV_SW = 5;   // avenue : demi-chaussée, trottoir
export const ST_HW = 9, ST_SW = 4;    // rue : demi-chaussée, trottoir
export const LANES_AV = [6.6, 11.2];  // décalages des voies de circulation
export const LANE_ST = 4.7;
