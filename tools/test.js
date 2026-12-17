// Regeltester för spelmotorn: node tools/test.js
const E = require('../src/engine.js');
const assert = require('assert');
const [U, R, D, L, SHOOT, WAIT] = [0, 1, 2, 3, 4, 5];

function play(map, actions) {
  const { L: lv, s } = E.parseLevel({ name: 'test', map });
  let cur = s;
  for (const a of actions) cur = E.step(lv, cur, a).s;
  return cur;
}
const skull = s => s.mons.find(m => m.type === 'skull');
let n = 0;
function test(name, fn) { fn(); n++; console.log('ok  ' + name); }

// En korridor: start, ett hjärta och en sovande skalle längre bort.
const CORRIDOR = [
  '##########',
  '#PH...K..#',
  '##########',
];

test('skallen vaknar vid sista hjärtat och markerar sitt första steg', () => {
  const s = play(CORRIDOR, [R]);
  assert.strictEqual(skull(s).st, 'on');
  assert.deepStrictEqual([skull(s).x, skull(s).y], [6, 1], 'rör sig inte samma drag som den vaknar');
  assert.strictEqual(skull(s).p, L);
  assert.strictEqual(skull(s).a, 0);
});

test('två rutor ifrån och ett steg fram: skallen stannar, du dör inte', () => {
  // Efter R, R står spelaren på 3,1 och skallen på 5,1 med målrutan 4,1.
  let s = play(CORRIDOR, [R, R]);
  assert.deepStrictEqual([skull(s).x, skull(s).y, skull(s).p, skull(s).a], [5, 1, L, 0]);
  s = play(CORRIDOR, [R, R, R]); // kliv in i skallens väg
  assert.strictEqual(s.dead, null);
  assert.deepStrictEqual([skull(s).x, skull(s).y], [5, 1], 'skallen stannar');
  assert.strictEqual(skull(s).a, 1, 'nu siktar den på din ruta');
});

test('står du kvar på en ruta som skallen siktar på blir du tagen', () => {
  assert.strictEqual(play(CORRIDOR, [R, R, R, WAIT]).dead, 'skull');
});

test('flyttar du dig undan följer skallen efter utan att ta dig', () => {
  const s = play(CORRIDOR, [R, R, R, L, L]);
  assert.strictEqual(s.dead, null);
  assert.deepStrictEqual([skull(s).x, skull(s).y], [3, 1]);
});

test('ett skott gör skallen till ett ägg innan den hinner anfalla', () => {
  const MAP = ['#######', '#.S..K#', '#P#####', '#######'];
  // Upp ger skott, sedan vänd höger i korridoren och skjut.
  const s = play(MAP, [U, R, R, SHOOT]);
  assert.strictEqual(s.dead, null);
  assert.strictEqual(skull(s).st, 'egg');
});

test('ett block i skallens väg stoppar den', () => {
  const MAP = ['#########', '#PHB..K.#', '#########'];
  const s = play(MAP, [R, WAIT, WAIT, WAIT, WAIT]);
  assert.strictEqual(s.dead, null);
  assert.deepStrictEqual([skull(s).x, skull(s).y], [4, 1], 'skallen står still mot blocket');
});

console.log(n + ' tester gick igenom');
