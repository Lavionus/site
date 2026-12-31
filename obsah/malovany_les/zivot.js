/* Malovaný les – co v lese žije a roste: zvířata, podrost a výhled za obzorem. LES.zivot(K) dostane od malba.js plátno,
   barvy a pomocné tahy a vrátí { vyhled(), veci() }; veci = [[Y, kresli, pořadí]…] do společného řazení odzadu dopředu.
   Každý prvek má vlastní náhodu, takže přidané zvíře nepohne ničím ostatním. */
(function (root) {
'use strict';
const L = root.LES, { nahoda, sum2, mez, lerp, hladce, css, svetlost, michej, prechod } = L;

/* Zvířata jsou poskládaná z částí: b = [x, y, poloměr…] podél osy, země y = 0, hlava vpravo. c = barva: t tělo, d tmavá, s světlá.
   m = měřítko proti poutníkovi. */
const TELA = {
  jelen: { m: 1.3, sir: 95, casti: [
    { b: [58, -162, 2.4, 50, -182, 2.2, 52, -204, 1.9, 66, -222, .8], c: 'p' }, { b: [56, -170, 1.8, 70, -178, 1.5, 78, -192, .6], c: 'p' }, { b: [50, -188, 1.8, 38, -198, 1.4, 34, -212, .6], c: 'p' }, { b: [53, -205, 1.6, 44, -217, 1.2, 43, -228, .5], c: 'p' },
    { b: [46, -92, 9, 52, -62, 5.4, 53, -42, 3.6, 51, -20, 2.7, 52, -3, 3.2], c: 'd' }, { b: [-34, -92, 14, -36, -68, 9, -29, -52, 5.4, -38, -36, 3.8, -36, -17, 2.8, -34, -3, 3.2], c: 'd' },
    { b: [-66, -103, 3, -73, -95, 5, -71, -84, 1.2], c: 's' },
    { b: [-55, -92, 15, -44, -95, 22, -20, -96, 23, 6, -94, 23, 30, -97, 24, 46, -104, 17], c: 't' }, { b: [-60, -96, 8, -58, -86, 9, -54, -78, 6], c: 's' },
    { b: [34, -102, 21, 50, -124, 14, 59, -143, 10, 64, -153, 8.5], c: 'h' }, { b: [-46, -92, 18, -51, -70, 11.5, -43, -54, 6.4, -53, -38, 4.4, -50, -18, 3.2, -48, -3, 3.6], c: 't' }, { b: [36, -92, 12, 38, -62, 6.4, 39, -44, 4.3, 37, -22, 3.1, 39, -3, 3.6], c: 't' },
    { b: [56, -160, 3, 45, -166, 4.6, 36, -166, 1], c: 't' }, { b: [60, -155, 9, 72, -153, 7.6, 85, -146, 5.2, 91, -143, 3.6], c: 't' }, { b: [89, -145, 2.6, 93, -143, 2.2], c: 'k' }, { b: [70, -156, 1.5, 72, -156, 1.4], c: 'k' },
    { b: [64, -161, 2.7, 60, -184, 2.4, 66, -207, 2.1, 82, -224, .8], c: 'p' }, { b: [63, -170, 2, 77, -176, 1.6, 87, -190, .6], c: 'p' }, { b: [61, -188, 1.9, 50, -200, 1.5, 48, -216, .6], c: 'p' }, { b: [67, -208, 1.7, 60, -221, 1.3, 61, -234, .5], c: 'p' } ] },
  liska: { m: 1.45, sir: 70, casti: [
    { b: [20, -34, 6.5, 26, -20, 3.6, 24, -8, 2.6, 28, -2, 2.8], c: 'k' }, { b: [-24, -36, 8, -20, -22, 4.6, -27, -11, 2.7, -24, -2, 2.8], c: 'k' },
    { b: [-36, -40, 4.5, -54, -34, 8.5, -76, -26, 9.5, -92, -22, 6.5, -102, -20, 1.5], c: 't' }, { b: [-88, -23, 7, -96, -21, 5, -104, -19, 1.2], c: 's' },
    { b: [-36, -39, 10, -14, -41, 11.5, 10, -41, 12, 26, -43, 10.5], c: 't' }, { b: [-20, -32, 4, 6, -31, 5, 24, -34, 6, 34, -42, 5], c: 's' }, { b: [22, -45, 10.5, 34, -52, 9, 42, -56, 8], c: 't' },
    { b: [-31, -36, 9.5, -36, -22, 5, -30, -12, 3, -35, -2, 3], c: 't' }, { b: [15, -34, 7.5, 13, -20, 4, 15, -9, 2.8, 12, -2, 3], c: 't' }, { b: [14, -13, 3.1, 12, -2, 3.1], c: 'k' }, { b: [-32, -11, 3.1, -35, -2, 3.1], c: 'k' },
    { b: [40, -64, 4.4, 38, -72, 2.6, 37, -79, .6], c: 't' }, { b: [48, -64, 4.2, 49, -73, 2.6, 50, -81, .6], c: 't' }, { b: [49, -70, 2, 50, -78, .6], c: 'k' }, { b: [40, -57, 8.5, 50, -56, 7, 60, -51, 3.6, 66, -49, 1.8], c: 't' }, { b: [44, -51, 4, 56, -49, 2.6], c: 's' }, { b: [66, -50, 1.8, 67, -49, 1.6], c: 'k' }, { b: [53, -58, 1.3, 55, -57, 1.2], c: 'k' } ] },
  zajic: { m: 1.35, sir: 28, casti: [
    { b: [6, -48, 2.8, 0, -62, 3.6, -5, -75, .9], c: 'd' }, { b: [-28, -13, 5.5, -32, -15, 3.5], c: 's' }, { b: [-17, -15, 15, -6, -23, 14, 6, -33, 9.5, 11, -40, 7], c: 't' }, { b: [2, -20, 6, 9, -28, 5], c: 's' },
    { b: [-19, -13, 12.5, -12, -7, 7, -2, -3.5, 3.4, 5, -3, 2.4], c: 't' }, { b: [7, -29, 5.4, 11, -13, 3.1, 12, -3, 2.9], c: 't' }, { b: [10, -49, 3.1, 7, -65, 3.9, 4, -79, .9], c: 't' }, { b: [9, -52, 1.2, 7, -65, 1.8, 5, -74, .5], c: 'r' },
    { b: [9, -43, 8, 17, -42, 6.4, 23, -39, 4], c: 't' }, { b: [18, -44, 1.6, 19.5, -44, 1.5], c: 'k' }, { b: [26, -40, 1.3, 27, -39.5, 1], c: 'r' } ] },
  vlk: { m: 1.28, sir: 78, casti: [
    { b: [30, -56, 9, 33, -34, 5, 32, -16, 3.6, 36, -3, 3.8], c: 'd' }, { b: [-32, -56, 11, -28, -38, 6.6, -36, -24, 4, -33, -3, 3.9], c: 'd' }, { b: [-50, -64, 6, -63, -52, 8.5, -71, -34, 7.5, -73, -18, 1.4], c: 't' },
    { b: [-46, -60, 13, -24, -62, 15, 4, -62, 17, 26, -65, 17], c: 't' }, { b: [-20, -51, 5, 10, -48, 7, 28, -53, 8], c: 's' }, { b: [20, -68, 17, 36, -78, 14, 46, -86, 10], c: 'h' },
    { b: [-42, -56, 14, -46, -36, 7, -38, -24, 4.4, -44, -12, 3.8, -40, -3, 4], c: 't' }, { b: [20, -56, 12, 21, -34, 6, 20, -16, 4, 23, -3, 4.2], c: 't' },
    { b: [40, -94, 4.4, 37, -104, 2.4, 36, -110, .6], c: 'd' }, { b: [49, -95, 4.4, 49, -106, 2.4, 49, -112, .6], c: 't' }, { b: [46, -88, 10.5, 58, -86, 8, 71, -80, 5, 78, -78, 3.4], c: 't' }, { b: [54, -80, 5, 72, -76, 2.6], c: 's' }, { b: [79, -80, 2.3, 81, -79, 1.9], c: 'k' }, { b: [60, -89, 1.5, 62, -88, 1.3], c: 'o' } ] },
  medved: { m: 1.5, sir: 82, casti: [
    { b: [34, -44, 13, 38, -26, 9.5, 37, -10, 8.5, 42, -4, 7], c: 'd' }, { b: [-36, -46, 15, -30, -26, 10.5, -34, -10, 8.5, -28, -4, 7], c: 'd' }, { b: [-60, -62, 4.5, -66, -58, 3], c: 'd' },
    { b: [-46, -52, 21, -26, -58, 26, 0, -57, 27, 22, -62, 26, 40, -62, 20], c: 't' }, { b: [8, -70, 14, 28, -72, 15, 44, -68, 14], c: 't' }, { b: [-26, -38, 8, 4, -36, 9, 26, -40, 8], c: 'd' },
    { b: [-42, -46, 20, -46, -28, 12.5, -42, -11, 9.5, -36, -5, 7.5], c: 't' }, { b: [24, -46, 17, 24, -26, 11, 21, -11, 9, 28, -5, 7.5], c: 't' },
    { b: [50, -81, 4.6, 49, -86, 4], c: 'd' }, { b: [44, -66, 17, 58, -66, 15, 68, -61, 11], c: 't' }, { b: [59, -80, 4.6, 59, -85, 4.2], c: 't' }, { b: [59, -81, 2.2, 59, -84, 1.9], c: 'd' }, { b: [70, -59, 8.5, 82, -55, 6.4, 87, -54, 4.6], c: 's' }, { b: [87, -57, 3.2, 90, -56, 2.6], c: 'k' }, { b: [68, -68, 1.7, 69.5, -67.5, 1.6], c: 'k' }, { b: [78, -50, .9, 87, -50, .8], c: 'k' },
    { b: [32, -3, 1.4, 37, -1, .6], c: 'k' }, { b: [-32, -3, 1.4, -27, -1, .6], c: 'k' } ] },
  jezek: { m: 1.5, sir: 26, casti: [
    { b: [-14, -4, 3, -13, -1, 2.6], c: 'k' }, { b: [8, -4, 3, 10, -1, 2.6], c: 'k' }, { b: [-14, -11, 9, 0, -13, 11, 12, -11, 8.5], c: 's' }, { b: [-20, -12, 7, -8, -17, 14, 4, -17, 13.5, 12, -15, 9], c: 't', bodliny: 1 },
    { b: [14, -12, 7.5, 22, -9, 4.6, 29, -7, 1.8], c: 's' }, { b: [15, -19, 3, 14, -21, 2.4], c: 's' }, { b: [29.5, -7.4, 2, 30.5, -7.2, 1.8], c: 'k' }, { b: [20, -12.5, 1.5, 21, -12.4, 1.4], c: 'k' } ] },
  volavka: { m: 1.05, sir: 30, casti: [
    { b: [5, -46, 2.2, 9, -26, 1.5, 6, -2, 1.5], c: 'z' }, { b: [-2, -46, 2.2, -4, -25, 1.5, -2, -1, 1.5], c: 'z' }, { b: [-2, -1.4, 1.2, 9, -.6, .7], c: 'z' },
    { b: [-36, -44, 2, -22, -53, 8, -4, -61, 12.5, 12, -68, 9, 18, -76, 5], c: 't' }, { b: [-40, -42, 1.6, -24, -50, 5.5, -6, -58, 7, 6, -65, 4], c: 'd' }, { b: [6, -58, 1.6, 9, -48, .8], c: 's' },
    { b: [17, -74, 6, 25, -86, 4.4, 20, -100, 3.6, 13, -112, 3.4, 18, -124, 3.8], c: 's' }, { b: [16, -125, 4.6, 24, -127, 4.2, 28, -126, 2.6], c: 's' }, { b: [24, -129.5, 1.6, 12, -130, 1.8, -2, -124, .5], c: 'k' }, { b: [29, -126, 2, 42, -123, 1.2, 50, -121, .4], c: 'z' }, { b: [23.4, -127, 1.1, 24.2, -127, 1], c: 'k' } ] },
  kachna: { m: 1.05, sir: 26, casti: [
    { b: [-26, -11, 2, -17, -8, 7, -2, -7, 9, 13, -8, 7.5], c: 't' }, { b: [-22, -10, 3, -8, -11, 6.4, 6, -10, 5], c: 'd' }, { b: [-30, -14, 1, -20, -9, 4], c: 's' }, { b: [13, -10, 5.6, 16, -18, 4.2], c: 'r' }, { b: [15, -18.5, 4.2, 16, -19.5, 4.1], c: 'l' }, { b: [15, -24, 6, 19, -25, 5.4], c: 'h' }, { b: [24, -24, 2.2, 32, -22, 1.6], c: 'o' }, { b: [20, -26, 1.1, 20.6, -26, 1], c: 'k' } ] },
  sova: { m: .95, sir: 16, casti: [
    { b: [-3, 6, 4, -4, 20, 3, -5, 28, 1], c: 'd' }, { b: [0, -6, 9, 0, -20, 13, 0, -34, 12.5], c: 't' }, { b: [0, -8, 6, 0, -20, 8.5, 0, -28, 7], c: 's' }, { b: [-11, -30, 3.5, -13, -17, 5, -9, -4, 1.6], c: 'd' }, { b: [11, -30, 3.5, 13, -17, 5, 9, -4, 1.6], c: 'd' },
    { b: [0, -38, 13, 0, -45, 11], c: 't' }, { b: [-8, -53, 3.4, -11, -61, .7], c: 'd' }, { b: [8, -53, 3.4, 11, -61, .7], c: 'd' }, { b: [-5, -43, 5.6, -4.6, -42, 5.4], c: 's' }, { b: [5, -43, 5.6, 4.6, -42, 5.4], c: 's' },
    { b: [-5, -43, 3.1, -4.9, -42.8, 3], c: 'o' }, { b: [5, -43, 3.1, 4.9, -42.8, 3], c: 'o' }, { b: [-5, -43, 1.6, -4.9, -42.9, 1.5], c: 'k' }, { b: [5, -43, 1.6, 4.9, -42.9, 1.5], c: 'k' }, { b: [0, -40, 1.7, 0, -35, .5], c: 'k' }, { b: [-4, 1, 1.8, 4, 1, 1.8], c: 'o' } ] },
  havran: { m: .85, sir: 24, casti: [
    { b: [-14, -10, 6, -28, -1, 4.4, -38, 6, 1.4], c: 'k' }, { b: [-16, -13, 7, -2, -18, 10.5, 8, -26, 9, 12, -34, 7], c: 'k' }, { b: [-22, -8, 3, -10, -15, 6.5, 4, -22, 5], c: 'm' }, { b: [12, -36, 7, 18, -36, 5], c: 'k' }, { b: [20, -37, 3, 27, -35, 2, 32, -33, .6], c: 'k' }, { b: [15, -38, 1.2, 16, -38, 1.1], c: 's' }, { b: [0, -9, 1.6, 1, 1, 1.5], c: 'k' }, { b: [5, -9, 1.6, 6, 1, 1.5], c: 'k' } ] }
};
Object.assign(TELA, {
  kun: { m: 1.2, sir: 100, casti: [
    { b: [40, -78, 10, 44, -50, 6, 42, -28, 4.2, 44, -6, 4], c: 'd' }, { b: [-38, -80, 13, -33, -54, 8, -40, -32, 5, -37, -6, 4.2], c: 'd' }, { b: [43, -5, 4.4, 45, 0, 5], c: 'k' }, { b: [-38, -5, 4.4, -36, 0, 5], c: 'k' },
    { b: [-60, -100, 5, -71, -82, 8, -74, -56, 7.5, -68, -32, 1.6], c: 'g' }, { b: [-50, -90, 18, -30, -92, 22, 0, -88, 22.5, 28, -90, 23, 44, -98, 18], c: 't' }, { b: [36, -100, 20, 54, -122, 14.5, 66, -140, 10.5, 71, -150, 9], c: 'h' },
    { b: [-44, -86, 19, -51, -62, 11, -45, -48, 7, -54, -30, 5, -51, -6, 4.4], c: 't' }, { b: [33, -84, 14, 35, -56, 7.5, 35, -34, 5, 36, -6, 4.2], c: 't' }, { b: [-52, -5, 4.8, -50, 0, 5.4], c: 'k' }, { b: [36, -5, 4.6, 38, 0, 5.2], c: 'k' },
    { b: [64, -157, 3.6, 62, -170, .8], c: 'd' }, { b: [70, -150, 10, 82, -142, 8, 94, -129, 5.8, 99, -123, 4.8], c: 't' }, { b: [70, -157, 3.5, 70, -171, .8], c: 't' }, { b: [66, -160, 4, 54, -146, 7, 44, -126, 7, 37, -108, 3], c: 'g' }, { b: [71, -159, 3.2, 79, -149, 1.2], c: 'g' }, { b: [79, -147, 1.8, 81, -146, 1.7], c: 'k' }, { b: [99, -127, 1.3, 100, -126, 1.2], c: 'k' } ] },
  divocak: { m: 1.35, sir: 66, casti: [
    { b: [26, -30, 8, 29, -16, 5, 28, -3, 4], c: 'd' }, { b: [-28, -32, 9, -24, -16, 5, -26, -3, 4], c: 'd' }, { b: [-52, -46, 2, -58, -36, 1.4, -57, -27, 2.4], c: 'd' }, { b: [-38, -40, 15, -18, -45, 19, 6, -46, 21.5, 26, -44, 19], c: 't' }, { b: [-38, -54, 1.6, -8, -63, 2.6, 18, -65, 3, 36, -57, 2], c: 'd', bodliny: 1 },
    { b: [-34, -34, 13, -37, -18, 6, -35, -3, 4.4], c: 't' }, { b: [17, -32, 11, 18, -17, 5.6, 17, -3, 4.4], c: 't' }, { b: [30, -44, 16.5, 46, -36, 11, 60, -28, 6.5, 68, -25, 5], c: 't' }, { b: [68, -25, 5, 71, -24.5, 4.5], c: 'k' }, { b: [34, -57, 5.4, 30, -70, 1], c: 'd' }, { b: [47, -41, 1.6, 48.5, -41, 1.5], c: 'k' }, { b: [59, -24, 1.7, 62, -33, .7], c: 's' } ] },
  veverka: { m: 1.3, sir: 30, casti: [
    { b: [-10, -5, 6, -24, -16, 10, -28, -36, 12, -20, -54, 10, -9, -60, 4], c: 't', bodliny: 0 }, { b: [-24, -20, 4, -27, -38, 5, -20, -52, 4], c: 's' }, { b: [-6, -10, 12, -2, -22, 11, 4, -32, 8], c: 't' }, { b: [5, -12, 6, 8, -23, 5.6], c: 's' }, { b: [-6, -8, 9, 4, -4, 4, 11, -2, 2.4], c: 't' }, { b: [6, -26, 3.8, 14, -25, 2.5], c: 't' }, { b: [16.5, -26, 3.4, 17, -24, 3.2], c: 'n' },
    { b: [3, -44, 2.8, 0, -55, .7], c: 'd' }, { b: [6, -38, 8.4, 13, -37, 5.8, 18.5, -35, 2.8], c: 't' }, { b: [9, -44, 2.7, 8, -56, .7], c: 't' }, { b: [12.5, -39.5, 1.6, 13, -39.5, 1.5], c: 'k' }, { b: [20, -35.4, 1.3, 20.6, -35.2, 1.1], c: 'k' } ] },
  labut: { m: 1.25, sir: 48, casti: [
    { b: [-44, -22, 1.6, -30, -13, 9, -6, -9, 13.5, 18, -9, 11.5], c: 's' }, { b: [20, -12, 8.5, 31, -25, 5.6, 28, -43, 4.5, 22, -57, 4.3, 27, -67, 4.7], c: 's' }, { b: [-42, -27, 2, -22, -20, 10, 4, -16, 10.5], c: 't' }, { b: [-30, -14, 3, -8, -12, 5, 8, -11, 3], c: 'd' }, { b: [27, -68, 5.6, 35, -66.5, 4.5], c: 's' }, { b: [38, -66, 3, 48, -62, 1.5], c: 'o' }, { b: [36, -68, 2.3, 40, -67, 1.7], c: 'k' }, { b: [32, -69, 1.2, 33, -69, 1.1], c: 'k' } ] },
  zaba: { m: 1.6, sir: 18, casti: [
    { b: [7, -7, 3, 8, -2, 2.2, 12, -1, 1.4], c: 'd' }, { b: [-11, -6, 7, 0, -9, 8.6, 9, -12, 7], c: 't' }, { b: [2, -5, 4.6, 10, -7.5, 4.4], c: 's' }, { b: [-7, -6, 7, -14, -3.6, 3.6, -3, -1.6, 2.3], c: 't' }, { b: [10, -8, 3, 13, -3, 2.2, 17, -1, 1.4], c: 't' }, { b: [8, -18.5, 3.8, 9, -19, 3.6], c: 't' }, { b: [9.4, -19.4, 2.4, 9.8, -19.4, 2.3], c: 'o' }, { b: [10, -19.4, 1.2, 10.2, -19.4, 1.1], c: 'k' }, { b: [6, -11.4, .5, 13, -10.8, .7, 16, -12.4, .4], c: 'k' } ] }
});
const bezParoha = TELA.jelen.casti.filter(c => c.c !== 'p');
TELA.srna = { m: 1.1, sir: 82, casti: bezParoha };
TELA.srnaP = { m: 1.1, sir: 82, casti: [...bezParoha.filter(c => c.c !== 'h' && !(c.b[0] > 50 && c.b[1] < -130)), { b: [38, -100, 20, 60, -82, 13, 75, -56, 9], c: 'h' }, { b: [71, -61, 3, 60, -66, 4.4, 51, -63, 1], c: 't' }, { b: [74, -56, 9, 80, -41, 7.4, 84, -27, 5, 85, -20, 3.7], c: 't' }, { b: [85, -18, 2.7, 86, -16, 2.2], c: 'k' }, { b: [82, -45, 1.5, 83, -44, 1.4], c: 'k' }] };      // pase se
TELA.jednorozec = { m: 1.2, sir: 100, casti: [...TELA.kun.casti, { b: [77, -156, 2.8, 88, -178, 1.7, 96, -193, .5], c: 'z' }] };
const NOVA = { srny: [3, .12, .5, 185], kun: [1, .16, .46, 175], jednorozec: [1, .16, .46, 195], divocak: [3, .3, .62, 74], veverka: [1, .4, .78, 60], zaba: [1, .46, .84, 24] };      // kolik jich obvykle je, v jaké hloubce a jak jsou vysoká
const SRST = { srna: { t: [156, 100, 58], h: [150, 96, 56], d: [98, 62, 38], s: [238, 220, 192], k: [26, 18, 16] }, srnaP: { t: [150, 94, 54], h: [146, 92, 54], d: [94, 58, 36], s: [238, 220, 192], k: [26, 18, 16] }, kun: { t: [128, 74, 42], h: [124, 72, 42], d: [82, 48, 32], g: [42, 28, 24], k: [30, 24, 24] }, jednorozec: { t: [236, 232, 236], h: [232, 228, 234], d: [178, 176, 196], g: [214, 160, 206], k: [70, 60, 82], z: [244, 206, 112] },
  divocak: { t: [92, 76, 64], d: [54, 44, 40], s: [232, 222, 196], k: [38, 28, 28] }, veverka: { t: [178, 84, 36], d: [122, 54, 28], s: [240, 220, 190], k: [24, 18, 18], n: [120, 78, 40] }, labut: { t: [240, 240, 242], d: [186, 194, 210], s: [250, 249, 246], o: [238, 132, 44], k: [30, 28, 32] }, zaba: { t: [104, 152, 52], d: [70, 108, 40], s: [214, 222, 150], o: [240, 200, 70], k: [24, 26, 18] },
  medved: { t: [104, 68, 44], d: [70, 46, 32], s: [168, 128, 90], k: [24, 18, 18] }, jezek: { t: [104, 84, 66], d: [66, 52, 42], s: [196, 168, 134], k: [26, 20, 18] }, volavka: { t: [150, 164, 180], d: [94, 108, 128], s: [236, 238, 240], z: [196, 160, 84], k: [30, 32, 42] }, kachna: { t: [176, 166, 150], d: [122, 104, 88], s: [232, 230, 224], r: [112, 66, 46], l: [240, 240, 236], h: [28, 98, 72], o: [230, 176, 56], k: [20, 20, 22] }, kachnaS: { t: [152, 118, 80], d: [108, 80, 54], s: [198, 172, 136], r: [150, 112, 74], l: [158, 122, 84], h: [138, 104, 70], o: [206, 140, 60], k: [24, 20, 18] },
  jelen: { t: [138, 82, 44], h: [130, 77, 42], d: [84, 50, 30], s: [214, 184, 142], p: [196, 168, 126], k: [26, 18, 16] }, liska: { t: [206, 98, 36], d: [140, 62, 28], s: [240, 226, 206], k: [44, 28, 24] }, zajic: { t: [150, 120, 88], d: [112, 88, 64], s: [236, 226, 210], k: [28, 20, 18], r: [206, 150, 136] },
  vlk: { t: [120, 116, 114], h: [112, 108, 106], d: [70, 68, 72], s: [204, 200, 192], k: [22, 20, 24], o: [232, 190, 70] }, sova: { t: [146, 112, 76], d: [96, 72, 50], s: [226, 208, 176], k: [24, 18, 16], o: [244, 186, 44] }, havran: { k: [22, 24, 34], m: [56, 62, 84], s: [200, 200, 210] } };

const jas = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
/* hladká křivka s poloměry (Catmull–Rom), n bodů na úsek */
function krivka(b, n) {
  const o = [], N = b.length / 3, p = (i, q) => b[mez(i, 0, N - 1) * 3 + q];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < n; j++) { const t = j / n; for (let q = 0; q < 3; q++) { const a = p(i - 1, q), c = p(i, q), d = p(i + 1, q), e = p(i + 2, q); o.push(.5 * (2 * c + (d - a) * t + (2 * a - 5 * c + 4 * d - e) * t * t + (3 * c - a - 3 * d + e) * t * t * t)); } }
  o.push(...b.slice(-3)); return o;
}

L.zivot = function (K) {
  const { x, s, k, P, W, H, yh, cesta, povrch, sp, SV, Q, tah, trs, zem, nebe, det, mista, umisti, kolik, zaklad, klicVeci, UM } = K, Hz = H - yh, zima = s.barvy.paleta === 'zima', Lx = SV.L * .7, Ly = -.72;
  const opar = q => mez((.34 - q) * .9, 0, .3) * (.4 + s.krajina.mlha / 100);

  /* válec s proměnnou šířkou: výplň a tahy podél osy stínované podle natočení povrchu */
  function cast(b, barva, r, haz, sila, lem) {
    const n = b.length / 3, nx = [], ny = []; let R = 0; for (let i = 0; i < n; i++) R = Math.max(R, b[i * 3 + 2]); if (R < .25) return;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, c = Math.min(n - 1, i + 1) * 3, dx = b[c] - b[a], dy = b[c + 1] - b[a + 1], d = Math.hypot(dx, dy) || 1; nx.push(-dy / d); ny.push(dx / d); }
    x.globalAlpha = 1; x.fillStyle = css(haz(svetlost(barva, -.1))); x.beginPath();
    for (let i = 0; i < n; i++) { const h = b[i * 3 + 2]; x[i ? 'lineTo' : 'moveTo'](b[i * 3] + nx[i] * h, b[i * 3 + 1] + ny[i] * h); } const u = Math.atan2(ny[n - 1], nx[n - 1]), v = Math.atan2(-ny[0], -nx[0]); x.arc(b[n * 3 - 3], b[n * 3 - 2], b[n * 3 - 1], u, u + Math.PI, true);
    for (let i = n - 1; i >= 0; i--) { const h = b[i * 3 + 2]; x.lineTo(b[i * 3] - nx[i] * h, b[i * 3 + 1] - ny[i] * h); } x.arc(b[0], b[1], b[2], v, v + Math.PI, true); x.fill();
    if (R < .7) return; const st = Math.max(3, Math.min(26, Math.round(R * 1.5))), kus = Math.max(2, Math.round(n / 5)); x.lineCap = 'round';
    for (let j = 0; j < st; j++) for (let i = -Math.floor(r() * kus); i < n - 1; i += kus) {
      const i0 = Math.max(0, i), e = Math.min(n - 1, i + kus + 1), w = (j + .5) / st * 2 - 1 + r.gauss() * .12; if (e <= i0 || Math.abs(w) > .96) continue;
      const lit = w * (nx[i0] * Lx + ny[i0] * Ly), c = svetlost(barva, mez(lit * .5 - .04 + r.gauss() * .13, -.6, .5) * (sila ?? 1)); x.globalAlpha = .72; x.strokeStyle = css(haz(c)); x.lineWidth = Math.max(.5, R * 2 / st * 1.7); x.beginPath();
      for (let q = i0; q <= e; q++) { const h = b[q * 3 + 2] * w * .94; x[q > i0 ? 'lineTo' : 'moveTo'](b[q * 3] + nx[q] * h, b[q * 3 + 1] + ny[q] * h); } x.stroke();
    }
    if (lem && R > 2.5) {       // světlo po obrysu na straně slunce, ať se zvíře odlepí od pozadí
      x.strokeStyle = css(haz(michej(svetlost(barva, .35), P.svetlo, .45))); x.lineWidth = Math.max(.6, R * .15); x.globalAlpha = .6; x.beginPath(); let na = false;
      for (let i = 0; i < n; i++) { const z = nx[i] * Lx + ny[i] * Ly > 0 ? 1 : -1, sv = Math.abs(nx[i] * Lx + ny[i] * Ly), h = b[i * 3 + 2] * .9 * z, X = b[i * 3] + nx[i] * h, Y = b[i * 3 + 1] + ny[i] * h; if (sv < .45) { na = false; continue; } x[na ? 'lineTo' : 'moveTo'](X, Y); na = true; } x.stroke();
    }
    x.lineCap = 'butt';
  }
  /* srst bere barvu světla v lese, jinak zvíře vypadá jako nálepka; ve staré fotografii navíc zešedne */
  const sv0 = [0, 1, 2].map(i => P.nebe[0][i] * .4 + P.svetlo[i] * .25 + P.zeme[1][i] * .35), svM = Math.max(...sv0, 1), sepie = s.barvy.paleta === 'sepie' ? .75 : 0;
  const vSvetle = c => { const j = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map((v, i) => lerp(v, j, sepie) * lerp(1, sv0[i] / svM, SV.druh === 'mesic' ? .12 : .5)); };
  function zvire(druh, X, Y, m, z, q, r, srst) {
    const T = TELA[druh], S = SRST[srst || druh], op = opar(q), noc = SV.druh === 'mesic', haz = c => { let v = michej(vSvetle(c), P.kura[2], .1); if (noc) v = michej(svetlost(v, .04), P.nebe[2], .2); if (zima && druh === 'zajic') v = michej(v, [236, 238, 242], c === S.k ? 0 : .62); return op ? michej(v, nebe(X, yh * .95), op) : v; }; m *= T.m;
    for (const c of T.casti) { const b = krivka(c.b, 6); for (let i = 0; i < b.length; i += 3) { b[i] = X + z * b[i] * m; b[i + 1] = Y + b[i + 1] * m; b[i + 2] *= m; } cast(b, S[c.c] || S.t, r, haz, c.c === 'k' || c.c === 'o' ? .4 : 1, 'td'.includes(c.c)); if (c.bodliny) bodliny(b, m, z, S, haz, r, druh === 'divocak' ? 1 : 0); }
  }
  function bodliny(b, m, z, S, haz, r, stet) {      // ostny od hřbetu dozadu, světlejší špičky
    const n = b.length / 3; x.lineCap = 'round'; for (let i = 0; i < 260; i++) { const g = Math.min(n - 1, Math.floor(r() * n)) * 3, a = r.mezi(-Math.PI * 1.06, .06), R = b[g + 2] * r.mezi(.35, 1), X = b[g] + Math.cos(a) * R, Y = b[g + 1] + Math.sin(a) * R, d = m * r.mezi(4.5, 8.5), u = a * .6 + (z > 0 ? -Math.PI : 0) * .4 + r.gauss() * .16; x.globalAlpha = .85; x.strokeStyle = css(haz(svetlost(r() < .4 ? (stet ? S.d : S.s) : r() < .5 ? S.t : S.d, r.gauss() * .12))); x.lineWidth = Math.max(.5, m * .95); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(u) * d, Y + Math.sin(u) * d * .8); x.stroke(); } x.lineCap = 'butt';
  }
  /* místo na zemi: mimo cestu, ne za kmenem, spíš k ní blíž a dovnitř obrazu */
  const obsazeno = [], volno = [];      // volno = kde vysoká tráva ustoupí, aby zvíře bylo vidět
  function misto(r, od, po, sir, vys, naCeste) {
    let nej = null, b = -1e9;
    for (let i = 0; i < 260; i++) {
      if (i === 90) { if (b > -1) break; od = Math.max(.1, od - .12); po = Math.min(.9, po + .22); }      // v hustém lese se hledá dál
      const q = r.mezi(od, po), Y = yh + q * Hz, m = .42 + .95 * q, w = sir * m, X = r.mezi(.1, .9) * W, z = X < W / 2 ? 1 : -1; let c = r() * .5 + (q - od) / (po - od) * .5;      // blíž je líp vidět
      const v = Math.min(cesta.vzdal(X - w * .5, Y), cesta.vzdal(X, Y), cesta.vzdal(X + w * .5, Y)); if (v < 16) c -= povrch === 'voda' ? 9 : naCeste; c -= Math.min(1.6, Math.abs(v - 70) / 260);
      for (const t of k.stromy) { const d = Math.abs(t.px - X) - (t.typ === 'smrk' ? 105 : 58 * L.TVARY[t.typ].w) * t.m - w; if (d < 0) c -= t.py > Y - 6 ? 4 : .7; }
      for (const o of [...obsazeno, ...mista]) if (Math.abs(o[0] - X) < o[2] + w && Math.abs(o[1] - Y) < (o[1] > Y ? o[3] : vys * m) + 12) c -= 3.6;      // to přední nesmí zakrýt to zadní
      if (X - w < 12 || X + w > W - 12) c -= 3; if (c > b) { b = c; nej = { X, Y, m, z, q }; }
    }
    if (b <= -3.2) return null; obsazeno.push([nej.X, nej.Y, sir * nej.m, vys * nej.m]); return nej;
  }
  /* i-té zvíře: místo podle seedu, nebo kam ho uživatel dal; vysoká tráva mu ustoupí */
  function postav(d, i, n, hledej, sir, vys, o = {}) {
    let g = i < n ? hledej() : zaklad(q => .42 + .95 * q); if (!g && UM[klicVeci(d, i)]) g = zaklad(q => .42 + .95 * q); if (!g) return null;
    const p = umisti(klicVeci(d, i), g, { vys, zrc: true, vic: true, ...o }); if (!p) return null; p.q = (p.Y - yh) / Hz; volno.push([p.X, p.Y, sir * p.m * .95, 105 * p.m]); return p;
  }
  /* větev k posazení: skoro vodorovná, uvnitř obrazu, radši na stromech vepředu */
  const obsazeneVetve = [];
  function bidlo(r, u) {
    let nej = null, b = -1e9; const st = [...k.stromy].sort((a, c) => c.py - a.py).slice(0, u ? 20 : 5);
    st.forEach((t, por) => { const S = t.S || (t.S = L.vypestuj(t, s, k, t.jemnost || 1)); for (const v of S.vetve) { if (!v.gen || v.b.length < 18) continue; for (let i = 6; i < v.b.length - 9; i += 9) {
      const X = v.b[i], Y = v.b[i + 1], w = v.b[i + 2]; if (u) { const c = -Math.hypot(X - u.x * W, Y - u.y * yh) - (w > 26 ? 60 : 0); if (c > b) { b = c; nej = { X, Y: Y - w * .85, t, m: .75 + t.m * .5 }; } continue; } if (w < 2.2 * t.m || w > 17 || X < W * .1 || X > W * .9 || Y < H * .1 || Y > yh - 20) continue; const skl = Math.abs(Math.atan((v.b[i + 4] - v.b[i - 2]) / (v.b[i + 3] - v.b[i - 3] || 1e-6))); if (skl > .5) continue;
      if (obsazeneVetve.some(o => Math.hypot(o[0] - X, o[1] - Y) < 90)) continue; const c = r() * 1.1 - skl * 1.5 - por * .35 - Math.abs(Y / yh - .5) * 1.6 + Math.min(w, 7) * .05; if (c > b) { b = c; nej = { X, Y: Y - w * .85, t, m: .75 + t.m * .5 }; } } } });
    if (nej) obsazeneVetve.push([nej.X, nej.Y]); return nej;
  }

  function zvirata(out) {
    const D = new Set(s.zvirata);
    for (const [d, od, po, n] of [['jelen', .14, .42, 1], ['vlk', .26, .56, 2], ['liska', .22, .62, 1], ['zajic', .34, .78, 2], ['medved', .2, .5, 1], ['jezek', .46, .8, 1]]) if (D.has(d) && !(zima && L.SPI.includes(d))) for (const i of kolik(d, n)) {
      const r = nahoda(sp + '|zv-' + d + i), kl = klicVeci(d, i); if (i && i < n && r() < .35 && d !== 'vlk' && !UM[kl]) continue; const p = postav(d, i, n, () => misto(r, od, po, TELA[d].sir * TELA[d].m * .8, { jelen: 235, vlk: 113, liska: 82, zajic: 80, medved: 96, jezek: 32 }[d] * TELA[d].m, 1.2), TELA[d].sir * TELA[d].m * .8, { jelen: 235, vlk: 113, liska: 82, zajic: 80, medved: 96, jezek: 32 }[d] * TELA[d].m); if (!p) continue; const z = i ? (r() < .5 ? -p.z : p.z) : p.z;
      out.push([p.Y, () => {
        tah(x, [p.X - 60 * p.m * TELA[d].m, p.Y, p.X, p.Y + 3 * p.m, p.X + 60 * p.m * TELA[d].m, p.Y], 15 * p.m, svetlost(zem(p.X, p.Y), -.55), r, { alfa: .32, zuz: .7 });
        zvire(d, p.X, p.Y, p.m * (i ? r.mezi(.8, .95) : 1), z, p.q, r); const T = s.krajina.trava / 100; if (T) for (let j = -3; j <= 3; j++) trs(p.X + j * TELA[d].sir * .28 * p.m * TELA[d].m, p.Y + r.mezi(3, 8), (9 + 13 * T) * p.m, r, .7);
      }, .5]);
    }
    for (const [d, n] of [['sova', 1], ['havran', 3]]) if (D.has(d)) for (const i of kolik(d, n)) { const r = nahoda(sp + '|zv-' + d + i), kl = klicVeci(d, i), u = UM[kl], p0 = i < n ? bidlo(r) : null, pu = u && !u.pryc ? bidlo(r, u) : null, p = pu || p0; if (p) { const g = umisti(kl, { X: p.X, Y: p.Y, m: p.m, z: 1 }, { nebe: true, vys: 50, zrc: true, vic: true }); if (!g) continue; out.push([p.t.py, () => zvire(d, p.X, p.Y, p.m * (u ? u.v : 1) * (d === 'havran' ? r.mezi(.8, 1) : 1.1), r.pul() * g.z, 1, r), 2]); veciNaVetvi(kl, p); continue; }
      const g = postav(d, i, n, () => misto(r, .2, .6, 30, 120, 1.2), 30, 60); if (!g) continue;      // topoly a břízy nemají kam sednout: sova na pařez, havran na zem
      out.push([g.Y, () => { const m = g.m; let Y = g.Y; if (d === 'sova') { const v = 46 * m, R = 17 * m, b = krivka([g.X, g.Y + 3 * m, R * 1.25, g.X + 2 * m, g.Y - v * .5, R, g.X, g.Y - v, R * .95], 6); cast(b, michej(P.kura[1], P.kura[3], .4), r, c => c, 1.2); x.globalAlpha = 1; for (let i = 4; i > 0; i--) { x.fillStyle = css(prechod([P.kura[4], P.kura[3]], i % 2 ? .1 : .8)); x.beginPath(); x.ellipse(g.X, g.Y - v, R * i / 4, R * .34 * i / 4, 0, 0, 7); x.fill(); } Y = g.Y - v; }
        zvire(d, g.X, Y, m * 1.15, g.z, g.q, r); for (let j = -1; j < 2; j++) trs(g.X + j * 14 * m, g.Y + 5, 16 * m, r, .7); }, .5]); }
  }

  /* novější zvířata: vlastní náhoda, místo hledají až po těch starších */
  function dalsiZvirata(out) {
    for (const d in NOVA) if (s.zvirata.includes(d) && !(zima && L.SPI.includes(d))) for (const i of kolik(d, NOVA[d][0])) {
      const [n, od, po, vys] = NOVA[d], telo = d === 'srny' ? (i % 2 ? 'srnaP' : 'srna') : d, T = TELA[telo], r = nahoda(sp + '|zv-' + d + i), mensi = d === 'divocak' && i ? .52 : i ? r.mezi(.84, .96) : 1, sir = T.sir * T.m * .8 * mensi; let hl = () => misto(r, od, po, sir, vys * T.m * mensi, 1.2);
      if (d === 'zaba' && L.maVodu(s)) hl = () => { let nej = null, b = -1e9; for (let j = 0; j < 300; j++) { const q = r.mezi(.2, .84), Y = yh + q * Hz, X = r.mezi(.1, .9) * W, m = .42 + .95 * q, v = cesta.vzdal(X, Y); if (v < 4 * m || v > 40 * m || [...mista, ...obsazeno].some(o => Math.abs(o[0] - X) < o[2] + 24 * m && Math.abs(o[1] - Y) < 40 * m) || k.stromy.some(t => t.py > Y - 6 && Math.abs(t.px - X) < 60 * L.TVARY[t.typ].w * t.m + 20 * m)) continue; const c = r() + q; if (c > b) { b = c; nej = { X, Y, m, z: cesta.vzdal(X + 20, Y) < v ? 1 : -1, q }; } } return nej || misto(r, od, po, sir, vys, 1.2); };
      const p = postav(d, i, n, hl, sir, vys * T.m * mensi); if (!p) continue; const m = p.m * mensi, z = i && r() < .4 && !p.rucne ? -p.z : p.z;
      out.push([p.Y, () => { const w = T.sir * T.m * m * .72; tah(x, [p.X - w, p.Y, p.X, p.Y + 3 * m, p.X + w, p.Y], 15 * m * Math.min(1, T.sir / 60), svetlost(zem(p.X, p.Y), -.55), r, { alfa: .34, zuz: .7 }); if (d === 'jednorozec') { const g = x.createRadialGradient(p.X, p.Y - 100 * m, 0, p.X, p.Y - 100 * m, 230 * m); g.addColorStop(0, 'rgba(255,250,255,.42)'); g.addColorStop(1, 'rgba(255,250,255,0)'); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(p.X - 230 * m, p.Y - 330 * m, 460 * m, 460 * m); }
        zvire(telo, p.X, p.Y, m, z, p.q, r); const T2 = s.krajina.trava / 100; if (T2) for (let j = -3; j <= 3; j++) trs(p.X + j * T.sir * .28 * m * T.m, p.Y + r.mezi(3, 8), (d === 'zaba' ? 6 : 9 + 13 * T2) * m, r, .7); }, .5]);
    }
    if (s.zvirata.includes('labute') && L.maVodu(s)) for (const i of kolik('labute', 2)) {
      const r = nahoda(sp + '|zv-labute' + i), najdi = () => { let nej = null, b = -1e9; for (let j = 0; j < 500; j++) { const q = r.mezi(.08, .78), Y = yh + q * Hz, X = r.mezi(.08, .92) * W, m = .42 + .95 * q, w = 48 * m; if (Math.max(cesta.vzdal(X - w, Y), cesta.vzdal(X, Y), cesta.vzdal(X + w, Y), cesta.vzdal(X, Y - 10 * m)) > -4) continue; let c = r() * .6 + q; for (const o of [...mista, ...obsazeno]) if (Math.abs(o[0] - X) < o[2] + w && Math.abs(o[1] - Y) < o[3] * .5 + 26 * m) c -= 3; for (const t of k.stromy) if (t.py > Y && Math.abs(t.px - X) < 62 * L.TVARY[t.typ].w * t.m + w) c -= 2; if (c > b) { b = c; nej = { X, Y, m, z: X < W / 2 ? 1 : -1, q }; } } return b > -1.5 ? nej : null; };
      const p = postav('labute', i, 2, najdi, 60, 100); if (!p) continue; if (!p.rucne) obsazeno.push([p.X, p.Y, 60 * p.m, 90 * p.m]); const z = i % 2 && !p.rucne ? -p.z : p.z;
      out.push([p.Y, () => { for (let j = 0; j < 20; j++) { const f = r(); tah(x, [p.X - 40 * p.m * (1 - f), p.Y + f * 34 * p.m, p.X, p.Y + f * 34 * p.m, p.X + 40 * p.m * (1 - f), p.Y + f * 34 * p.m], 3 * p.m, [244, 246, 250], r, { alfa: .3 * (1 - f) }); } kruhy(p.X, p.Y, 44 * p.m, r); zvire('labut', p.X, p.Y, p.m, z, p.q, r); x.globalAlpha = .6; x.strokeStyle = css(svetlost(P.mlha, .2)); x.lineWidth = 1.7 * p.m; x.beginPath(); x.moveTo(p.X - 46 * p.m, p.Y + 1); x.quadraticCurveTo(p.X, p.Y + 6 * p.m, p.X + 38 * p.m, p.Y + 1); x.stroke(); }, .5]);
    }
    if (s.zvirata.includes('netopyri') && !zima) {
      const r = nahoda(sp + '|zv-netopyri'), n = Math.round(12 * Math.max(.7, W / 1000)), g = umisti('netopyri', { X: W * r.mezi(.35, .65), Y: yh * r.mezi(.28, .42), m: 1 }, { nebe: true }); if (g) for (let i = 0; i < n; i++) { const X = g.X + r.gauss() * W * .55 * g.m, Y = g.Y + r.gauss() * yh * .42 * g.m, R = lerp(9, 30, Math.pow(r(), 1.7)) * g.m, a = r.gauss() * .5, mav = r.mezi(-.35, .5); if (Y > yh * .92 || Y < 6) continue; const c = svetlost(P.kura[0], .03);
        out.push([yh + R * .5, () => { x.save(); x.translate(X, Y); x.rotate(a); x.globalAlpha = .95; x.fillStyle = css(R < 14 ? michej(c, nebe(X, Y), .25) : c); for (const z of [-1, 1]) { x.beginPath(); x.moveTo(0, -R * .16); x.quadraticCurveTo(z * R * .35, -R * (.42 + mav * .3), z * R * .62, -R * (.34 + mav)); x.quadraticCurveTo(z * R * .95, -R * (.3 + mav * .6), z * R * 1.25, R * (.12 - mav * .3)); x.quadraticCurveTo(z * R, -R * .02, z * R * .84, R * (.24 - mav * .15)); x.quadraticCurveTo(z * R * .66, R * .02, z * R * .47, R * .3); x.quadraticCurveTo(z * R * .3, R * .08, 0, R * .3); x.fill(); x.beginPath(); x.moveTo(z * R * .03, -R * .2); x.lineTo(z * R * .11, -R * .42); x.lineTo(z * R * .15, -R * .14); x.fill(); } x.beginPath(); x.ellipse(0, 0, R * .13, R * .3, 0, 0, 7); x.fill(); x.restore(); }, 3]); }
    }
  }
  const veciNaVetvi = (kl, p) => { const e = K.veciVen.find(q => q.klic === kl); if (e) { e.X = p.X; e.Y = p.Y; } };      // pták sedí na nejbližší větvi
  /* zvířata od vody a ve vzduchu */
  function uVody(out) {
    const D = new Set(s.zvirata), ma = L.maVodu(s);
    if (D.has('volavka')) {
      const r = nahoda(sp + '|zv-volavka0'), V = TELA.volavka; let p = null, b = -1e9;
      if (ma) for (let i = 0; i < 260; i++) { const q = r.mezi(.12, .66), Y = yh + q * Hz, X = r.mezi(.08, .92) * W, m = (.42 + .95 * q) * 1.05, v = cesta.vzdal(X, Y); if (v > 4 || v < -34 * m) continue; let c = r() * .6 + q * .7; for (const t of k.stromy) { const d = Math.abs(t.px - X) - 58 * L.TVARY[t.typ].w * t.m - 28 * m; if (d < 0) c -= t.py > Y - 6 ? 3 : .7; } for (const o of [...obsazeno, ...mista]) if (Math.abs(o[0] - X) < o[2] + 30 * m && Math.abs(o[1] - Y) < (o[1] > Y ? o[3] : 130 * m) + 8) c -= 2.4; if (c > b) { b = c; p = { X, Y, m, z: X < W / 2 ? 1 : -1, q, voda: v < 0 }; } }
      if (!p) { p = misto(r, .24, .6, V.sir, 135, 1.2); if (p) volno.push([p.X, p.Y, V.sir * p.m * .95, 105 * p.m]); } else { obsazeno.push([p.X, p.Y, 34 * p.m, 135 * p.m]); volno.push([p.X, p.Y, 32 * p.m, 90 * p.m]); }
      { const g = umisti('volavka', p || zaklad(q => .42 + .95 * q), { vys: 135, zrc: true }); if (g && (p || g.rucne)) { if (g.rucne) { volno.push([g.X, g.Y, 32 * g.m, 90 * g.m]); g.q = (g.Y - yh) / Hz; g.voda = ma && cesta.vzdal(g.X, g.Y) < 0; } p = g; } else p = null; }
      if (p) out.push([p.Y, () => { if (p.voda) kruhy(p.X, p.Y, 24 * p.m, r); else tah(x, [p.X - 26 * p.m, p.Y, p.X, p.Y + 2, p.X + 26 * p.m, p.Y], 9 * p.m, svetlost(zem(p.X, p.Y), -.55), r, { alfa: .3 }); zvire('volavka', p.X, p.Y, p.m * 1.12, p.z, p.q, r); }, .5]);
    }
    if (D.has('kachny') && ma) {
      const r = nahoda(sp + '|zv-kachny'), hl = [];
      for (let i = 0; i < 900 && hl.length < 5; i++) { const q = r.mezi(.06, .82), Y = yh + q * Hz, X = r.mezi(.06, .94) * W, m = .42 + .95 * q; if (cesta.vzdal(X, Y) > -9 * m - 6 || cesta.vzdal(X - 26 * m, Y) > -2 || cesta.vzdal(X + 26 * m, Y) > -2) continue; if (hl.length && i < 700 && Math.hypot(X - hl[0].X, (Y - hl[0].Y) * 2.2) > 210) continue; if (hl.some(o => Math.abs(o.X - X) < 46 * m && Math.abs(o.Y - Y) < 16 * m)) continue; if (k.stromy.some(t => t.py > Y && Math.abs(t.px - X) < 62 * L.TVARY[t.typ].w * t.m + 20 * m)) continue; if ([...mista, ...obsazeno].some(o => Math.abs(o[0] - X) < o[2] + 34 * m && Math.abs(o[1] - Y) < o[3] * .5 + 22)) continue; hl.push({ X, Y, m, q }); }
      const z = r.pul(); for (const i of kolik('kachny', hl.length)) { const r2 = nahoda(sp + '|kachna' + i), p = umisti(klicVeci('kachny', i), hl[i] || zaklad(q => .42 + .95 * q), { vys: 30, zrc: true, vic: true }); if (!p) continue; p.q = (p.Y - yh) / Hz; const smz = p.rucne ? p.z || 1 : 1; out.push([p.Y, () => { kruhy(p.X, p.Y, 27 * p.m, r2); zvire('kachna', p.X, p.Y, p.m * 1.1, (r2() < .8 ? z : -z) * smz, p.q, r2, i % 2 ? 'kachnaS' : 'kachna'); x.globalAlpha = .55; x.strokeStyle = css(svetlost(P.mlha, .2)); x.lineWidth = 1.5 * p.m; x.beginPath(); x.moveTo(p.X - 24 * p.m, p.Y + 1); x.quadraticCurveTo(p.X, p.Y + 4 * p.m, p.X + 22 * p.m, p.Y + 1); x.stroke(); }, .5]); }
    }
    if (D.has('motyli') && !zima) {
      const r = nahoda(sp + '|zv-motyli'), B = [[244, 150, 44], [250, 226, 110], [246, 244, 236], [96, 150, 236], [222, 84, 60]].map(c => vSvetle(c)), n = Math.round(9 * Math.max(.7, W / 1000));
      for (let i = 0; i < n; i++) { const q = r.mezi(.22, .8), m = .42 + .95 * q, Y = yh + q * Hz, X = r.mezi(.06, .94) * W, vy = r.mezi(44, 150) * m, a = r.gauss() * .45, c = B[Math.floor(r() * 5)], roz = r.mezi(.5, 1), R = 13.5 * m; if (k.stromy.some(t => t.py > Y && Math.abs(t.px - X) < 60 * L.TVARY[t.typ].w * t.m)) continue;
        out.push([Y + 2, () => { x.save(); x.translate(X, Y - vy); x.rotate(a); const kr = (z, dx, dy, w, h, u, b2) => { x.fillStyle = css(b2); x.beginPath(); x.ellipse(z * dx * roz, dy, w * roz, h, z * u, 0, 7); x.fill(); }; x.globalAlpha = .96; for (const z of [-1, 1]) { kr(z, R * .62, -R * .42, R * .66, R * .5, -.6, svetlost(c, -.7)); kr(z, R * .46, R * .4, R * .46, R * .42, .5, svetlost(c, -.7)); kr(z, R * .58, -R * .4, R * .5, R * .36, -.6, c); kr(z, R * .43, R * .38, R * .33, R * .29, .5, svetlost(c, .22)); } x.fillStyle = css(P.kura[0]); x.beginPath(); x.ellipse(0, 0, R * .11, R * .62, 0, 0, 7); x.fill(); x.strokeStyle = css(P.kura[0]); x.lineWidth = Math.max(.5, R * .07); for (const z of [-1, 1]) { x.beginPath(); x.moveTo(0, -R * .55); x.quadraticCurveTo(z * R * .12, -R * .95, z * R * .34, -R * 1.05); x.stroke(); } x.restore(); }, 3]); }
    }
  }
  /* kruhy na hladině */
  function kruhy(X, Y, R, r) { for (let i = 0; i < 3; i++) { x.globalAlpha = .5 - i * .13; x.strokeStyle = css(i % 2 ? svetlost(P.voda[0], -.1) : svetlost(P.mlha, .25)); x.lineWidth = Math.max(.6, R * .055); x.beginPath(); x.ellipse(X + r.gauss(), Y + 1.5, R * (1 + i * .42), R * (.2 + i * .085), 0, 0, 7); x.stroke(); } }

  // ── podrost ──
  function kapradi(X, Y, m, r) {
    const n = 7 + Math.floor(r() * 5), T = P.trava;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + ((i + .5) / n - .5) * 2.7 + r.gauss() * .12, d = m * r.mezi(62, 104), oh = Math.cos(a) * d * .55, N = 17, c0 = svetlost(prechod(T, r.mezi(.1, .75)), r.gauss() * .12 - (i % 2) * .12), bod = t => [X + Math.cos(a) * d * t + oh * t * t, Y + Math.sin(a) * d * t + d * .52 * t * t * Math.abs(Math.cos(a)) + d * .1 * t * t];
      x.globalAlpha = .95; x.strokeStyle = css(svetlost(c0, -.3)); x.lineWidth = 1.7 * m; x.beginPath(); x.moveTo(X, Y); for (let j = 1; j <= N; j++) x.lineTo(...bod(j / N)); x.stroke();
      for (let j = 2; j < N; j++) { const t = j / N, [px, py] = bod(t), [qx, qy] = bod(t + .04), sm = Math.atan2(qy - py, qx - px), l = d * .27 * Math.pow(Math.sin(Math.PI * Math.pow(t, .72)), .8) * (1 - t * .25);
        for (const z of [-1, 1]) { const u = sm + z * 1.15, ex = px + Math.cos(u) * l, ey = py + Math.sin(u) * l + l * .12, w = Math.max(.8, l * .16); x.fillStyle = css(svetlost(c0, r.gauss() * .1 + (z * Math.cos(sm) < 0 ? .12 : -.05))); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo((px + ex) / 2 - Math.sin(u) * w, (py + ey) / 2 + Math.cos(u) * w, ex, ey); x.quadraticCurveTo((px + ex) / 2 + Math.sin(u) * w, (py + ey) / 2 - Math.cos(u) * w, px, py); x.fill(); } }
    }
  }
  function kvet(X, Y, m, c, r, druh) {
    const v = m * r.mezi(24, 46), ox = r.gauss() * v * .22, hx = X + ox, hy = Y - v; x.globalAlpha = .9; x.strokeStyle = css(svetlost(prechod(P.trava, r()), -.1)); x.lineWidth = Math.max(.6, 1.5 * m); x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X, Y - v * .6, hx, hy); x.stroke();
    const R = m * r.mezi(4.2, 7.4);
    if (druh === 1) for (let i = 0; i < 6; i++) { const t = i / 6; x.fillStyle = css(svetlost(c, r.gauss() * .14)); x.beginPath(); x.ellipse(lerp(hx, X, t * .5) + (i % 2 ? 1 : -1) * R * (.25 + .35 * t), hy + v * .55 * t, R * (.24 + .2 * t), R * (.3 + .26 * t), (i % 2 ? -.4 : .4), 0, 7); x.fill(); }      // zvonky podél stonku
    else { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + r() * .5; x.fillStyle = css(svetlost(c, r.gauss() * .14 - Math.sin(a) * .16)); x.beginPath(); x.ellipse(hx + Math.cos(a) * R * .56, hy + Math.sin(a) * R * .4, R * .56, R * .34, a, 0, 7); x.fill(); } x.fillStyle = css(druh ? P.kura[0] : michej(P.listi[0], [250, 214, 90], .6)); x.beginPath(); x.ellipse(hx, hy, R * .26, R * .2, 0, 0, 7); x.fill(); }
  }
  const odTravy = c => { const t = P.trava[Math.min(2, P.trava.length - 1)]; return Math.abs(c[0] - t[0]) * 1.2 + Math.abs(c[1] - t[1]) * .8 + Math.abs(c[2] - t[2]) + (c[0] + c[1] + c[2]) * .12; };
  function podrost(out) {
    const D = new Set(s.podrost), Wk = W / 1000;
    if (D.has('kapradi')) for (let i = 0; i < Math.round(26 * Wk); i++) {
      const r = nahoda(sp + '|kap' + i), t = k.stromy.length && r() < .5 ? k.stromy[Math.floor(r() * k.stromy.length)] : null, q = t ? 0 : Math.pow(r(), .8) * .98 + .06, X = t ? t.px + r.pul() * r.mezi(40, 120) * t.m : W / 2 + r.pul() * W * r.mezi(.18, .56), Y = t ? t.py + r.mezi(2, 26) * t.m : yh + q * Hz; if (cesta.vzdal(X, Y) < 16) continue;
      const m = (.24 + .95 * mez(Q(Y), 0, 1.1)) * r.mezi(.75, 1.15); out.push([Y, () => kapradi(X, Y, m, r), .4]);
    }
    if (D.has('kvety')) {
      const r = nahoda(sp + '|kvety'), S = sum2(sp + '|kvetysum'), B = [P.zaves[0], P.stuhy[1], P.mlha, P.listi[0], P.zaves[1], P.listi[2]].map(c => L.posunBarvu(c, 0, 1.3, .1)).sort((a, b) => odTravy(b) - odTravy(a)).slice(0, 5), i0 = Math.floor(r() * 2), n = Math.round(1500 * Wk * Math.max(.6, det));
      for (let i = 0; i < n; i++) { const q = Math.pow(r(), 1.35) * .97 + .025, X = r.mezi(-10, W + 10), Y = yh + q * Hz, sh = S(X / 150, Y / 60), v = cesta.vzdal(X, Y), se = r(); if (sh < .08 || v < 7) continue; const p = mez(Q(Y), 0, 1), dr = S(X / 330 + 40, Y / 160) > 0 ? 1 : 0, c = B[(i0 + (S(X / 260 + 9, Y / 120) > 0 ? 1 : 0) * 2 + (r() < .12 ? 1 : 0)) % 4]; out.push([Y, () => kvet(X, Y, .22 + p, c, nahoda(sp + '|kv' + i), dr), se]); }
    }
    if (D.has('maky') && !zima) {      // hustší ostrůvky červených květů s tmavým středem
      const r = nahoda(sp + '|maky'), S = sum2(sp + '|makysum'), n = Math.round(1100 * Wk * Math.max(.6, det)), cer = michej([222, 44, 34], P.listi[1], .12);
      for (let i = 0; i < n; i++) { const q = Math.pow(r(), 1.2) * .95 + .03, X = r.mezi(-10, W + 10), Y = yh + q * Hz, v = cesta.vzdal(X, Y), se = r(); if (S(X / 210, Y / 80) < .12 || v < 6) continue; const m = .2 + .95 * mez(Q(Y), 0, 1), r2 = nahoda(sp + '|mak' + i);
        out.push([Y, () => { const vy = m * r2.mezi(30, 62), ox = r2.gauss() * vy * .2, hx = X + ox, hy = Y - vy, R = m * r2.mezi(5.6, 9.4), c = svetlost(cer, r2.gauss() * .1); x.globalAlpha = .9; x.strokeStyle = css(svetlost(prechod(P.trava, r2()), -.12)); x.lineWidth = Math.max(.6, 1.5 * m); x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X - ox * .4, Y - vy * .6, hx, hy); x.stroke();
          if (i % 7 === 0) { x.fillStyle = css(svetlost(prechod(P.trava, .4), -.05)); x.beginPath(); x.ellipse(hx, hy, R * .32, R * .5, .3, 0, 7); x.fill(); return; }
          for (const [a, b, w, h, sv] of [[-.42, -.2, .66, .56, -.2], [.42, -.2, .66, .56, -.12], [0, -.42, .7, .5, -.05], [0, .18, .82, .5, .14]]) { x.fillStyle = css(svetlost(c, sv)); x.beginPath(); x.ellipse(hx + a * R, hy + b * R, R * w, R * h, a * .5, 0, 7); x.fill(); } x.fillStyle = css(P.kura[0]); x.beginPath(); x.ellipse(hx, hy - R * .08, R * .2, R * .16, 0, 0, 7); x.fill(); }, se]); }
    }
    const ker = []; if (D.has('kere')) for (let i = 0; i < Math.round(9 * Wk); i++) {      // kulaté keře s bobulemi, hlavně po stranách a u kmenů
      const r = nahoda(sp + '|ker' + i); let g = null; for (let j = 0; j < 24 && !g; j++) { const q = Math.pow(r(), 1.1) * .72 + .05, X = r.mezi(.02, .98) * W, Y = yh + q * Hz, m = (.42 + .95 * q) * r.mezi(.75, 1.15), w = 62 * m; if (Math.min(cesta.vzdal(X - w * .8, Y), cesta.vzdal(X, Y), cesta.vzdal(X + w * .8, Y)) < 10) continue; if (k.stromy.some(t => t.py > Y - 6 && Math.abs(t.px - X) < 50 * L.TVARY[t.typ].w * t.m + w * .55)) continue; if ([...mista, ...obsazeno, ...ker].some(o => Math.abs(o[0] - X) < o[2] + w && Y > o[1] - 14 && Y - 74 * m < o[1])) continue; g = { X, Y, m, w }; } if (!g) continue; const { X, Y, m, w } = g; ker.push([X, Y, w * .4, 70 * m]);
      volno.push([X, Y, w * .8, 40 * m]); const bo = [[190, 40, 48], [62, 62, 140], [226, 120, 40]][i % 3];
      out.push([Y, () => {
        tah(x, [X - w, Y, X, Y + 4 * m, X + w, Y], 16 * m, svetlost(zem(X, Y), -.6), r, { alfa: .35, zuz: .7 }); const kop = Array.from({ length: 7 }, (_, j) => [X + (j - 3) / 3 * w * .66 + r.gauss() * 4 * m, Y - (30 + 22 * (1 - Math.abs(j - 3) / 3)) * m * r.mezi(.8, 1.1), 27 * m * r.mezi(.8, 1.15)]);
        x.globalAlpha = 1; x.fillStyle = css(svetlost(prechod(P.trava, .08), zima ? .1 : -.35)); for (const [a, b, R] of kop) { x.beginPath(); x.ellipse(a, b, R, R * .95, 0, 0, 7); x.fill(); } x.beginPath(); x.ellipse(X, Y - 15 * m, w * .84, 17 * m, 0, 0, 7); x.fill();
        for (let j = 0; j < 460 * Math.max(.6, det); j++) { const [a, b, R] = kop[Math.floor(r() * 7)], u = r() * 6.283, d = R * Math.sqrt(r()) * 1.1, px = a + Math.cos(u) * d, py = Math.min(Y - 1, b + Math.sin(u) * d + (j % 3 ? 0 : 14 * m)), sv = mez(-(py - (Y - 34 * m)) / (60 * m) + SV.L * (px - X) / w * .3, -.6, .7), l = m * r.mezi(3.4, 6.4); x.globalAlpha = .93; x.fillStyle = css(zima && sv > .05 && r() < .7 ? svetlost(P.mlha, .1) : svetlost(prechod(P.trava, mez(.4 + sv * .6, 0, 1)), sv * .22 + r.gauss() * .12)); x.beginPath(); x.ellipse(px, py, l, l * .55, r() * 3.14, 0, 7); x.fill(); }
        for (let j = 0; j < 34; j++) { const [a, b, R] = kop[Math.floor(r() * 7)], u = r() * 6.283, d = R * Math.sqrt(r()) * .95, px = a + Math.cos(u) * d, py = Math.min(Y - 5 * m, b + Math.sin(u) * d), l = m * r.mezi(2.3, 3.4); x.globalAlpha = 1; x.fillStyle = css(svetlost(bo, r.gauss() * .14)); x.beginPath(); x.arc(px, py, l, 0, 7); x.fill(); x.fillStyle = css(svetlost(bo, .65)); x.beginPath(); x.arc(px + SV.L * l * .35, py - l * .35, l * .28, 0, 7); x.fill(); }
        for (const u of [-.9, -.3, .4, .9]) trs(X + u * w, Y + 4, 17 * m, r, .7);
      }, .5]);
    }
    if (D.has('leknin') && L.maVodu(s)) {
      const r = nahoda(sp + '|leknin'), S = sum2(sp + '|lekninsum'), B = [svetlost(P.mlha, .3), michej([244, 170, 196], P.zaves[0], .3), [250, 226, 150]];
      for (let i = 0, n = 0; i < 900 && n < 70 * Wk; i++) { const q = Math.pow(r(), .9) * .93 + .04, Y = yh + q * Hz, X = r() * W, m = .34 + 1.1 * mez(Q(Y), 0, 1), R = m * r.mezi(16, 30), v = cesta.vzdal(X, Y); if (v > -R * .8 || cesta.vzdal(X, Y + R * .4) > -4 || S(X / 160, Y / 60) < .02) continue; if (mista.some(e => { const o = e.skut || e; return Math.abs(o[0] - X) < o[2] && Math.abs(o[1] - Y) < 26 * m; })) continue; n++; const r2 = nahoda(sp + '|lek' + i);
        out.push([Y - 3, () => { const a = r2() * 6.283, c = svetlost(prechod(P.trava, r2.mezi(.25, .8)), r2.gauss() * .1); x.globalAlpha = .35; x.fillStyle = css(svetlost(P.voda[0], -.45)); x.beginPath(); x.ellipse(X + 1.5 * m, Y + 3 * m, R * 1.05, R * .4, 0, 0, 7); x.fill(); x.globalAlpha = .96; x.fillStyle = css(c); x.beginPath(); x.moveTo(X, Y); x.ellipse(X, Y, R, R * .38, 0, a + .3, a + 6.0); x.closePath(); x.fill(); x.strokeStyle = css(svetlost(c, .3)); x.lineWidth = Math.max(.4, .8 * m); x.globalAlpha = .55; for (let j = 0; j < 7; j++) { const u = a + .55 + j * .85; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(u) * R * .85, Y + Math.sin(u) * R * .32); x.stroke(); }
          if (r2() < .34 && !zima) { const b = B[Math.floor(r2() * 3)], K2 = R * .5, hy = Y - K2 * .35; x.globalAlpha = .97; for (const [kol, dl, sv] of [[8, 1, -.1], [6, .72, .08]]) for (let j = 0; j < kol; j++) { const u = Math.PI + (j + .5) / kol * Math.PI, ex = X + Math.cos(u) * K2 * dl, ey = hy + Math.sin(u) * K2 * dl * .85; x.fillStyle = css(svetlost(b, sv + r2.gauss() * .06)); x.beginPath(); x.moveTo(X - K2 * .16, hy + K2 * .2); x.quadraticCurveTo((X + ex) / 2 - K2 * .22, (hy + ey) / 2, ex, ey); x.quadraticCurveTo((X + ex) / 2 + K2 * .22, (hy + ey) / 2, X + K2 * .16, hy + K2 * .2); x.fill(); } x.fillStyle = 'rgb(246,200,70)'; x.beginPath(); x.ellipse(X, hy - K2 * .02, K2 * .2, K2 * .16, 0, 0, 7); x.fill(); } }, .3]); }
    }
    if (D.has('rakosi') && povrch === 'voda') for (let i = 0; i < 150 * Wk; i++) {
      const r = nahoda(sp + '|rak' + i), X = r.mezi(0, W), Y = yh + (.05 + .9 * r()) * Hz, v = cesta.vzdal(X, Y); if (s.doplnky.includes('lodka') && mista.some(e => { const o = e.skut || e; return Math.abs(o[0] - X) < o[2] + 24 && Y > o[1] && Y < o[1] + 150; })) continue; if (v < -14 || v > 13 || sum2(sp + '|raksum')(X / 130, Y / 70) < -.05) continue; const m = .3 + .95 * mez(Q(Y), 0, 1);
      out.push([Y + 1, () => { for (let j = 0; j < 7; j++) { const vy = m * r.mezi(70, 150), ox = r.gauss() * vy * .16, a = X + r.gauss() * 13 * m, c = svetlost(prechod(P.trava, r.mezi(.2, .9)), r.gauss() * .12); x.globalAlpha = .9; x.strokeStyle = css(c); x.lineWidth = m * r.mezi(1.6, 3.6); x.beginPath(); x.moveTo(a, Y); x.quadraticCurveTo(a, Y - vy * .6, a + ox, Y - vy); x.stroke(); if (j < 3) { const hx = a + ox * .92, hy = Y - vy; cast([hx, hy + 11 * m, 3.4 * m, hx + ox * .05, hy - 11 * m, 3.4 * m], michej(P.kura[2], [92, 54, 30], .5), r, q => q); } } }, .6]);
    }
    if (D.has('brectan')) k.stromy.forEach((t, it) => {
      const r = nahoda('brectan|' + t.seed); if (r() < .3 && it) return;
      out.push([t.py, () => {
        const S = t.S, v = S.vetve.find(q => !q.gen); if (!v) return; const n = v.b.length / 3, z0 = r() * 6.28, dosah = r.mezi(.45, .95), m = t.m, kolik = Math.round(520 * mez(m, .3, 1.4) * dosah), op = mez((.42 - t.d) * 1.15, 0, .5) * .6;
        for (let i = 0; i < kolik; i++) { const p = Math.pow(r(), 1.25) * dosah, g = Math.min(n - 1, Math.floor(p * n)), h = v.b[g * 3 + 2], u = Math.sin(z0 + p * 8.5) * .55 + r.gauss() * .3 * (1.2 - p); if (Math.abs(u) > 1.12) continue;
          const a = Math.max(0, g - 1) * 3, c = Math.min(n - 1, g + 1) * 3, dd = Math.hypot(v.b[c] - v.b[a], v.b[c + 1] - v.b[a + 1]) || 1, X = v.b[g * 3] - (v.b[c + 1] - v.b[a + 1]) / dd * h * u, Y = v.b[g * 3 + 1] + (v.b[c] - v.b[a]) / dd * h * u, R = m * r.mezi(3.6, 7.6) * (1 - p * .3), ba = svetlost(prechod(P.trava, r.mezi(.05, .72)), u * SV.L * .22 + r.gauss() * .15), un = r.mezi(.6, 2.5);
          x.globalAlpha = .94; x.fillStyle = css(op ? michej(ba, nebe(X, Math.min(Y, yh * .97)), op) : ba); x.beginPath(); for (let j = 0; j < 7; j++) { const w = un + j / 7 * 6.283, q = R * (j % 2 ? .58 : 1); x[j ? 'lineTo' : 'moveTo'](X + Math.cos(w) * q, Y + Math.sin(w) * q * .9); } x.fill(); }
      }, .8]);
    });
    if (D.has('kmen')) {
      const r = nahoda(sp + '|kmenlez'), p = postav('kmen', 0, 1, () => misto(r, .4, .74, 115, 90, 3), 115, 60, { vic: false }); if (p) out.push([p.Y + 4, () => {
        const m = p.m * 1.05, z = p.z, R = 25 * m, b = krivka([p.X - z * 128 * m, p.Y - 17 * m, R * .62, p.X - z * 50 * m, p.Y - 25 * m, R * .86, p.X + z * 30 * m, p.Y - 24 * m, R, p.X + z * 104 * m, p.Y - 20 * m, R * 1.04], 10), haz = c => c;
        tah(x, [p.X - 135 * m, p.Y + 3 * m, p.X, p.Y + 6 * m, p.X + 130 * m, p.Y + 5 * m], 20 * m, svetlost(zem(p.X, p.Y), -.6), r, { alfa: .4 });
        const pah = krivka([p.X - z * 30 * m, p.Y - 34 * m, 9 * m, p.X - z * 40 * m, p.Y - 50 * m, 7.5 * m, p.X - z * 49 * m, p.Y - 64 * m, 5.6 * m], 6); cast(pah, michej(P.kura[1], P.kura[2], .6), r, haz); cast(b, michej(P.kura[1], P.kura[3], .45), r, haz, 1.3);
        for (let i = 0; i < 70; i++) { const g = Math.floor(r() * (b.length / 3 - 4)) * 3, u = r.mezi(-.9, .9), y = b[g + 1] + u * b[g + 2]; tah(x, [b[g], y, b[g + 6], b[g + 7] + u * b[g + 8], b[g + 12] ?? b[g + 9], (b[g + 13] ?? b[g + 10]) + u * b[g + 8]], 2.6 * m, r() < .5 ? P.kura[0] : P.kura[3], r, { alfa: .5 }); }
        const cx = p.X + z * 107 * m, cy = p.Y - 20 * m; for (let i = 6; i > 0; i--) { x.globalAlpha = 1; x.fillStyle = css(svetlost(prechod([P.kura[4], P.kura[3]], i % 2 ? .1 : .75), i === 6 ? -.35 : .1)); x.beginPath(); x.ellipse(cx, cy, R * .46 * i / 6, R * 1.02 * i / 6, 0, 0, 7); x.fill(); }
        for (let i = 0; i < 170; i++) { const g = Math.floor(Math.pow(r(), .9) * (b.length / 3 - 1)) * 3, u = -1 + Math.abs(r.gauss()) * .42; if (Math.sin(g * .16 + p.X) < -.35) continue; x.globalAlpha = .8; x.fillStyle = css(svetlost(zima ? P.mlha : prechod(P.trava, r.mezi(.35, .9)), r.gauss() * .14)); x.beginPath(); x.ellipse(b[g] + r.gauss() * 4 * m, b[g + 1] + u * b[g + 2], 4.6 * m, 2.8 * m, 0, 0, 7); x.fill(); }
        for (let j = -4; j <= 4; j++) trs(p.X + j * 28 * m, p.Y + r.mezi(4, 10), 26 * m, r, .9);
      }, .5]);
    }
  }

  /* kde je mezi stromy na obzor nejlíp vidět: nejmíň větví a kmenů v okně šířky ±w a výšky v nad obzorem */
  function pruhled(r, w, v) {
    const pul = 20, n = Math.ceil(W / pul), kryt = new Float32Array(n);
    for (const t of k.stromy) { const S = t.S || (t.S = L.vypestuj(t, s, k, t.jemnost || 1)); for (const e of S.vetve) for (let i = 0; i + 2 < e.b.length; i += 3) { const y = e.b[i + 1], X = Math.floor(e.b[i] / pul); if (y > yh - v && y < yh && X >= 0 && X < n) kryt[X] += Math.min(20, e.b[i + 2] + 1.5); } }
    let nej = W / 2, b = 1e9; for (let X = w * .8; X <= W - w * .8; X += pul) { let c = 0; for (let j = Math.max(0, Math.floor((X - w) / pul)); j <= Math.min(n - 1, Math.floor((X + w) / pul)); j++) c += kryt[j]; c = c * (1 + r() * .05) + Math.abs(X - W / 2) * .02; if (c < b) { b = c; nej = X; } } return nej;
  }

  // ── výhled za obzorem (kreslí se před vzdáleným lesem) ──
  function vyhled() {
    const V = new Set(s.krajina.vyhled);
    if (V.has('hory')) {
      const r = nahoda(sp + '|hory'), S = sum2(sp + '|horysum'), bily = svetlost(P.mlha, .25), jasNebe = jas(nebe(W / 2, yh * .5));
      // skála musí být znatelně tmavší než nebe za ní, v noci naopak nesmí zčernat
      let skala = michej(michej(P.kura[1], P.nebe[0], .4), [78, 92, 122], .4); { const cil = jasNebe > 90 ? jasNebe * .56 : jasNebe * .7, l = jas(skala); skala = l > cil ? svetlost(skala, cil / l - 1) : svetlost(skala, (cil - l) / (255 - l)); }
      const hlavni = (umisti('hory', { X: pruhled(r, 150, yh * .75), Y: yh, m: 1 }, { jenX: true, vel: false }) || { X: W / 2 }).X;
      for (let i = 0; i < 2; i++) {
        const vrcholy = Array.from({ length: i ? 5 : 4 }, (_, j) => [W * ((j + r.mezi(.2, .8)) / (i ? 5 : 4)), yh * r.mezi(i ? .26 : .4, i ? .4 : .62), r.mezi(.75, 1.25)]); if (i) { for (const v of vrcholy) v[1] = yh * r.mezi(.48, .66); vrcholy.push([hlavni, yh * r.mezi(.17, .25), 1.45], [hlavni + r.pul() * r.mezi(150, 230), yh * r.mezi(.34, .42), 1.3]); }      // jeden hlavní štít tam, kam je mezi stromy vidět
        const hr = X => yh + 6 - Math.max(yh * .07, ...vrcholy.map(v => v[1] - Math.abs(X - v[0]) * v[2] * .72)) - S.fbm(X / 60 + i * 50, i * 9, 4) * yh * .05, ze = (X, Y) => michej(skala, nebe(X, Y), i ? .12 : .4);
        x.globalAlpha = 1; x.beginPath(); x.moveTo(-5, yh + 20); for (let X = -5; X <= W + 6; X += 4) x.lineTo(X, hr(X)); x.lineTo(W + 6, yh + 20); x.fillStyle = css(ze(W / 2, yh * .6)); x.save(); x.fill(); x.clip();
        for (let j = 0; j < 1500 * W / 1000 * Math.max(.45, det); j++) {       // stěny: světlá strana, stín a sníh nahoře
          const X = r.mezi(-10, W + 10), Y0 = hr(X), f = Math.pow(r(), 1.25), Y = Y0 + f * (yh + 10 - Y0), sk = hr(X + 7) - hr(X - 7), ls = Math.sign(sk) * SV.L * (S(X / 95, Y / 130 + i * 20) > -.3 ? 1 : -1), vysoko = hladce(yh * .75, yh * .42, Y + S(X / 26, Y / 20) * 46), d = r.mezi(8, 26), sm = (sk > 0 ? 1 : -1) * r.mezi(.55, 1.1);
          let c = svetlost(ze(X, Y), ls < 0 ? .2 : -.26); if (vysoko > .35 + r() * .3) c = ls < 0 ? michej(bily, nebe(X, Y), .2) : michej(michej(bily, P.kura[1], .32), nebe(X, Y), .4); c = michej(c, nebe(X, yh * .97), hladce(yh * .66, yh, Y) * .7);
          tah(x, [X - d * .4 * sm, Y - d * .5, X, Y, X + d * .5 * sm, Y + d * .6], r.mezi(3, 7.5), c, r, { alfa: .62, rozptyl: .1 });
        }
        x.restore();
      }
    }
    if (V.has('zricenina')) {
      const r = nahoda(sp + '|zric'), m0 = 1.35 * Math.min(1.25, yh / 900), g0 = umisti('zricenina', { X: pruhled(r, 125 * m0, 270 * m0), Y: yh, m: m0 }, { jenX: true }) || { X: -1e4, m: m0 }, X = g0.X, m = g0.m, vrch = 92 * m, Y = yh - vrch, ha = .16, bar = (c, y) => michej(c, nebe(X, y), ha), kam = svetlost(michej(P.kura[1], P.cesta[1], .5), -.08);
      const kop = a => yh + 8 - (vrch + 8) * Math.exp(-Math.pow((a - X) / (190 * m), 2)) - 5 * Math.sin(a / 23); x.globalAlpha = 1; x.fillStyle = css(bar(svetlost(P.zeme[1], -.15), yh)); x.beginPath(); x.moveTo(X - 480 * m, yh + 16); for (let a = X - 480 * m; a <= X + 480 * m; a += 8) x.lineTo(a, kop(a)); x.lineTo(X + 480 * m, yh + 16); x.fill();
      for (let i = 0; i < 260; i++) { const a = X + r.gauss() * 190 * m, y = lerp(kop(a), yh + 8, r()); tah(x, [a - 14, y + 2, a, y, a + 14, y + 3], 6, bar(svetlost(prechod(P.zeme, r() * .6), r.gauss() * .2 + SV.L * (a - X) / 900), y), r, { alfa: .5 }); }
      const zed = (x0, x1, v0, v1, zub) => {       // zeď s ulámaným vrškem
        const b = [], n = Math.max(4, Math.round((x1 - x0) / 9)); for (let i = 0; i <= n; i++) b.push([lerp(x0, x1, i / n), Y - lerp(v0, v1, i / n) - (zub && i % 2 ? 9 : 0) + r.gauss() * (zub ? 1.5 : 7)]); x.globalAlpha = 1; x.fillStyle = css(bar(svetlost(kam, -.2), Y)); x.beginPath(); x.moveTo(X + x0 * m, Y + 24 * m); for (const [a, y] of b) x.lineTo(X + a * m, Y + (y - Y) * m); x.lineTo(X + x1 * m, Y + 24 * m); x.save(); x.fill(); x.clip();
        for (let i = 0; i < (x1 - x0) * (v0 + 20) / 24; i++) { const a = lerp(x0, x1, r()), y = r.mezi(-20, Math.max(v0, v1) + 12), f = (a - x0) / (x1 - x0) * 2 - 1; x.globalAlpha = .75; x.fillStyle = css(bar(svetlost(kam, f * SV.L * .34 + r.gauss() * .15), Y)); x.fillRect(X + (a - 4) * m, Y - y * m, r.mezi(6, 11) * m, r.mezi(3, 5) * m); } x.restore(); };
      const okno = (a, v, w, h) => { x.globalAlpha = .9; x.fillStyle = css(bar(P.kura[0], Y)); x.beginPath(); x.moveTo(X + (a - w) * m, Y - v * m); x.lineTo(X + (a - w) * m, Y - (v + h) * m); x.quadraticCurveTo(X + a * m, Y - (v + h + w * 1.6) * m, X + (a + w) * m, Y - (v + h) * m); x.lineTo(X + (a + w) * m, Y - v * m); x.fill(); };
      zed(-62, 40, 34, 52, 0); okno(-38, 8, 5, 12); okno(-14, 12, 5, 12); zed(-104, -58, 112, 88, 0); okno(-82, 58, 5, 14); okno(-80, 20, 4, 10); zed(34, 82, 146, 150, 1); okno(58, 104, 5, 15); okno(58, 54, 4, 12); zed(80, 122, 48, 14, 0);
    }
  }
  return { vyhled, volno, veci() { const o = []; zvirata(o); dalsiZvirata(o); uVody(o); podrost(o); return o; } };
};
L.TELA = TELA;
})(typeof self !== 'undefined' ? self : globalThis);
