// Reine Logik ohne DOM: Zufallszahlen, Daten, Vektorquantisierung, Bewertung.
// Wird vom Spiel und von den Tests (test/vq.test.mjs) benutzt.

export const SIZE = 100; // Die Karte reicht von 0 bis 100 in x- und y-Richtung.

/** Kleiner, schneller Pseudozufallsgenerator mit Startwert (seed). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed) {
  const next = mulberry32(seed);
  let spare = null;
  return {
    next,
    range: (a, b) => a + (b - a) * next(),
    gauss(mean = 0, sd = 1) {
      if (spare !== null) {
        const s = spare;
        spare = null;
        return mean + sd * s;
      }
      let u = 0;
      while (u === 0) u = next();
      const v = next();
      const r = Math.sqrt(-2 * Math.log(u));
      spare = r * Math.sin(2 * Math.PI * v);
      return mean + sd * r * Math.cos(2 * Math.PI * v);
    },
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
  };
}

export const MODES = {
  einfach: {
    id: 'einfach',
    label: 'Einfach',
    k: 3,
    groupSizes: [6, 6, 6],
    outliers: 0,
    sd: 5.5,
    centreMin: 20,
    centreMax: 80,
    minCentreDist: 42,
  },
  fortgeschritten: {
    id: 'fortgeschritten',
    label: 'Fortgeschritten',
    k: 4,
    groupSizes: [6, 6, 5, 4],
    outliers: 3,
    sd: 8.5,
    centreMin: 16,
    centreMax: 84,
    minCentreDist: 25,
  },
};

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Zieht k Punkte im Quadrat [lo, hi]², die mindestens minDist auseinanderliegen. */
export function spreadPoints(k, rng, lo, hi, minDist) {
  let d = minDist;
  for (;;) {
    for (let attempt = 0; attempt < 400; attempt++) {
      const pts = [];
      let tries = 0;
      while (pts.length < k && tries < 200) {
        tries++;
        const p = { x: rng.range(lo, hi), y: rng.range(lo, hi) };
        if (pts.every((q) => dist(p, q) >= d)) pts.push(p);
      }
      if (pts.length === k) return pts;
    }
    d *= 0.92; // Sicherheitsnetz: Abstand etwas lockern
  }
}

/**
 * Erzeugt eine Spielrunde: Baumgruppen (Gauß um Gruppenmitten) und Ausreißer,
 * in zufälliger Reihenfolge. Gleicher seed => exakt gleiche Karten.
 */
export function generateRound(modeId, seed) {
  const mode = MODES[modeId];
  const rng = createRng(seed);
  const centres = spreadPoints(mode.k, rng, mode.centreMin, mode.centreMax, mode.minCentreDist);
  const points = [];
  const seen = new Set();
  const push = (x, y, group) => {
    const p = { x: Math.round(clamp(x, 3, 97)), y: Math.round(clamp(y, 3, 97)), group };
    const key = `${p.x},${p.y}`;
    if (seen.has(key)) return false;
    seen.add(key);
    points.push(p);
    return true;
  };
  mode.groupSizes.forEach((n, g) => {
    let made = 0;
    let guard = 0;
    while (made < n && guard++ < 500) {
      if (push(rng.gauss(centres[g].x, mode.sd), rng.gauss(centres[g].y, mode.sd), g)) made++;
    }
  });
  let outliers = 0;
  let guard = 0;
  while (outliers < mode.outliers && guard++ < 2000) {
    const x = rng.range(6, 94);
    const y = rng.range(6, 94);
    const p = { x, y };
    if (centres.every((c) => dist(p, c) >= 2.6 * mode.sd) && push(x, y, -1)) outliers++;
  }
  rng.shuffle(points);
  return {
    seed,
    modeId,
    k: mode.k,
    centres: centres.map((c) => ({ x: c.x, y: c.y })),
    points,
  };
}

/** Zufällige Startpositionen der Nester (nicht zu dicht beieinander). */
export function randomNests(k, rng) {
  return spreadPoints(k, rng, 12, 88, 24).map((p) => ({
    x: Math.round(p.x),
    y: Math.round(p.y),
  }));
}

export function nearestIndex(p, protos) {
  let best = 0;
  let bestD = Infinity;
  protos.forEach((q, i) => {
    const d = dist(p, q);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/**
 * Ein Schritt der Vektorquantisierung: Das nächstgelegene Nest (Prototyp)
 * rückt um den Anteil `rate` (Standard: die Hälfte) auf den Punkt zu.
 * Gibt eine NEUE Liste zurück, die Eingabe bleibt unverändert.
 */
export function vqStep(protos, p, rate = 0.5) {
  const index = nearestIndex(p, protos);
  const from = { x: protos[index].x, y: protos[index].y };
  const to = { x: from.x + rate * (p.x - from.x), y: from.y + rate * (p.y - from.y) };
  const next = protos.map((q, j) => (j === index ? to : { x: q.x, y: q.y }));
  return { protos: next, index, from, to, distance: dist(from, p), rate };
}

/**
 * Spielt alle Karten nacheinander mit der VQ-Regel ab.
 * rule: 'half' (immer halber Weg) | 'decreasing' (1, ½, ⅓, … je Nest)
 * passes: Anzahl der Durchgänge durch den Kartenstapel.
 */
export function runVQ(points, start, { rule = 'half', passes = 1 } = {}) {
  let protos = start.map((c) => ({ x: c.x, y: c.y }));
  const counts = protos.map(() => 0); // 1. Baum: ganzer Weg, dann ½, ⅓, … → Mittelwert der Bäume
  const states = [protos];
  const steps = [];
  for (let pass = 0; pass < passes; pass++) {
    points.forEach((p, pointIndex) => {
      const i = nearestIndex(p, protos);
      const rate = rule === 'decreasing' ? 1 / (counts[i] + 1) : 0.5;
      const s = vqStep(protos, p, rate);
      counts[s.index]++;
      protos = s.protos;
      states.push(protos);
      steps.push({
        index: s.index,
        from: s.from,
        to: s.to,
        distance: s.distance,
        rate: s.rate,
        point: p,
        pointIndex,
        pass,
      });
    });
  }
  return { states, steps };
}

/** Bewertung: durchschnittlicher Weg von jedem Baum zu seinem nächsten Nest (kleiner = besser). */
export function meanDistance(points, protos) {
  if (!points.length || !protos.length) return 0;
  let sum = 0;
  for (const p of points) {
    let best = Infinity;
    for (const q of protos) best = Math.min(best, dist(p, q));
    sum += best;
  }
  return sum / points.length;
}

export function assign(points, protos) {
  return points.map((p) => nearestIndex(p, protos));
}

/** k-Means mit k-means++-Start und mehreren Neustarts – liefert sehr gute (meist optimale) Nester. */
export function kMeans(points, k, seed = 1, restarts = 30) {
  const rng = createRng(seed ^ 0x2545f491);
  let best = null;
  for (let r = 0; r < restarts; r++) {
    // k-means++ Initialisierung
    const centres = [{ ...points[Math.floor(rng.next() * points.length)] }];
    while (centres.length < k) {
      const d2 = points.map((p) => Math.min(...centres.map((c) => dist(p, c) ** 2)));
      const total = d2.reduce((a, b) => a + b, 0);
      let t = rng.next() * total;
      let idx = 0;
      while (idx < d2.length - 1 && t > d2[idx]) {
        t -= d2[idx];
        idx++;
      }
      centres.push({ x: points[idx].x, y: points[idx].y });
    }
    let protos = centres.map((c) => ({ x: c.x, y: c.y }));
    for (let it = 0; it < 100; it++) {
      const a = assign(points, protos);
      const next = protos.map((c, i) => {
        const mine = points.filter((_, j) => a[j] === i);
        if (!mine.length) return c;
        return {
          x: mine.reduce((s, p) => s + p.x, 0) / mine.length,
          y: mine.reduce((s, p) => s + p.y, 0) / mine.length,
        };
      });
      const moved = next.some((c, i) => dist(c, protos[i]) > 1e-9);
      protos = next;
      if (!moved) break;
    }
    const score = meanDistance(points, protos);
    if (!best || score < best.score) best = { centres: protos, score };
  }
  return best;
}

/** 0–3 Sterne, je nachdem wie nah das Ergebnis am Bestwert liegt. */
export function starRating(score, bestScore) {
  if (!(bestScore > 0)) return 3;
  const q = score / bestScore;
  if (q <= 1.15) return 3;
  if (q <= 1.4) return 2;
  if (q <= 1.8) return 1;
  return 0;
}

/** Zahl mit deutschem Dezimalkomma. */
export function fmt(n, digits = 1) {
  return Number(n).toFixed(digits).replace('.', ',');
}
