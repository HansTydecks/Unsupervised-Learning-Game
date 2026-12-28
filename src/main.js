import './style.css';
import {
  generateRound,
  createRng,
  randomNests,
  runVQ,
  meanDistance,
  assign,
  kMeans,
  starRating,
  fmt,
  clamp,
  dist,
} from './model.js';
import {
  FAMILIES,
  MAP,
  toPx,
  fromPx,
  el,
  gridMarkup,
  nestMarkup,
  treeMarkup,
  monkeyBadge,
  treeBadge,
  starSvg,
} from './svg.js';

const $ = (s) => document.querySelector(s);
const copy = (arr) => arr.map((p) => ({ x: p.x, y: p.y }));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SCREENS = ['start', 'game', 'eval', 'explain'];
const MODE_LABEL = { einfach: 'Einfach', fortgeschritten: 'Fortgeschritten' };

const VARIANTS = {
  half: {
    label: 'Halber Weg (Standard)',
    rule: 'half',
    passes: 1,
    text: 'Das Nest, das dem Baum am nächsten ist, rückt <strong>die Hälfte des Weges</strong> auf ihn zu.',
  },
  decreasing: {
    label: 'Kleiner werdende Schritte (1, ½, ⅓ …)',
    rule: 'decreasing',
    passes: 1,
    text: 'Das nächste Nest rückt auf den Baum zu – beim ersten Baum springt es ganz hin, beim zweiten rückt es ½, dann ⅓ … des Weges. So landet es genau im <strong>Mittelwert</strong> seiner Bäume.',
  },
  twice: {
    label: 'Zwei Durchgänge (halber Weg)',
    rule: 'half',
    passes: 2,
    text: 'Wie beim Standard (halber Weg) – aber der Kartenstapel wird <strong>zweimal</strong> durchgespielt.',
  },
};

const state = {
  screen: 'start',
  modeId: 'einfach',
  round: null,
  nestRng: null,
  nests: [],
  start: null,
  final: null,
  card: -1,
  moved: false,
  best: null,
  playerScore: 0,
  evalTab: 'me',
  showCentres: false,
  showMine: false,
  variant: 'half',
  replay: null,
};

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */

function show(screen) {
  if (screen !== 'eval') stopPlaying();
  state.screen = screen;
  for (const s of SCREENS) $(`#screen-${s}`).hidden = s !== screen;
  const idx = SCREENS.indexOf(screen);
  document.querySelectorAll('.steps li').forEach((li) => {
    const i = SCREENS.indexOf(li.dataset.step);
    li.classList.toggle('active', i === idx);
    li.classList.toggle('done', i < idx);
    if (i === idx) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0 });
  $(`#screen-${screen} [tabindex="-1"]`)?.focus({ preventScroll: true });
}

function newSeed() {
  return 1 + Math.floor(Math.random() * 99999);
}

function readSeedInput() {
  const v = parseInt($('#seed-input').value, 10);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/* ------------------------------------------------------------------ */
/* Karten-Hilfen                                                       */
/* ------------------------------------------------------------------ */

function setupMap(svg, id) {
  svg.setAttribute('viewBox', `0 0 ${MAP.width} ${MAP.height}`);
  svg.innerHTML = `<g class="grid-layer">${gridMarkup(id)}</g>`;
}

function toWorld(svg, e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  return fromPx(p.x, p.y);
}

function placeAt(node, world) {
  const p = toPx(world);
  node.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
  node._pos = { x: world.x, y: world.y };
}

function makeNest(layer, i, { interactive = false, label = true } = {}) {
  const g = el('g', { class: 'nest', 'data-i': i }, layer);
  g.innerHTML = nestMarkup(FAMILIES[i], { label });
  if (interactive) {
    g.classList.add('draggable');
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    attachDrag(g, i);
  } else {
    g.setAttribute('aria-hidden', 'true');
  }
  return g;
}

function arrowMarkup(a, b, color, width = 4, gap = 0) {
  const A = toPx(a);
  const B0 = toPx(b);
  const len0 = Math.hypot(B0.x - A.x, B0.y - A.y);
  if (len0 - gap < 10) return '';
  const ux = (B0.x - A.x) / len0;
  const uy = (B0.y - A.y) / len0;
  const B = { x: B0.x - ux * gap, y: B0.y - uy * gap };
  const len = len0 - gap;
  const head = Math.min(14, len * 0.6);
  const bx = B.x - ux * head;
  const by = B.y - uy * head;
  const px = -uy * head * 0.55;
  const py = ux * head * 0.55;
  return `<line x1="${A.x}" y1="${A.y}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>
    <polygon points="${B.x},${B.y} ${bx + px},${by + py} ${bx - px},${by - py}" fill="${color}" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`;
}

/* ------------------------------------------------------------------ */
/* Startbildschirm                                                     */
/* ------------------------------------------------------------------ */

function initStart() {
  $('#brand-icon').innerHTML = monkeyBadge(FAMILIES[0], 34);
  document.querySelectorAll('.mode-faces').forEach((span) => {
    const n = Number(span.dataset.faces);
    span.innerHTML = FAMILIES.slice(0, n)
      .map((f) => monkeyBadge(f, 46))
      .join('');
  });

  // Titelbild: kleine Waldszene
  const trees = [
    [42, 70, 1.5], [70, 52, 1.3], [96, 78, 1.45],
    [212, 46, 1.35], [246, 70, 1.5], [228, 104, 1.25],
    [130, 150, 1.4], [164, 168, 1.3], [118, 182, 1.2],
  ];
  const nests = [
    [70, 96, 0], [224, 140, 1], [196, 118, 2],
  ];
  $('#hero-art').innerHTML = `<svg viewBox="0 0 300 220" role="presentation">
    <ellipse cx="150" cy="128" rx="146" ry="92" fill="#e4f2d5"/>
    <ellipse cx="150" cy="128" rx="120" ry="70" fill="#d3e9bd" opacity=".6"/>
    ${trees.map(([x, y, s]) => `<g transform="translate(${x} ${y})">${treeMarkup(s)}</g>`).join('')}
    ${nests.map(([x, y, i]) => `<g transform="translate(${x} ${y}) scale(1.05)">${nestMarkup(FAMILIES[i], { label: false })}</g>`).join('')}
  </svg>`;

  document.querySelectorAll('.mode-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const seed = readSeedInput() ?? newSeed();
      startGame(btn.dataset.mode, seed);
    });
  });

  const params = new URLSearchParams(location.search);
  const s = parseInt(params.get('stapel'), 10);
  if (Number.isFinite(s) && s > 0) {
    $('#seed-input').value = String(s);
    $('.teacher').open = true;
  }

  $('#brand').addEventListener('click', () => show('start'));
  $('#again-btn').addEventListener('click', () => {
    $('#seed-input').value = '';
    startGame(state.modeId, newSeed());
  });
  $('#mode-btn').addEventListener('click', () => show('start'));
}

/* ------------------------------------------------------------------ */
/* Spiel                                                               */
/* ------------------------------------------------------------------ */

let gameMap = null;

function startGame(modeId, seed) {
  stopPlaying();
  state.modeId = modeId;
  state.round = generateRound(modeId, seed);
  state.nestRng = createRng((seed * 7919 + 13) >>> 0);
  state.nests = randomNests(state.round.k, state.nestRng);
  state.start = null;
  state.final = null;
  state.card = -1;
  state.best = kMeans(state.round.points, state.round.k, seed);
  state.evalTab = 'me';
  state.showCentres = false;
  state.showMine = false;
  state.variant = 'half';
  state.replay = null;
  buildGameMap();
  renderGamePanel();
  show('game');
}

function buildGameMap() {
  const svg = $('#game-map');
  setupMap(svg, 'game');
  const treeLayer = el('g', { class: 'trees' }, svg);
  const nestLayer = el('g', { class: 'nests' }, svg);
  gameMap = { svg, treeLayer, nestLayer, tree: null, nodes: [] };
  gameMap.nodes = state.nests.map((_, i) => makeNest(nestLayer, i, { interactive: true }));
  positionGameNests();
}

function positionGameNests() {
  gameMap.nodes.forEach((g, i) => {
    const n = state.nests[i];
    placeAt(g, n);
    g.setAttribute(
      'aria-label',
      `Nest von Familie ${FAMILIES[i].name} bei x ${Math.round(n.x)}, y ${Math.round(n.y)}. Mit Pfeiltasten verschieben.`,
    );
  });
}

function setNest(i, x, y) {
  state.nests[i] = { x: clamp(x, 0, 100), y: clamp(y, 0, 100) };
  placeAt(gameMap.nodes[i], state.nests[i]);
}

function onNestMoved(i) {
  state.moved = true;
  const n = state.nests[i];
  gameMap.nodes[i].setAttribute(
    'aria-label',
    `Nest von Familie ${FAMILIES[i].name} bei x ${Math.round(n.x)}, y ${Math.round(n.y)}. Mit Pfeiltasten verschieben.`,
  );
}

function attachDrag(g, i) {
  g.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    const svg = gameMap.svg;
    g.classList.add('dragging');
    try {
      g.setPointerCapture(e.pointerId);
    } catch {
      /* ignorieren */
    }
    const start = toWorld(svg, e);
    const off = { x: state.nests[i].x - start.x, y: state.nests[i].y - start.y };
    const move = (ev) => {
      const p = toWorld(svg, ev);
      setNest(i, p.x + off.x, p.y + off.y);
    };
    const up = () => {
      g.classList.remove('dragging');
      g.removeEventListener('pointermove', move);
      g.removeEventListener('pointerup', up);
      g.removeEventListener('pointercancel', up);
      state.nests[i] = { x: Math.round(state.nests[i].x), y: Math.round(state.nests[i].y) };
      placeAt(g, state.nests[i]);
      onNestMoved(i);
    };
    g.addEventListener('pointermove', move);
    g.addEventListener('pointerup', up);
    g.addEventListener('pointercancel', up);
  });
  g.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 10 : 2;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!d) return;
    e.preventDefault();
    setNest(i, state.nests[i].x + d[0], state.nests[i].y + d[1]);
    onNestMoved(i);
  });
}

function showTree() {
  const p = state.round.points[state.card];
  const g = el('g', { class: 'tree-wrap' }, gameMap.treeLayer);
  placeAt(g, p);
  g.innerHTML = `<g class="tree-body"><g class="tree-pop"><circle class="pulse" r="30"/>${treeMarkup(1.35)}</g></g>`;
  gameMap.tree = g;
}

function hideTree() {
  const g = gameMap.tree;
  if (!g) return;
  gameMap.tree = null;
  g.classList.add('gone');
  setTimeout(() => g.remove(), reduceMotion ? 0 : 450);
}

function familyChips(k) {
  return `<ul class="family-list">${FAMILIES.slice(0, k)
    .map((f) => `<li>${monkeyBadge(f, 28)}<span>Familie ${f.name}</span></li>`)
    .join('')}</ul>`;
}

function renderGamePanel() {
  const panel = $('#game-panel');
  const { k, points } = state.round;
  const N = points.length;
  if (state.card < 0) {
    $('#game-title').textContent = 'Bereit?';
    panel.innerHTML = `
      <p>Die Nester der ${k} Affenfamilien stehen an <strong>zufälligen Stellen</strong> im Wald.
      Vor dem Start darfst du sie noch verschieben oder neu auswürfeln.</p>
      ${familyChips(k)}
      <div class="stack-info">${cardStack(N)}<span><strong>${N} Sichtungskarten</strong> liegen verdeckt bereit.</span></div>
      <div class="actions column">
        <button class="btn btn-primary btn-lg" id="first-btn" type="button">Erste Karte aufdecken</button>
        <button class="btn btn-ghost" id="reroll-btn" type="button">${diceIcon()} Zufällig neu setzen</button>
      </div>
      <p class="small">Denk dran: Jede Karte siehst du nur einmal. Notizen sind verboten!</p>`;
    $('#first-btn').addEventListener('click', () => {
      state.start = copy(state.nests);
      state.card = 0;
      state.moved = false;
      showTree();
      renderGamePanel();
      $('#next-btn')?.focus({ preventScroll: true });
      if (window.matchMedia('(max-width: 900px)').matches) {
        $('#screen-game .map-card').scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    });
    $('#reroll-btn').addEventListener('click', () => {
      state.nests = randomNests(k, state.nestRng);
      positionGameNests();
    });
    return;
  }

  const p = points[state.card];
  const last = state.card === N - 1;
  const left = N - state.card - 1;
  $('#game-title').textContent = 'Neue Sichtung!';
  panel.innerHTML = `
    <div class="counter">
      <span>Karte <strong>${state.card + 1}</strong> / ${N}</span>
      <div class="progress" aria-hidden="true"><i style="width:${((state.card + 1) / N) * 100}%"></i></div>
    </div>
    <div class="sighting" aria-label="Sichtungskarte ${state.card + 1}: Bananenbaum bei x ${p.x}, y ${p.y}">
      <div class="sighting-head">Sichtungskarte Nr. ${state.card + 1}</div>
      <div class="sighting-body">
        ${treeBadge(64)}
        <div class="coords">
          <div><span>x</span><b>${p.x}</b></div>
          <div><span>y</span><b>${p.y}</b></div>
        </div>
      </div>
      <p class="sighting-text">„Hier steht ein Bananenbaum!“</p>
    </div>
    <p class="hint">Verschiebe ein Nest, wenn du möchtest – dann ist die Karte wieder weg.</p>
    <div class="actions column">
      <button class="btn btn-primary btn-lg" id="next-btn" type="button">${last ? 'Fertig – zur Auswertung' : 'Nächste Karte'}</button>
    </div>
    <div class="stack-info small-stack">${cardStack(left)}<span>${left === 0 ? 'Das war die letzte Karte.' : `Noch ${left} verdeckte Karte${left === 1 ? '' : 'n'}`}</span></div>
    ${familyChips(k)}
    <div class="mobile-bar">
      <span class="mb-card">Karte ${state.card + 1}/${N}</span>
      <span class="mb-coords">x&nbsp;<b>${p.x}</b> · y&nbsp;<b>${p.y}</b></span>
      <button class="btn btn-primary" id="next-btn-mobile" type="button">${last ? 'Auswertung' : 'Weiter'}</button>
    </div>`;
  $('#next-btn').addEventListener('click', nextCard);
  $('#next-btn-mobile').addEventListener('click', nextCard);
}

function cardStack(n) {
  const shown = Math.min(4, Math.max(n, 0));
  let s = '';
  for (let i = 0; i < shown; i++) s += `<i style="transform:translate(${i * 3}px, ${-i * 3}px) rotate(${(i % 2 ? 1 : -1) * 3}deg)"></i>`;
  return `<span class="card-stack ${n === 0 ? 'empty' : ''}" aria-hidden="true">${s}</span>`;
}

function diceIcon() {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.5" cy="8.5" r="1.6" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.6" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.6" fill="currentColor"/></svg>`;
}

function nextCard() {
  hideTree();
  const N = state.round.points.length;
  if (state.card >= N - 1) {
    finishGame();
    return;
  }
  state.card++;
  state.moved = false;
  showTree();
  renderGamePanel();
  $('#next-btn')?.focus({ preventScroll: true });
}

/* ------------------------------------------------------------------ */
/* Auswertung + Computer-Wiederholung                                  */
/* ------------------------------------------------------------------ */

let evalMap = null;

function finishGame() {
  state.final = copy(state.nests);
  state.playerScore = meanDistance(state.round.points, state.final);
  state.evalTab = 'me';
  resetReplay();
  buildEvalMap();
  renderEval();
  show('eval');
}

function resetReplay() {
  stopPlaying();
  const v = VARIANTS[state.variant];
  state.replay = {
    run: runVQ(state.round.points, state.start, { rule: v.rule, passes: v.passes }),
    step: 0,
    seenEnd: false,
    timer: null,
  };
  state.replay.score = meanDistance(state.round.points, state.replay.run.states.at(-1));
}

function buildEvalMap() {
  const svg = $('#eval-map');
  setupMap(svg, 'eval');
  const layer = (c) => el('g', { class: c }, svg);
  evalMap = {
    svg,
    lines: layer('lines'),
    dots: layer('dots'),
    trees: layer('trees'),
    mine: layer('mine'),
    guides: layer('guides'),
    centres: layer('centres'),
    nests: layer('nests'),
    nodes: [],
    anim: null,
  };
  evalMap.nodes = state.final.map((_, i) => makeNest(evalMap.nests, i));
  evalMap.nodes.forEach((g, i) => placeAt(g, state.final[i]));
}

function drawAssignment(protos) {
  const { points } = state.round;
  const a = assign(points, protos);
  let lines = '';
  let trees = '';
  points.forEach((p, j) => {
    const f = FAMILIES[a[j]];
    const P = toPx(p);
    const Q = toPx(protos[a[j]]);
    lines += `<line x1="${P.x}" y1="${P.y}" x2="${Q.x}" y2="${Q.y}" stroke="${f.color}" stroke-width="2.2" stroke-opacity=".5" stroke-linecap="round"/>`;
    trees += `<g transform="translate(${P.x} ${P.y})"><g class="etree"><circle r="15" fill="${f.soft}" stroke="${f.color}" stroke-width="2.5"/>${treeMarkup(0.78)}</g></g>`;
  });
  evalMap.lines.innerHTML = lines;
  evalMap.trees.innerHTML = trees;
}

function renderEvalMap(animate = false) {
  const m = evalMap;
  m.lines.innerHTML = '';
  m.dots.innerHTML = '';
  m.trees.innerHTML = '';
  m.mine.innerHTML = '';
  m.guides.innerHTML = '';
  m.centres.innerHTML = '';
  let protos;

  if (state.evalTab === 'me') {
    protos = state.final;
    drawAssignment(protos);
  } else {
    const r = state.replay;
    const { steps, states } = r.run;
    protos = states[r.step];
    if (r.step === steps.length) {
      drawAssignment(protos);
    } else {
      const lastColour = new Map();
      for (let j = 0; j < r.step; j++) lastColour.set(steps[j].pointIndex, steps[j]);
      let dots = '';
      for (const st of lastColour.values()) {
        if (r.step > 0 && st === steps[r.step - 1]) continue;
        const P = toPx(st.point);
        dots += `<circle cx="${P.x}" cy="${P.y}" r="6.5" fill="${FAMILIES[st.index].color}" fill-opacity=".55" stroke="#fff" stroke-width="1.5"/>`;
      }
      m.dots.innerHTML = dots;
      if (r.step > 0) {
        const st = steps[r.step - 1];
        const f = FAMILIES[st.index];
        const A = toPx(st.from);
        const P = toPx(st.point);
        m.trees.innerHTML = `<g transform="translate(${P.x} ${P.y})"><circle r="20" fill="#fff8d6" stroke="#f5c518" stroke-width="3"/>${treeMarkup(1.1)}</g>`;
        const T = toPx(st.to);
        const L = Math.hypot(T.x - A.x, T.y - A.y) || 1;
        let nx = -(T.y - A.y) / L;
        let ny = (T.x - A.x) / L;
        if (ny > 0) {
          nx = -nx;
          ny = -ny;
        }
        const mx = (A.x + T.x) / 2 + nx * 26;
        const my = (A.y + T.y) / 2 + ny * 26;
        const showPill = L > 70;
        const frac = st.rate === 0.5 ? '½' : st.rate === 1 ? 'ganz' : `1/${Math.round(1 / st.rate)}`;
        m.trees.innerHTML += `
          <line x1="${A.x}" y1="${A.y}" x2="${P.x}" y2="${P.y}" stroke="${f.color}" stroke-width="2.5" stroke-dasharray="7 7" stroke-opacity=".8"/>
          <circle cx="${A.x}" cy="${A.y}" r="22" fill="#fff" fill-opacity=".55" stroke="${f.color}" stroke-width="3" stroke-dasharray="5 5"/>`;
        m.guides.innerHTML = `
          ${arrowMarkup(st.from, st.to, f.color, 5, 24)}
          ${
            showPill
              ? `<g transform="translate(${mx} ${my})" class="frac-pill">
            <rect x="-17" y="-13" width="34" height="26" rx="13" fill="#fff" stroke="${f.color}" stroke-width="2.5"/>
            <text y="6" text-anchor="middle" fill="${f.color}">${frac}</text>
          </g>`
              : ''
          }`;
      }
    }
    if (state.showMine) {
      m.mine.innerHTML = state.final
        .map((n, i) => {
          const P = toPx(n);
          return `<g transform="translate(${P.x} ${P.y})" opacity=".42">${nestMarkup(FAMILIES[i], { label: false })}</g>`;
        })
        .join('');
    }
  }

  if (state.showCentres) {
    m.centres.innerHTML = state.best.centres
      .map((c) => {
        const P = toPx(c);
        return `<g transform="translate(${P.x} ${P.y})">
          <circle r="13" fill="none" stroke="#1f2d16" stroke-width="2.5" stroke-dasharray="4 4"/>
          <path d="M-8 0 H8 M0 -8 V8" stroke="#1f2d16" stroke-width="3" stroke-linecap="round"/>
        </g>`;
      })
      .join('');
  }

  moveEvalNests(protos, animate);
}

function moveEvalNests(protos, animate) {
  const m = evalMap;
  if (m.anim) cancelAnimationFrame(m.anim);
  const from = m.nodes.map((g) => g._pos ?? protos[0]);
  if (!animate || reduceMotion) {
    m.nodes.forEach((g, i) => placeAt(g, protos[i]));
    return;
  }
  const t0 = performance.now();
  const dur = 420;
  const tick = (t) => {
    const u = Math.min(1, (t - t0) / dur);
    const e = 1 - (1 - u) ** 3;
    m.nodes.forEach((g, i) => {
      placeAt(g, { x: from[i].x + (protos[i].x - from[i].x) * e, y: from[i].y + (protos[i].y - from[i].y) * e });
    });
    m.anim = u < 1 ? requestAnimationFrame(tick) : null;
  };
  m.anim = requestAnimationFrame(tick);
}

function verdict(stars) {
  return [
    'Da geht noch was! Teilen sich vielleicht zwei Familien eine Gruppe?',
    'Nicht schlecht – aber manche Affen haben einen weiten Weg zum Frühstück.',
    'Gut gemacht! Mit ein paar Verschiebungen wäre noch mehr drin.',
    'Klasse! Deine Nester liegen fast so gut, wie es überhaupt geht.',
  ][stars];
}

function barsMarkup() {
  const r = state.replay;
  const rows = [
    { key: 'me', label: 'Du', value: state.playerScore, cls: 'bar-me' },
    {
      key: 'pc',
      label: state.variant === 'half' ? 'Computer' : 'Computer (Variante)',
      value: r.seenEnd ? r.score : null,
      cls: 'bar-pc',
    },
    { key: 'best', label: 'Sehr gut (k-Means)', value: state.best.score, cls: 'bar-best' },
  ];
  const max = Math.max(...rows.filter((x) => x.value != null).map((x) => x.value)) * 1.08;
  return `<div class="bars" role="table" aria-label="Vergleich: durchschnittlicher Weg vom Baum zum Nest">
    ${rows
      .map(
        (x) => `<div class="bar-row" role="row">
        <span class="bar-label" role="rowheader">${x.label}</span>
        <span class="bar-track" role="cell">${
          x.value == null
            ? `<span class="bar-unknown">erst abspielen</span>`
            : `<i class="${x.cls}" style="width:${Math.max(4, (x.value / max) * 100)}%"></i>`
        }</span>
        <span class="bar-value" role="cell">${x.value == null ? '?' : `${fmt(x.value)}&nbsp;m`}</span>
      </div>`,
      )
      .join('')}
    <p class="bars-note">Ø Weg vom Baum zum nächsten Nest – <strong>kürzer ist besser</strong>.</p>
  </div>`;
}

function switchMarkup(id, label, checked) {
  return `<label class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}/><span class="track" aria-hidden="true"></span><span>${label}</span></label>`;
}

function renderLegend() {
  const k = state.round.k;
  let s = FAMILIES.slice(0, k)
    .map((f) => `<span class="lg"><i class="dot" style="background:${f.color}"></i>${f.name}</span>`)
    .join('');
  if (state.showCentres) s += `<span class="lg"><i class="cross"></i>sehr gute Neststelle (k-Means)</span>`;
  if (state.evalTab === 'pc') {
    const r = state.replay;
    if (r.step < r.run.steps.length) {
      s += `<span class="lg"><i class="dash"></i>Weg zum Baum</span><span class="lg"><i class="arrow"></i>Schritt des Nests</span>`;
      if (r.step > 1) s += `<span class="lg"><i class="dot small"></i>schon verarbeitete Bäume</span>`;
    } else {
      s += `<span class="lg"><i class="line"></i>Baum gehört zum nächsten Nest</span>`;
    }
    if (state.showMine) s += `<span class="lg"><i class="ghost"></i>deine Nester</span>`;
  } else {
    s += `<span class="lg"><i class="line"></i>Baum gehört zum nächsten Nest</span>`;
  }
  $('#eval-legend').innerHTML = s;
}

function renderEval() {
  $('#tab-me').setAttribute('aria-selected', String(state.evalTab === 'me'));
  $('#tab-pc').setAttribute('aria-selected', String(state.evalTab === 'pc'));
  const panel = $('#eval-panel');
  const seedLine = `<p class="seed-info">Kartenstapel Nr. ${state.round.seed} · ${MODE_LABEL[state.modeId]}</p>`;

  if (state.evalTab === 'me') {
    $('#eval-title').textContent = 'Auswertung';
    const stars = starRating(state.playerScore, state.best.score);
    panel.innerHTML = `
      <div class="score-card">
        <div class="stars" aria-label="${stars} von 3 Sternen">${[0, 1, 2].map((i) => starSvg(i < stars)).join('')}</div>
        <p class="verdict">${verdict(stars)}</p>
      </div>
      <p>Jetzt siehst du alle Bäume. Jeder ist in der Farbe des Nests eingefärbt, das ihm <strong>am nächsten</strong> liegt.</p>
      <div id="bars-slot">${barsMarkup()}</div>
      <div class="toggles">${switchMarkup('chk-centres', 'Sehr gute Neststellen zeigen', state.showCentres)}</div>
      <div class="actions column">
        <button class="btn btn-primary btn-lg" id="to-pc" type="button">Wie hätte der Computer es gemacht?</button>
        <button class="btn btn-ghost" id="to-explain" type="button">Weiter: Was steckt dahinter?</button>
      </div>
      ${seedLine}`;
    $('#to-pc').addEventListener('click', () => setTab('pc'));
  } else {
    $('#eval-title').textContent = 'Der Computer spielt';
    const v = VARIANTS[state.variant];
    panel.innerHTML = `
      <p class="rule"><strong>Regel:</strong> ${v.text}</p>
      <p class="small">Gleiche Karten, gleiche Reihenfolge, gleiche Startpositionen wie bei dir.</p>
      <div class="step-box">
        <div class="counter"><span id="pc-counter"></span><div class="progress" aria-hidden="true"><i id="pc-progress"></i></div></div>
        <p class="step-text" id="pc-text" aria-live="polite"></p>
      </div>
      <div class="controls">
        <button class="btn btn-ghost btn-sq" id="pc-back" type="button" aria-label="Einen Schritt zurück">${icon('back')}<span>Zurück</span></button>
        <button class="btn btn-primary" id="pc-play" type="button"></button>
        <button class="btn btn-ghost btn-sq" id="pc-step" type="button" aria-label="Ein Schritt vor">${icon('step')}<span>Schritt</span></button>
      </div>
      <div class="controls-mini">
        <button class="link-btn" id="pc-reset" type="button">Von vorn</button>
        <button class="link-btn" id="pc-end" type="button">Zum Ende springen</button>
      </div>
      <div id="bars-slot">${barsMarkup()}</div>
      <div class="toggles">
        ${switchMarkup('chk-mine', 'Meine Nester einblenden', state.showMine)}
        ${switchMarkup('chk-centres', 'Sehr gute Neststellen zeigen', state.showCentres)}
      </div>
      <label class="variant">Variante ausprobieren
        <select id="variant-select">${Object.entries(VARIANTS)
          .map(([key, x]) => `<option value="${key}" ${key === state.variant ? 'selected' : ''}>${x.label}</option>`)
          .join('')}</select>
      </label>
      <div class="actions column">
        <button class="btn btn-primary btn-lg" id="to-explain" type="button">Weiter: Was steckt dahinter?</button>
        <button class="btn btn-ghost" id="to-me" type="button">Zurück zu deinem Ergebnis</button>
      </div>
      ${seedLine}`;
    $('#pc-back').addEventListener('click', () => {
      stopPlaying();
      goStep(state.replay.step - 1);
    });
    $('#pc-step').addEventListener('click', () => {
      stopPlaying();
      goStep(state.replay.step + 1);
    });
    $('#pc-play').addEventListener('click', togglePlay);
    $('#pc-reset').addEventListener('click', () => {
      stopPlaying();
      goStep(0);
    });
    $('#pc-end').addEventListener('click', () => {
      stopPlaying();
      goStep(state.replay.run.steps.length);
    });
    $('#chk-mine').addEventListener('change', (e) => {
      state.showMine = e.target.checked;
      renderEvalMap();
      renderLegend();
    });
    $('#variant-select').addEventListener('change', (e) => {
      state.variant = e.target.value;
      resetReplay();
      renderEval();
    });
    $('#to-me').addEventListener('click', () => setTab('me'));
    updateReplayUI();
  }

  $('#chk-centres').addEventListener('change', (e) => {
    state.showCentres = e.target.checked;
    renderEvalMap();
    renderLegend();
  });
  $('#to-explain').addEventListener('click', () => show('explain'));
  renderEvalMap();
  renderLegend();
}

function icon(name) {
  const paths = {
    back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    step: '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    pause: '<path d="M8 5.5v13M16 5.5v13" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>',
  };
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}

function setTab(tab) {
  stopPlaying();
  state.evalTab = tab;
  renderEval();
}

function fractionWord(rate) {
  const n = Math.round(1 / rate);
  const words = { 2: 'die Hälfte', 3: 'ein Drittel', 4: 'ein Viertel', 5: 'ein Fünftel', 6: 'ein Sechstel', 7: 'ein Siebtel', 8: 'ein Achtel' };
  return words[n] ?? `1/${n}`;
}

function updateReplayUI() {
  const r = state.replay;
  const total = r.run.steps.length;
  const N = state.round.points.length;
  const passes = VARIANTS[state.variant].passes;
  $('#pc-counter').innerHTML = `Schritt <strong>${r.step}</strong> / ${total}`;
  $('#pc-progress').style.width = `${(r.step / total) * 100}%`;
  let text;
  if (r.step === 0) {
    text = 'Start: Die Nester stehen dort, wo deine Nester vor der ersten Karte standen. Drücke „Schritt“ oder „Abspielen“.';
  } else if (r.step === total) {
    text = `<strong>Fertig!</strong> Alle Karten sind verbraucht. Ø Weg vom Baum zum Nest: <strong>${fmt(r.score)}&nbsp;m</strong> (du: ${fmt(state.playerScore)}&nbsp;m).`;
  } else {
    const st = r.run.steps[r.step - 1];
    const f = FAMILIES[st.index];
    const cardNo = st.pointIndex + 1;
    const passTxt = passes > 1 ? `Durchgang ${st.pass + 1}, ` : '';
    text = `${passTxt}Karte ${cardNo} von ${N}: Baum bei (${st.point.x}&nbsp;|&nbsp;${st.point.y}). Am nächsten ist <span class="fam" style="--c:${f.color}">${f.name}</span> – ${fmt(st.distance)}&nbsp;m entfernt. ${f.name} rückt ${st.rate === 1 ? 'den ganzen Weg' : fractionWord(st.rate) + ' des Weges'}: ${fmt(st.distance * st.rate)}&nbsp;m.`;
  }
  $('#pc-text').innerHTML = text;
  $('#pc-back').disabled = r.step === 0;
  $('#pc-step').disabled = r.step === total;
  const playing = !!r.timer;
  $('#pc-play').innerHTML = playing
    ? `${icon('pause')}<span>Pause</span>`
    : `${icon('play')}<span>${r.step === total ? 'Nochmal' : 'Abspielen'}</span>`;
  $('#pc-play').setAttribute('aria-pressed', String(playing));
}

function goStep(s) {
  const r = state.replay;
  const total = r.run.steps.length;
  const next = clamp(s, 0, total);
  const animate = Math.abs(next - r.step) === 1;
  r.step = next;
  if (next === total && !r.seenEnd) {
    r.seenEnd = true;
    $('#bars-slot').innerHTML = barsMarkup();
  }
  renderEvalMap(animate);
  renderLegend();
  updateReplayUI();
}

function togglePlay() {
  const r = state.replay;
  if (r.timer) {
    stopPlaying();
    updateReplayUI();
    return;
  }
  if (r.step === r.run.steps.length) goStep(0);
  r.timer = setInterval(
    () => {
      if (r.step >= r.run.steps.length) {
        stopPlaying();
        updateReplayUI();
        return;
      }
      goStep(r.step + 1);
    },
    reduceMotion ? 1200 : 850,
  );
  updateReplayUI();
}

function stopPlaying() {
  const r = state.replay;
  if (r?.timer) {
    clearInterval(r.timer);
    r.timer = null;
  }
}

/* ------------------------------------------------------------------ */
/* Erklärung: Skizze zum VQ-Schritt                                    */
/* ------------------------------------------------------------------ */

function drawAlgoFigure() {
  const svg = $('#algo-svg');
  const tree = { x: 262, y: 54 };
  const from = { x: 62, y: 160 };
  const to = { x: (tree.x + from.x) / 2, y: (tree.y + from.y) / 2 };
  const f = FAMILIES[1];
  const other = { x: 262, y: 158 };
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  const hx = to.x - Math.cos(ang) * 13;
  const hy = to.y - Math.sin(ang) * 13;
  const px = -Math.sin(ang) * 7;
  const py = Math.cos(ang) * 7;
  svg.innerHTML = `
    <rect x="2" y="2" width="316" height="218" rx="18" fill="#f1f8e6" stroke="#cfe3bd" stroke-width="2"/>
    <line x1="${from.x}" y1="${from.y}" x2="${tree.x}" y2="${tree.y}" stroke="${f.color}" stroke-width="2.5" stroke-dasharray="7 7" opacity=".7"/>
    <line x1="${from.x}" y1="${from.y}" x2="${hx}" y2="${hy}" stroke="${f.color}" stroke-width="5" stroke-linecap="round"/>
    <polygon points="${to.x},${to.y} ${hx + px},${hy + py} ${hx - px},${hy - py}" fill="${f.color}"/>
    <line x1="${other.x}" y1="${other.y}" x2="${tree.x}" y2="${tree.y}" stroke="#868e96" stroke-width="2" stroke-dasharray="3 6"/>
    <g transform="translate(${tree.x} ${tree.y})"><circle r="21" fill="#fff8d6" stroke="#f5c518" stroke-width="3"/>${treeMarkup(1.15)}</g>
    <g transform="translate(${from.x} ${from.y})" opacity=".4">${nestMarkup(f, { label: false })}</g>
    <g transform="translate(${to.x} ${to.y})">${nestMarkup(f, { label: false })}</g>
    <g transform="translate(${other.x} ${other.y}) scale(.85)">${nestMarkup(FAMILIES[0], { label: false })}</g>
    <text class="fig-label" x="${tree.x}" y="${tree.y + 38}" text-anchor="middle">Baum</text>
    <text class="fig-label" x="${from.x}" y="${from.y + 40}" text-anchor="middle">vorher</text>
    <text class="fig-label strong" x="${to.x - 4}" y="${to.y + 42}" text-anchor="middle">nachher</text>
    <text class="fig-half" x="${(from.x + to.x) / 2 - 16}" y="${(from.y + to.y) / 2 - 10}" text-anchor="middle">½</text>
    <text class="fig-label muted" x="${other.x}" y="${other.y + 38}" text-anchor="middle">weiter weg</text>`;
}

/* ------------------------------------------------------------------ */

$('#tab-me').addEventListener('click', () => setTab('me'));
$('#tab-pc').addEventListener('click', () => setTab('pc'));
initStart();
drawAlgoFigure();
show('start');

// Für Tests/Debugging im Browser (keine Daten werden versendet)
window.__affen = { state, dist };
