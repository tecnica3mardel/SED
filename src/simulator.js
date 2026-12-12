const PHASES3 = ["R", "S", "T"];
const poles4 = ["phaseRIn", "phaseSIn", "phaseTIn", "neutralIn", "phaseROut", "phaseSOut", "phaseTOut", "neutralOut"];
const terminalNames = {
  source: ["phase", "neutral"],
  source3: ["phaseR", "phaseS", "phaseT", "neutral"],
  meter3: poles4,
  breaker4: poles4,
  differential4: poles4,
  meter: ["phaseIn", "phaseOut", "neutralIn", "neutralOut"],
  breaker: ["phaseIn", "neutralIn", "phaseOut", "neutralOut"],
  differential: ["phaseIn", "neutralIn", "phaseOut", "neutralOut"],
  simple: ["in", "out"],
  combination: ["common", "travelerA", "travelerB"],
  cross: ["leftA", "leftB", "rightA", "rightB"],
  lamp: ["phase", "neutral"],
  stove: ["phase", "neutral", "earth"],
  airConditioner: ["phase", "neutral", "earth"],
  heater: ["phase", "neutral", "earth"],
  socket: ["phase", "neutral", "earth"],
  earth: ["earth"],
};

export const plugTypes = ["stove", "airConditioner", "heater"];

export const loadDefaults = {
  lamp: { name: "Lámpara", powerW: 9 },
  stove: { name: "Cocina eléctrica", powerW: 2000 },
  airConditioner: { name: "Aire acondicionado", powerW: 1500 },
  heater: { name: "Caloventor", powerW: 2000 },
};

const demoCircuits = [
  {
    id: "dormitorio",
    name: "Dormitorio",
    topology: "simple",
    breakerId: "breaker-iluminacion",
    lampId: "lamp-dormitorio",
  },
  {
    id: "estar",
    name: "Estar / comedor",
    topology: "combinacion",
    breakerId: "breaker-iluminacion",
    lampId: "lamp-estar",
  },
  {
    id: "pasillo",
    name: "Pasillo",
    topology: "cruz",
    breakerId: "breaker-iluminacion",
    lampId: "lamp-pasillo",
  },
  {
    id: "dormitorio2",
    name: "Dormitorio 2",
    topology: "simple",
    breakerId: "breaker-iluminacion",
    lampId: "lamp-dormitorio2",
  },
];

function makeDevice(id, type, name, x, y, extra = {}) {
  const power = loadDefaults[type] ? { powerW: loadDefaults[type].powerW } : {};
  const device = { id, type, name, x, y, ...power, ...extra };
  if (!terminalNames[type]) {
    throw new RangeError(`Componente desconocido: ${type}`);
  }
  return device;
}

function makeWire(id, from, to, circuitId = "general", kind = "phase", via = []) {
  return { id, from, to, circuitId, kind, via, curved: via.length > 0 };
}

function createDemoDevices() {
  const devices = [
    makeDevice("source", "source", "Alimentación", 60, 80),
    makeDevice("main", "breaker", "General seccional", 192, 80, {
      closed: true,
    }),
    makeDevice("differential", "differential", "Diferencial general", 318, 80, {
      closed: true,
    }),
    makeDevice("breaker-iluminacion", "breaker", "Iluminación", 460, 80, {
      closed: true,
    }),
    makeDevice("switch-dormitorio", "simple", "Llave simple", 650, 442, {
      closed: false,
      circuitId: "dormitorio",
    }),
    makeDevice("lamp-dormitorio", "lamp", "Luz dormitorio", 1075, 410, {
      circuitId: "dormitorio",
    }),
    makeDevice("switch-estar-a", "combination", "Combinación A", 620, 602, {
      position: false,
      circuitId: "estar",
    }),
    makeDevice("switch-estar-b", "combination", "Combinación B", 878, 602, {
      position: true,
      flipped: true,
      circuitId: "estar",
    }),
    makeDevice("lamp-estar", "lamp", "Luz estar", 1082, 570, {
      circuitId: "estar",
    }),
    makeDevice("switch-pasillo-a", "combination", "Combinación A", 570, 762, {
      position: false,
      circuitId: "pasillo",
    }),
    makeDevice("switch-pasillo-cross", "cross", "Llave de cruz", 760, 758, {
      position: true,
      circuitId: "pasillo",
    }),
    makeDevice("switch-pasillo-b", "combination", "Combinación B", 958, 762, {
      position: false,
      flipped: true,
      circuitId: "pasillo",
    }),
    makeDevice("lamp-pasillo", "lamp", "Luz pasillo", 1280, 730, {
      circuitId: "pasillo",
    }),
    makeDevice("switch-dormitorio2", "simple", "Llave simple", 650, 922, {
      closed: false,
      circuitId: "dormitorio2",
    }),
    makeDevice("lamp-dormitorio2", "lamp", "Luz dormitorio 2", 1280, 890, {
      circuitId: "dormitorio2",
    }),
  ].map((device) =>
    device.id === "source"
      ? { ...device, x: 30, y: 100 }
      : { ...device, y: device.y + 340 },
  );
  return [
    ...devices,
    makeDevice("meter", "meter", "Medidor monofásico", 180, 50),
    makeDevice("principal", "breaker", "Interruptor principal", 510, 70, {
      closed: true,
    }),
  ];
}

function createDemoWires() {
  const wires = [];
  let id = 1;
  const add = (from, to, circuitId, kind, via) => {
    wires.push(makeWire(`wire-${id}`, from, to, circuitId, kind, via));
    id += 1;
  };

  add(
    "main:phaseOut",
    "differential:phaseIn",
    "general",
    "phase",
    [
      { x: 218, y: 340 },
      { x: 306, y: 340 },
      { x: 306, y: 60 },
      { x: 405, y: 60 },
    ],
  );
  add(
    "main:neutralOut",
    "differential:neutralIn",
    "general",
    "neutral",
    [
      { x: 270, y: 350 },
      { x: 312, y: 350 },
      { x: 312, y: 68 },
      { x: 345, y: 68 },
    ],
  );
  add(
    "differential:phaseOut",
    "breaker-iluminacion:phaseIn",
    "general",
    "phase",
    [
      { x: 405, y: 346 },
      { x: 442, y: 346 },
      { x: 442, y: 55 },
      { x: 486, y: 55 },
    ],
  );
  add(
    "differential:neutralOut",
    "breaker-iluminacion:neutralIn",
    "general",
    "neutral",
    [
      { x: 345, y: 352 },
      { x: 448, y: 352 },
      { x: 448, y: 50 },
      { x: 538, y: 50 },
    ],
  );

  const lampLayout = {
    dormitorio: { x: 1075, y: 410 },
    estar: { x: 1082, y: 570 },
    pasillo: { x: 1280, y: 730 },
    dormitorio2: { x: 1280, y: 890 },
  };
  const switchFeeds = {
    dormitorio: { terminal: "switch-dormitorio:in", x: 650, y: 485 },
    estar: { terminal: "switch-estar-a:common", x: 620, y: 645 },
    pasillo: { terminal: "switch-pasillo-a:common", x: 570, y: 805 },
    dormitorio2: { terminal: "switch-dormitorio2:in", x: 650, y: 965 },
  };

  for (const [index, circuit] of demoCircuits.entries()) {
    const phaseInputX = 486;
    const neutralInputX = 538;
    const switchFeed = switchFeeds[circuit.id];
    const switchRouteY = 364 + index * 12;
    add(
      `${circuit.breakerId}:phaseOut`,
      switchFeed.terminal,
      circuit.id,
      "phase",
      [
        { x: phaseInputX, y: switchRouteY },
        { x: 540, y: switchRouteY },
        { x: 540, y: switchFeed.y },
      ],
    );
    const lamp = lampLayout[circuit.id];
    const lampNeutralY = lamp.y + 122;
    const neutralRouteY = 370 + index * 12;
    add(
      `${circuit.breakerId}:neutralOut`,
      `${circuit.lampId}:neutral`,
      circuit.id,
      "neutral",
      [
        { x: neutralInputX, y: neutralRouteY },
        { x: lamp.x - 18, y: neutralRouteY },
        { x: lamp.x - 18, y: lampNeutralY },
      ],
    );
  }

  add(
    "switch-dormitorio:out",
    "lamp-dormitorio:phase",
    "dormitorio",
    "phase",
    [
      { x: 880, y: 485 },
      { x: 880, y: 560 },
    ],
  );

  add(
    "switch-estar-a:travelerA",
    "switch-estar-b:travelerA",
    "estar",
    "traveler",
  );
  add(
    "switch-estar-a:travelerB",
    "switch-estar-b:travelerB",
    "estar",
    "traveler",
    [{ x: 830, y: 630 }, { x: 830, y: 654 }],
  );
  add(
    "switch-estar-b:common",
    "lamp-estar:phase",
    "estar",
    "phase",
    [
      { x: 1030, y: 645 },
      { x: 1030, y: 720 },
    ],
  );

  add(
    "switch-pasillo-a:travelerA",
    "switch-pasillo-cross:leftA",
    "pasillo",
    "traveler",
  );
  add(
    "switch-pasillo-a:travelerB",
    "switch-pasillo-cross:leftB",
    "pasillo",
    "traveler",
    [{ x: 700, y: 790 }, { x: 700, y: 820 }],
  );
  add(
    "switch-pasillo-cross:rightA",
    "switch-pasillo-b:travelerA",
    "pasillo",
    "traveler",
  );
  add(
    "switch-pasillo-cross:rightB",
    "switch-pasillo-b:travelerB",
    "pasillo",
    "traveler",
    [{ x: 930, y: 790 }, { x: 930, y: 820 }],
  );
  add(
    "switch-pasillo-b:common",
    "lamp-pasillo:phase",
    "pasillo",
    "phase",
    [
      { x: 1120, y: 805 },
      { x: 1120, y: 880 },
    ],
  );

  add(
    "switch-dormitorio2:out",
    "lamp-dormitorio2:phase",
    "dormitorio2",
    "phase",
    [
      { x: 900, y: 965 },
      { x: 900, y: 1040 },
    ],
  );

  return wires;
}

export function createInitialState() {
  const wires = createDemoWires().map((wire) => ({
    ...wire, via: wire.via.map(({ x, y }) => ({ x, y: y + 340 })),
  }));
  let nextWireId = wires.length + 1;
  const addSupplyWire = (from, to, kind, via) => {
    wires.push(makeWire(`wire-${nextWireId++}`, from, to, "general", kind, via));
  };
  addSupplyWire("source:phase", "meter:phaseIn", "phase",
    [{ x: 155, y: 128 }, { x: 155, y: 240 }, { x: 227, y: 240 }]);
  addSupplyWire("source:neutral", "meter:neutralIn", "neutral",
    [{ x: 145, y: 160 }, { x: 145, y: 255 }, { x: 285, y: 255 }]);
  addSupplyWire("meter:phaseOut", "principal:phaseIn", "phase",
    [{ x: 255, y: 307 }, { x: 435, y: 307 }, { x: 435, y: 45 }, { x: 536, y: 45 }]);
  addSupplyWire("meter:neutralOut", "principal:neutralIn", "neutral",
    [{ x: 313, y: 315 }, { x: 450, y: 315 }, { x: 450, y: 38 }, { x: 588, y: 38 }]);
  addSupplyWire("principal:phaseOut", "main:phaseIn", "phase",
    [{ x: 536, y: 337 }, { x: 175, y: 337 }, { x: 175, y: 405 }, { x: 218, y: 405 }]);
  addSupplyWire("principal:neutralOut", "main:neutralIn", "neutral",
    [{ x: 588, y: 345 }, { x: 270, y: 345 }, { x: 270, y: 405 }]);
  return {
    devices: createDemoDevices(),
    wires,
    nextDeviceId: 1,
    nextWireId,
  };
}

function getDevice(state, deviceId) {
  const device = state.devices.find(({ id }) => id === deviceId);
  if (!device) {
    throw new RangeError(`Componente desconocido: ${deviceId}`);
  }
  return device;
}

function splitTerminalRef(terminalRef) {
  const separator = terminalRef.indexOf(":");
  if (separator <= 0 || separator === terminalRef.length - 1) {
    throw new RangeError(`Terminal inválido: ${terminalRef}`);
  }
  return {
    deviceId: terminalRef.slice(0, separator),
    terminalName: terminalRef.slice(separator + 1),
  };
}

export function validateTerminal(state, terminalRef) {
  const { deviceId, terminalName } = splitTerminalRef(terminalRef);
  const device = getDevice(state, deviceId);
  if (!terminalNames[device.type].includes(terminalName)) {
    throw new RangeError(`Terminal desconocido: ${terminalRef}`);
  }
}

export function internalConnections(device) {
  if (device.type === "meter3" || ((device.type === "breaker4" || device.type === "differential4") && device.closed)) {
    return [...PHASES3.map((f) => [`phase${f}In`, `phase${f}Out`]), ["neutralIn", "neutralOut"]];
  }
  if (device.type === "meter") {
    return [
      ["phaseIn", "phaseOut"],
      ["neutralIn", "neutralOut"],
    ];
  }
  if (device.type === "breaker" && device.closed) {
    return [
      ["phaseIn", "phaseOut"],
      ["neutralIn", "neutralOut"],
    ];
  }
  if (device.type === "differential" && device.closed) {
    return [
      ["phaseIn", "phaseOut"],
      ["neutralIn", "neutralOut"],
    ];
  }
  if (device.type === "simple" && device.closed) {
    return [["in", "out"]];
  }
  if (device.type === "combination") {
    return [[
      "common",
      device.position ? "travelerB" : "travelerA",
    ]];
  }
  if (device.type === "cross") {
    return device.position
      ? [
          ["leftA", "rightB"],
          ["leftB", "rightA"],
        ]
      : [
          ["leftA", "rightA"],
          ["leftB", "rightB"],
        ];
  }
  return [];
}

export function getPlugConnections(state) {
  return state.devices.flatMap((device) =>
    device.plug?.socketId
      ? ["phase", "neutral", "earth"].map((terminal) => [
          `${device.id}:${terminal}`, `${device.plug.socketId}:${terminal}`,
        ])
      : [],
  );
}

function buildGraph(state) {
  const graph = new Map();
  const addEdge = (first, second) => {
    if (!graph.has(first)) graph.set(first, new Set());
    if (!graph.has(second)) graph.set(second, new Set());
    graph.get(first).add(second);
    graph.get(second).add(first);
  };

  for (const wire of state.wires) {
    addEdge(wire.from, wire.to);
  }
  for (const [from, to] of getPlugConnections(state)) addEdge(from, to);
  for (const device of state.devices) {
    for (const [first, second] of internalConnections(device)) {
      addEdge(`${device.id}:${first}`, `${device.id}:${second}`);
    }
  }
  return graph;
}

/** Terminales de fase de la alimentación (una si es monofásica, tres si es trifásica). */
export function sourcePhases(state) {
  const source = state.devices.find(({ id }) => id === "source");
  return source?.type === "source3" ? PHASES3.map((f) => `source:phase${f}`) : ["source:phase"];
}

function isReachable(graph, start, target) {
  const starts = Array.isArray(start) ? start : [start];
  const visited = new Set(starts);
  const queue = [...starts];

  while (queue.length > 0) {
    const node = queue.shift();
    if (node === target) return true;

    for (const neighbor of graph.get(node) || []) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }
  return false;
}

/** Pares de nodos que, si se conectan, forman un cortocircuito: fase–neutro y, en trifásica, fase–fase. */
function shortCircuitPairs(state) {
  const phases = sourcePhases(state);
  const pairs = phases.map((f) => [f, "source:neutral"]);
  for (let i = 0; i < phases.length; i++) for (let j = i + 1; j < phases.length; j++) pairs.push([phases[i], phases[j]]);
  return pairs;
}

export function hasShortCircuit(state) {
  const graph = buildGraph(state);
  return shortCircuitPairs(state).some(([a, b]) => isReachable(graph, a, b));
}

function shortCircuitPath(state) {
  const graph = new Map();
  const addEdge = (a, b, breakerId = null) => {
    if (!graph.has(a)) graph.set(a, []);
    if (!graph.has(b)) graph.set(b, []);
    graph.get(a).push({ node: b, breakerId });
    graph.get(b).push({ node: a, breakerId });
  };
  for (const wire of state.wires) addEdge(wire.from, wire.to);
  for (const [from, to] of getPlugConnections(state)) addEdge(from, to);
  for (const device of state.devices) {
    for (const [a, b] of internalConnections(device)) {
      addEdge(`${device.id}:${a}`, `${device.id}:${b}`, device.type === "breaker" || device.type === "breaker4" ? device.id : null);
    }
  }
  for (const [start, target] of shortCircuitPairs(state)) {
    const previous = new Map([[start, null]]);
    const queue = [start];
    for (let i = 0; i < queue.length && !previous.has(target); i++) {
      for (const edge of graph.get(queue[i]) || []) {
        if (!previous.has(edge.node)) {
          previous.set(edge.node, { node: queue[i], breakerId: edge.breakerId });
          queue.push(edge.node);
        }
      }
    }
    if (!previous.has(target)) continue;
    const path = [];
    for (let node = target; node !== start;) {
      const edge = previous.get(node);
      path.push(edge.breakerId);
      node = edge.node;
    }
    return path;
  }
  return null;
}

export function resolveShortCircuit(state) {
  let current = state;
  const tripped = [];
  let path = shortCircuitPath(current);
  const detected = path !== null;
  while (path) {
    let breakerId = null;
    let bestDistance = -1;
    path.forEach((id, index) => {
      const distance = Math.min(index, path.length - 1 - index);
      if (id && distance > bestDistance) {
        breakerId = id;
        bestDistance = distance;
      }
    });
    if (!breakerId) break;
    const breaker = getDevice(current, breakerId);
    tripped.push({ id: breaker.id, name: breaker.name });
    current = {
      ...current,
      devices: current.devices.map((device) =>
        device.id === breakerId ? { ...device, closed: false } : device),
    };
    path = shortCircuitPath(current);
  }
  return { state: current, detected, tripped, isolated: path === null };
}

export function getLampStates(state) {
  const graph = buildGraph(state);
  const source = getDevice(state, "source");
  const phases = sourcePhases(state);
  const shorted = hasShortCircuit(state);
  const lamps = state.devices.filter(({ type }) => type === "lamp");
  return Object.fromEntries(
    lamps.map((lamp) => [
      lamp.id,
      !shorted && isReachable(graph, phases, `${lamp.id}:phase`) &&
        isReachable(graph, `${source.id}:neutral`, `${lamp.id}:neutral`),
    ]),
  );
}

export function getLoadStates(state) {
  const graph = buildGraph(state);
  const phases = sourcePhases(state);
  const shorted = hasShortCircuit(state);
  return Object.fromEntries(
    state.devices.filter(({ type }) => loadDefaults[type]).map((device) => [
      device.id,
      !shorted && isReachable(graph, phases, `${device.id}:phase`) &&
        isReachable(graph, "source:neutral", `${device.id}:neutral`),
    ]),
  );
}

export function setDevicePower(state, deviceId, powerW) {
  const device = getDevice(state, deviceId);
  if (!loadDefaults[device.type] || !Number.isFinite(powerW) || powerW <= 0) {
    throw new RangeError("Ingresá una potencia mayor que cero para una carga.");
  }
  return {
    ...state,
    devices: state.devices.map((item) =>
      item.id === deviceId ? { ...item, powerW } : item,
    ),
  };
}

function getCustomCircuitView(state, circuit) {
  const graph = buildGraph(state);
  const energized = isReachable(graph, sourcePhases(state), `${circuit.breakerId}:phaseOut`) &&
    isReachable(graph, "source:neutral", `${circuit.breakerId}:neutralOut`);
  const lampStates = getLampStates(state);
  const lampOn = circuit.tipo === "IUG"
    ? (circuit.lampIds || []).some((id) => lampStates[id])
    : energized;
  let explanation = `: circuito abierto.`;
  if (lampOn) {
    explanation = circuit.tipo === "IUG" ? `: lámpara encendida.` : `: tomas con tensión.`;
  } else if (!energized) {
    explanation = `: sin tensión, revisá interruptores y protecciones.`;
  } else {
    explanation = `: revisá las conexiones y las posiciones de las llaves.`;
  }
  return { lampOn, explanation };
}

export function getCircuitView(state, circuitId) {
  const custom = state.circuits?.find(({ id }) => id === circuitId);
  if (custom) return getCustomCircuitView(state, custom);
  const circuit = demoCircuits.find(({ id }) => id === circuitId);
  if (!circuit) {
    throw new RangeError(`Circuito desconocido: ${circuitId}`);
  }

  const lampOn = getLampStates(state)[circuit.lampId] || false;
  const meter = state.devices.find(({ id }) => id === "meter");
  const principal = state.devices.find(({ id }) => id === "principal");
  const main = state.devices.find(({ id }) => id === "main");
  const differential = state.devices.find(({ id }) => id === "differential");
  const breaker = state.devices.find(({ id }) => id === circuit.breakerId);
  const lamp = state.devices.find(({ id }) => id === circuit.lampId);
  let explanation = `${circuit.name}: circuito abierto.`;
  if (!meter) {
    explanation = "Falta el medidor.";
  } else if (!principal) {
    explanation = "Falta el interruptor principal.";
  } else if (!principal.closed) {
    explanation = "El interruptor principal está abierto.";
  } else if (!main) {
    explanation = "Falta el interruptor general del seccional.";
  } else if (!main.closed) {
    explanation = "El interruptor general del seccional está abierto.";
  } else if (!differential) {
    explanation = "Falta el diferencial general.";
  } else if (!differential.closed) {
    explanation = "El diferencial general está abierto.";
  } else if (!breaker) {
    explanation = "Falta la protección de iluminación.";
  } else if (!breaker.closed) {
    explanation = "La protección de iluminación está abierta.";
  } else if (!lamp) {
    explanation = `Falta la lámpara del circuito ${circuit.name}.`;
  } else if (lampOn) {
    explanation = `${circuit.name}: lámpara encendida.`;
  } else {
    explanation = `${circuit.name}: revisá las conexiones y las posiciones de las llaves.`;
  }

  return { lampOn, explanation };
}

export function toggleDevice(state, deviceId) {
  const device = getDevice(state, deviceId);
  let updated;

  if (device.type === "simple" || device.type === "breaker" || device.type === "differential" || device.type === "breaker4" || device.type === "differential4") {
    updated = { ...device, closed: !device.closed };
  } else if (device.type === "combination" || device.type === "cross") {
    updated = { ...device, position: !device.position };
  } else {
    throw new RangeError(`El componente no se puede accionar: ${device.name}`);
  }

  return {
    ...state,
    devices: state.devices.map((item) => (item.id === deviceId ? updated : item)),
  };
}

export function moveDevice(state, deviceId, x, y) {
  const device = getDevice(state, deviceId);
  return {
    ...state,
    devices: state.devices.map((item) => {
      if (item.id === deviceId) {
        const plug = device.plug && !device.plug.socketId
          ? { ...device.plug, x: device.plug.x + x - device.x, y: device.plug.y + y - device.y }
          : device.plug;
        return plug ? { ...device, x, y, plug } : { ...device, x, y };
      }
      if (item.plug?.socketId === deviceId) {
        return { ...item, plug: { ...item.plug, x: item.plug.x + x - device.x, y: item.plug.y + y - device.y } };
      }
      return item;
    }),
  };
}

export function movePlug(state, deviceId, x, y) {
  const device = getDevice(state, deviceId);
  if (!device.plug || !Number.isFinite(x) || !Number.isFinite(y)) {
    throw new RangeError("Ficha o posición inválida.");
  }
  return {
    ...state,
    devices: state.devices.map((item) => item.id === deviceId
      ? { ...item, plug: { x, y, socketId: null } }
      : item),
  };
}

export function connectPlug(state, deviceId, socketId) {
  const device = getDevice(state, deviceId);
  const socket = getDevice(state, socketId);
  if (!device.plug || socket.type !== "socket") {
    throw new RangeError("Elegí una ficha y un tomacorriente.");
  }
  if (state.devices.some((item) => item.id !== deviceId && item.plug?.socketId === socketId)) {
    throw new RangeError("Este tomacorriente ya está ocupado.");
  }
  return {
    ...state,
    devices: state.devices.map((item) => item.id === deviceId
      ? { ...item, plug: { ...item.plug, socketId } }
      : item),
  };
}

export function connectTerminals(state, from, to, via = []) {
  validateTerminal(state, from);
  validateTerminal(state, to);
  if (from === to) {
    throw new RangeError("Elegí dos terminales distintos.");
  }

  const firstDeviceId = splitTerminalRef(from).deviceId;
  const secondDeviceId = splitTerminalRef(to).deviceId;
  if (firstDeviceId === secondDeviceId) {
    throw new RangeError("Conectá terminales de componentes distintos.");
  }

  const duplicate = state.wires.some(
    (wire) =>
      (wire.from === from && wire.to === to) ||
      (wire.from === to && wire.to === from),
  );
  if (duplicate) {
    throw new RangeError("Esos terminales ya están conectados.");
  }
  if (!Array.isArray(via) || via.some((point) =>
    !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)
  )) {
    throw new RangeError("Los puntos del cable no son válidos.");
  }

  const circuitId =
    getDevice(state, firstDeviceId).circuitId ||
    getDevice(state, secondDeviceId).circuitId ||
    "general";
  const firstTerminal = splitTerminalRef(from).terminalName.toLowerCase();
  const secondTerminal = splitTerminalRef(to).terminalName.toLowerCase();
  const kind =
    firstTerminal === "earth" || secondTerminal === "earth"
      ? "earth"
      : firstTerminal.includes("neutral") || secondTerminal.includes("neutral")
      ? "neutral"
      : [firstTerminal, secondTerminal].some((n) => n.startsWith("phases"))
      ? "phaseS"
      : [firstTerminal, secondTerminal].some((n) => n.startsWith("phaset"))
      ? "phaseT"
      : "phase";
  const wire = makeWire(
    `wire-${state.nextWireId}`,
    from,
    to,
    circuitId,
    kind,
    via.map(({ x, y }) => ({ x, y })),
  );

  return {
    ...state,
    wires: [...state.wires, wire],
    nextWireId: state.nextWireId + 1,
  };
}

export function disconnectWire(state, wireId) {
  if (!state.wires.some(({ id }) => id === wireId)) {
    throw new RangeError(`Conexión desconocida: ${wireId}`);
  }
  return { ...state, wires: state.wires.filter(({ id }) => id !== wireId) };
}

export function removeDevice(state, deviceId) {
  const device = getDevice(state, deviceId);
  if (device.type === "source") {
    throw new RangeError("No se puede quitar la alimentación principal.");
  }
  const terminalPrefix = `${deviceId}:`;
  return {
    ...state,
    devices: state.devices.filter(({ id }) => id !== deviceId).map((item) =>
      item.plug?.socketId === deviceId
        ? { ...item, plug: { ...item.plug, socketId: null } }
        : item),
    wires: state.wires.filter(
      ({ from, to }) =>
        !from.startsWith(terminalPrefix) && !to.startsWith(terminalPrefix),
    ),
  };
}

export function toggleWireCurve(state, wireId) {
  if (!state.wires.some(({ id }) => id === wireId)) {
    throw new RangeError(`Conexión desconocida: ${wireId}`);
  }
  return {
    ...state,
    wires: state.wires.map((wire) =>
      wire.id === wireId ? { ...wire, curved: !wire.curved } : wire,
    ),
  };
}

export function moveWireBend(state, wireId, bendIndex, x, y) {
  const wire = state.wires.find(({ id }) => id === wireId);
  if (!wire) {
    throw new RangeError(`Conexión desconocida: ${wireId}`);
  }
  if (!Number.isInteger(bendIndex) || bendIndex < 0 || !Number.isFinite(x) || !Number.isFinite(y)) {
    throw new RangeError("El punto de curva no es válido.");
  }

  const via = [...wire.via];
  if (via.length === 0 && bendIndex === 0) {
    via.push({ x, y });
  } else if (bendIndex < via.length) {
    via[bendIndex] = { x, y };
  } else {
    throw new RangeError("El punto de curva no existe.");
  }

  return {
    ...state,
    wires: state.wires.map((item) =>
      item.id === wireId ? { ...item, via, curved: true } : item,
    ),
  };
}

export function addDevice(state, type, x, y) {
  if (!terminalNames[type] || type === "source" || type === "source3" || type === "meter3") {
    throw new RangeError(`No se puede agregar el componente: ${type}`);
  }

  const id = `component-${state.nextDeviceId}`;
  const extra =
    type === "breaker" || type === "differential" || type === "breaker4" || type === "differential4"
      ? { closed: true }
      : type === "simple"
        ? { closed: false }
        : type === "combination" || type === "cross"
          ? { position: false }
          : {};
  const deviceName = loadDefaults[type]?.name || { socket: "Tomacorriente", earth: "Tierra de protección", breaker4: "Termomagnética 4P", differential4: "Diferencial 4P" }[type] || type;
  const plug = plugTypes.includes(type) ? { plug: { x: x + 60, y: y + 200, socketId: null } } : {};
  const device = makeDevice(id, type, deviceName, x, y, { ...extra, ...plug });
  return {
    ...state,
    devices: [...state.devices, device],
    nextDeviceId: state.nextDeviceId + 1,
  };
}

export function resetProtections(state) {
  return {
    ...state,
    devices: state.devices.map((device) =>
      device.type === "breaker" || device.type === "differential" || device.type === "breaker4" || device.type === "differential4"
        ? { ...device, closed: true }
        : device,
    ),
  };
}

export function getTerminalNames(type) {
  const names = terminalNames[type];
  if (!names) {
    throw new RangeError(`Componente desconocido: ${type}`);
  }
  return [...names];
}

export function getCircuits(state = null) {
  return (state?.circuits || demoCircuits).map((circuit) => ({ ...circuit }));
}
