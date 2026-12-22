// Feux tricolores : cycle global partagé par le trafic et le rendu. 0 vert, 1 orange, 2 rouge.
const C = 15;
export function lightPhase(time, avenue) {
  const t = time % C;
  if (avenue) return t < 7.2 ? 0 : t < 8.4 ? 1 : 2;
  return t < 9.2 ? 2 : t < 13.4 ? 0 : t < 14.4 ? 1 : 2;
}
