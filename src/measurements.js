import {
  getTerminalNames,
  getPlugConnections,
  sourcePhases,
  internalConnections,
  loadDefaults,
  validateTerminal,
} from "./simulator.js?v=14";

export const SUPPLY_VOLTAGE = 220; // fase–neutro
// Alimentación trifásica: tres fuentes de 220 V desfasadas 120° (tensión entre fases ≈ 381 V).
const PHASE_ANGLES = [0, (-2 * Math.PI) / 3, (2 * Math.PI) / 3];

function network(state, excludedWireId = null) {
  const parent = new Map();
  for (const device of state.devices) {
    for (const terminal of getTerminalNames(device.type)) {
      const ref = `${device.id}:${terminal}`;
      parent.set(ref, ref);
    }
  }
  function root(ref) {
    if (!parent.has(ref)) throw new RangeError(`Terminal desconocido: ${ref}`);
    let node = ref;
    while (parent.get(node) !== node) node = parent.get(node);
    return node;
  }
  function join(a, b) {
    const first = root(a);
    const second = root(b);
    if (first !== second) parent.set(first, second);
  }
  for (const wire of state.wires) {
    if (wire.id !== excludedWireId) join(wire.from, wire.to);
  }
  for (const [from, to] of getPlugConnections(state)) join(from, to);
  for (const device of state.devices) {
    for (const [a, b] of internalConnections(device)) {
      join(`${device.id}:${a}`, `${device.id}:${b}`);
    }
  }
  const resistors = state.devices.filter(({ type }) => loadDefaults[type]).map((device) => ({
    a: root(`${device.id}:phase`),
    b: root(`${device.id}:neutral`),
    resistance: SUPPLY_VOLTAGE ** 2 / device.powerW,
  })).filter(({ a, b }) => a !== b);
  return {
    root,
    resistors,
    phases: sourcePhases(state).map((ref) => root(ref)),
    phase: root(sourcePhases(state)[0]),
    neutral: root("source:neutral"),
  };
}

const isShorted = (model) =>
  model.phases.some((p) => p === model.neutral) || new Set(model.phases).size < model.phases.length;

function connectedNodes(model, extraLink = null) {
  const links = model.resistors.map(({ a, b }) => [a, b]);
  for (const p of model.phases) links.push([p, model.neutral]);
  if (extraLink) links.push(extraLink);
  const seen = new Set([model.neutral]);
  const queue = [model.neutral];
  while (queue.length) {
    const current = queue.shift();
    for (const [a, b] of links) {
      const next = a === current ? b : b === current ? a : null;
      if (next !== null && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

function solveLinear(matrix, values) {
  const n = values.length;
  const rows = matrix.map((row, i) => [...row, values[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    }
    if (Math.abs(rows[pivot][col]) < 1e-12) return null;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    const divisor = rows[col][col];
    for (let j = col; j <= n; j++) rows[col][j] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = rows[row][col];
      for (let j = col; j <= n; j++) rows[row][j] -= factor * rows[col][j];
    }
  }
  return rows.map((row) => row[n]);
}

function solveNetwork(model, series = null) {
  if (isShorted(model)) {
    return { error: "Cortocircuito ideal en la alimentación; medición no disponible." };
  }
  if (series && series[0] === series[1]) {
    return { error: "El cable tiene un camino paralelo ideal; la corriente es indeterminada." };
  }
  if (series && model.phases.some((p) =>
    (series[0] === p && series[1] === model.neutral) ||
    (series[1] === p && series[0] === model.neutral) ||
    (model.phases.some((q) => q !== p && ((series[0] === p && series[1] === q) || (series[0] === q && series[1] === p)))))) {
    return { error: "Conectar el amperímetro así produciría un cortocircuito. Medí en serie con una carga." };
  }
  const nodes = connectedNodes(model, series);
  if (series && !nodes.has(series[0])) return { nodes, current: 0 };
  const unknown = [...nodes].filter((node) => node !== model.neutral);
  const index = new Map(unknown.map((node, i) => [node, i]));
  const sources = model.phases.map((p, i) => [p, model.neutral, SUPPLY_VOLTAGE * Math.cos(PHASE_ANGLES[i]), SUPPLY_VOLTAGE * Math.sin(PHASE_ANGLES[i])]);
  if (series) sources.push([series[0], series[1], 0, 0]);
  const size = unknown.length + sources.length;
  const matrix = Array.from({ length: size }, () => Array(size).fill(0));
  const values = Array(size).fill(0);
  const valuesIm = Array(size).fill(0);
  for (const { a, b, resistance } of model.resistors) {
    if (!nodes.has(a) || !nodes.has(b)) continue;
    const conductance = 1 / resistance;
    const ai = index.get(a);
    const bi = index.get(b);
    if (ai !== undefined) matrix[ai][ai] += conductance;
    if (bi !== undefined) matrix[bi][bi] += conductance;
    if (ai !== undefined && bi !== undefined) {
      matrix[ai][bi] -= conductance;
      matrix[bi][ai] -= conductance;
    }
  }
  sources.forEach(([a, b, voltage, voltageIm = 0], i) => {
    const branch = unknown.length + i;
    const ai = index.get(a);
    const bi = index.get(b);
    if (ai !== undefined) {
      matrix[ai][branch] += 1;
      matrix[branch][ai] += 1;
    }
    if (bi !== undefined) {
      matrix[bi][branch] -= 1;
      matrix[branch][bi] -= 1;
    }
    values[branch] = voltage;
    valuesIm[branch] = voltageIm;
  });
  // La matriz es real (resistencias y fuentes ideales): la parte real y la imaginaria se resuelven por separado.
  const solution = solveLinear(matrix, values);
  const solutionIm = solution && solveLinear(matrix, valuesIm);
  if (!solution || !solutionIm) return { error: "Medición indeterminada por conexiones ideales en paralelo." };
  const voltages = new Map([[model.neutral, { re: 0, im: 0 }]]);
  for (const [node, i] of index) voltages.set(node, { re: solution[i], im: solutionIm[i] });
  const branch = unknown.length + sources.length - 1;
  return { nodes, voltages, current: series ? Math.hypot(solution[branch], solutionIm[branch]) : null };
}

export function measureVoltage(state, red, black) {
  validateTerminal(state, red);
  validateTerminal(state, black);
  const model = network(state);
  const solved = solveNetwork(model);
  if (solved.error) return { error: solved.error };
  const a = model.root(red);
  const b = model.root(black);
  if (a === b) return { value: 0 };
  if (!solved.nodes.has(a) || !solved.nodes.has(b)) {
    return { error: "Tensión indeterminada: hay un punto flotante o desconectado." };
  }
  const va = solved.voltages.get(a), vb = solved.voltages.get(b);
  return { value: Math.hypot(va.re - vb.re, va.im - vb.im) };
}

export function measureContinuity(state, red, black) {
  validateTerminal(state, red);
  validateTerminal(state, black);
  const model = network(state);
  if (isShorted(model)) {
    return { error: "Cortocircuito ideal en la alimentación; medición no disponible." };
  }
  const a = model.root(red);
  const b = model.root(black);
  const energized = connectedNodes(model);
  if (energized.has(a) || energized.has(b)) {
    return { error: "Desconectá la alimentación antes de medir continuidad." };
  }
  return { value: a === b };
}

export function measureCurrent(state, wireId) {
  const wire = state.wires.find(({ id }) => id === wireId);
  if (!wire) throw new RangeError(`Conexión desconocida: ${wireId}`);
  const model = network(state, wireId);
  const solved = solveNetwork(model, [model.root(wire.from), model.root(wire.to)]);
  if (solved.error) return { error: solved.error };
  return { value: solved.current };
}
