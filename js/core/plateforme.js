// Options d'adresse et détection de la TV. ?tv=1 force le mode TV, ?tv=0 l'interdit.
const q = new URLSearchParams(location.search);
export const TV = q.get('tv') === '1' || (q.get('tv') !== '0' && /vidaa|hisense/i.test(navigator.userAgent));
export const FPS = q.get('fps') === '1';
export const TOUCHES = q.get('touches') === '1';
