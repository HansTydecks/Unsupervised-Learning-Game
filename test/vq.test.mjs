// Kleine Tests ohne Abhängigkeiten: node test/vq.test.mjs
import assert from 'node:assert/strict';
import {
  vqStep,
  runVQ,
  meanDistance,
  nearestIndex,
  generateRound,
  kMeans,
  starRating,
  MODES,
  fmt,
} from '../src/model.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    throw err;
  }
}

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('VQ-Schritt: nächstes Nest rückt genau die Hälfte des Weges', () => {
  const protos = [
    { x: 10, y: 10 },
    { x: 80, y: 80 },
    { x: 10, y: 90 },
  ];
  const tree = { x: 30, y: 20 };
  const s = vqStep(protos, tree);
  assert.equal(s.index, 0);
  close(s.to.x, 20);
  close(s.to.y, 15);
  // die anderen Nester bleiben stehen
  assert.deepEqual(s.protos[1], { x: 80, y: 80 });
  assert.deepEqual(s.protos[2], { x: 10, y: 90 });
  // Eingabe wird nicht verändert
  assert.deepEqual(protos[0], { x: 10, y: 10 });
  // Abstand halbiert sich
  close(Math.hypot(tree.x - s.to.x, tree.y - s.to.y), s.distance / 2);
});

test('VQ-Schritt: wählt das wirklich nächste Nest', () => {
  const protos = [
    { x: 0, y: 0 },
    { x: 50, y: 50 },
  ];
  assert.equal(nearestIndex({ x: 40, y: 45 }, protos), 1);
  const s = vqStep(protos, { x: 60, y: 50 });
  assert.equal(s.index, 1);
  assert.deepEqual(s.to, { x: 55, y: 50 });
});

test('runVQ: Zustände und Schritte passen zusammen', () => {
  const pts = [
    { x: 20, y: 20 },
    { x: 80, y: 80 },
    { x: 22, y: 18 },
  ];
  const start = [
    { x: 0, y: 0 },
    { x: 100, y: 100 },
  ];
  const { states, steps } = runVQ(pts, start);
  assert.equal(states.length, 4);
  assert.equal(steps.length, 3);
  assert.deepEqual(states[1][0], { x: 10, y: 10 });
  assert.deepEqual(states[2][1], { x: 90, y: 90 });
  assert.deepEqual(states[3][0], { x: 16, y: 14 });
  const two = runVQ(pts, start, { passes: 2 });
  assert.equal(two.steps.length, 6);
});

test('runVQ mit kleiner werdenden Schritten landet im Mittelwert (inkl. Start)', () => {
  const pts = [
    { x: 10, y: 0 },
    { x: 20, y: 0 },
    { x: 30, y: 0 },
  ];
  const { states } = runVQ(pts, [{ x: 0, y: 0 }], { rule: 'decreasing' });
  close(states.at(-1)[0].x, (0 + 10 + 20 + 30) / 4);
});

test('Bewertung: durchschnittlicher Weg zum nächsten Nest', () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 3, y: 4 },
    { x: 10, y: 0 },
  ];
  const protos = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
  ];
  // Abstände: 0, 5 (zu (0,0)), 0
  close(meanDistance(pts, protos), 5 / 3);
  close(meanDistance([], protos), 0);
});

test('Daten: gleicher Startwert => gleiche Karten', () => {
  for (const mode of Object.keys(MODES)) {
    const a = generateRound(mode, 4242);
    const b = generateRound(mode, 4242);
    assert.deepEqual(a, b);
    const expected = MODES[mode].groupSizes.reduce((x, y) => x + y, 0) + MODES[mode].outliers;
    assert.equal(a.points.length, expected);
    for (const p of a.points) {
      assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
    }
  }
  assert.notDeepEqual(generateRound('einfach', 1).points, generateRound('einfach', 2).points);
});

test('k-Means ist mindestens so gut wie die Gruppenmitten', () => {
  const r = generateRound('einfach', 77);
  const best = kMeans(r.points, r.k, 77);
  assert.ok(best.score <= meanDistance(r.points, r.centres) + 1e-9);
});

test('Sterne und Zahlenformat', () => {
  assert.equal(starRating(10, 10), 3);
  assert.equal(starRating(13, 10), 2);
  assert.equal(starRating(17, 10), 1);
  assert.equal(starRating(30, 10), 0);
  assert.equal(fmt(12.345), '12,3');
});

console.log(`\n${passed} Tests bestanden.`);
