import * as h from '../../assets/js/hamming.js';
const valid = h.encode(h.parseBits('10110011010'));
let pointsToZero=0, pointsToOneOfThem=0, neither=0, pairsWith0=0;
for (let a=0;a<16;a++) for (let b=a+1;b<16;b++){ const s=h.hv(h.flip(valid,[a,b])).value;
  if (s===0) pointsToZero++; else if (s===a||s===b) { pointsToOneOfThem++; if(a===0) pairsWith0++; } else neither++; }
console.log({pointsToZero, pointsToOneOfThem, pairsWith0, neither, total:120});
