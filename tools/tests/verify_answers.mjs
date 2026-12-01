import * as h from '../../assets/js/hamming.js';
const P = h.parseBits;
let fails = 0;
const eq = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(a), ok ? '' : '!= ' + JSON.stringify(b)); };
// Part 1 #1
eq('P1#1 ones', [1,1,0,1,0,1,1].reduce((a,b)=>a+b), 5);
// table
eq('Q1', h.covered(1), [1,3,5,7,9,11,13,15]);
eq('Q2', h.covered(2), [2,3,6,7,10,11,14,15]);
eq('Q3', h.covered(4), [4,5,6,7,12,13,14,15]);
eq('Q4', h.covered(8), [8,9,10,11,12,13,14,15]);
// #4 Q2,Q4 fail -> col 2 row 2 -> bit 10
eq('P1#4', 2*4+2, 10);
eq('P1#5', 1*4+1, 5);
// #6
const b6 = P('0010 1011 1010 1110');
eq('P1#6 counts', h.questionResults(b6).map(q=>q.count), [2,5,6,5]);
eq('P1#6 fails', h.questionResults(b6).map(q=>q.fails), [false,true,false,true]);
eq('P1#6 diag', h.diagnose(b6).type + h.diagnose(b6).position, 'single10');
eq('P1#6 bit10', b6[10], 1);
eq('P1#6 ones', b6.reduce((a,b)=>a+b), 9);
// Part 2
eq('P2#1', [8, (9/256*100).toFixed(1)], [8,'3.5']);
eq('P2#2', h.covered(4), [4,5,6,7,12,13,14,15]);
eq('P2#3 p16', h.covered(16,32), Array.from({length:16},(_,i)=>16+i));
eq('P2#3 p8', h.covered(8,32), [8,9,10,11,12,13,14,15,24,25,26,27,28,29,30,31]);
const b4 = P('1101 0100 1101 1011');
eq('P2#4 ones 1-15', b4.slice(1).reduce((a,b)=>a+b), 9);
eq('P2#4 bit0 shown', b4[0], 1);
const enc = h.encode(P('00110001110'));
eq('P2#5 encode', h.formatBlock(enc), '0010 1011 1000 1110');
eq('P2#5 parity', [enc[1],enc[2],enc[4],enc[8],enc[0]], [0,1,1,1,0]);
eq('P2#5 ones 1-15', enc.slice(1).reduce((a,b)=>a+b), 8);
const b26 = P('1111 0001 1010 0010');
eq('P2#6 counts', h.questionResults(b26).map(q=>q.count), [3,5,2,3]);
eq('P2#6 ones', b26.reduce((a,b)=>a+b), 8);
eq('P2#6 diag', h.diagnose(b26).type, 'double');
// Part 3
eq('bin', [h.toBinary(6), h.toBinary(10), h.toBinary(13), parseInt('1010',2)], ['0110','1010','1101',10]);
eq('H', h.H.map(r=>r.join('')), ['0000000011111111','0000111100001111','0011001100110011','0101010101010101']);
eq('col10', h.H.map(r=>r[10]).join(''), '1010');
eq('col13', h.H.map(r=>r[13]).join(''), '1101');
eq('P3#3', [h.hv(b6).raw, h.hv(b6).mod, h.hv(b6).value], [[5,6,5,2],[1,0,1,0],10]);
const b34 = P('1111 0011 1010 0010');
eq('P3#4', [h.hv(b34).raw, h.hv(b34).mod, h.hv(b34).value, b34[13]], [[3,3,6,3],[1,1,0,1],13,0]);
eq('P3#4 diag', h.diagnose(b34).type, 'single');
eq('P3#5', [h.hv(enc).mod, h.diagnose(enc).type], [[0,0,0,0],'none']);
// slide 19 block
const s19 = P('0011 1010 0010 1001');
eq('slide19', [h.diagnose(s19).type, h.diagnose(s19).position], ['single',10]);
// Going further: 3 errors never fixed correctly
let bad3 = 0, tot3 = 0;
const valid = h.encode(P('10110011010'));
for (let a=0;a<16;a++) for (let b=a+1;b<16;b++) for (let c=b+1;c<16;c++) {
  const r = h.correct(h.flip(valid,[a,b,c])); tot3++;
  const wrong = r.fixed.reduce((n,x,k)=>n+(x!==valid[k]?1:0),0);
  if (r.type!=='single' || [a,b,c].includes(r.position) || wrong!==4) bad3++;
}
eq('3 errors -> always single, never one of them, 4 wrong', bad3, 0);
// 2 errors: XOR position, neither error
let bad2=0; for (let a=0;a<16;a++) for (let b=a+1;b<16;b++){ const d=h.diagnose(h.flip(valid,[a,b])); if (d.type!=='double'||d.syndrome!==(a^b)) bad2++; }
eq('2 errors double, syndrome xor', bad2, 0);
eq('2^11', 2**11, 2048);
eq('overheads', [16,64,256,1024].map(n=>{const x=Math.log2(n)+1; return [x, (x/n*100).toFixed(2)]}), [[5,'31.25'],[7,'10.94'],[9,'3.52'],[11,'1.07']]);
console.log(fails ? `${fails} FAILURES` : 'ALL OK');
