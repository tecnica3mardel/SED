import {
  addDevice,
  connectTerminals,
  connectPlug,
  createInitialState,
  disconnectWire,
  getCircuitView,
  getCircuits,
  getLampStates,
  getLoadStates,
  getTerminalNames,
  hasShortCircuit,
  loadDefaults,
  moveWireBend,
  moveDevice,
  movePlug,
  plugTypes,
  removeDevice,
  resetProtections,
  resolveShortCircuit,
  setDevicePower,
  toggleDevice,
  toggleWireCurve,
} from "./simulator.js?v=14";
import { buildStateFromCad, readCadFromHash } from "./import-cad.js?v=2";
import { measureContinuity, measureCurrent, measureVoltage } from "./measurements.js?v=4";

const svgNamespace = "http://www.w3.org/2000/svg";
const schematicDimensions = { width: 1400, height: 1440 };
const cadImport = readCadFromHash(location.hash);

const geometry = {
  source: {
    width: 100,
    height: 86,
    terminals: {
      phase: { x: 100, y: 28 },
      neutral: { x: 100, y: 60 },
    },
  },
  meter: {
    width: 180,
    height: 245,
    terminals: {
      phaseIn: { x: 47, y: 174 },
      phaseOut: { x: 75, y: 174 },
      neutralIn: { x: 105, y: 174 },
      neutralOut: { x: 133, y: 174 },
    },
  },
  breaker: {
    width: 104,
    height: 254,
    terminals: {
      phaseIn: { x: 26, y: 23 },
      neutralIn: { x: 78, y: 23 },
      phaseOut: { x: 26, y: 231 },
      neutralOut: { x: 78, y: 231 },
    },
  },
  differential: {
    width: 112,
    height: 260,
    terminals: {
      phaseIn: { x: 87, y: 19 },
      neutralIn: { x: 27, y: 19 },
      phaseOut: { x: 87, y: 240 },
      neutralOut: { x: 27, y: 240 },
    },
  },
  simple: {
    width: 90,
    height: 86,
    terminals: {
      in: { x: 0, y: 43 },
      out: { x: 90, y: 43 },
    },
  },
  combination: {
    width: 112,
    height: 86,
    terminals: {
      common: { x: 0, y: 43 },
      travelerA: { x: 112, y: 28 },
      travelerB: { x: 112, y: 58 },
    },
  },
  cross: {
    width: 110,
    height: 86,
    terminals: {
      leftA: { x: 0, y: 28 },
      leftB: { x: 0, y: 58 },
      rightA: { x: 110, y: 28 },
      rightB: { x: 110, y: 58 },
    },
  },
  lamp: {
    width: 104,
    height: 150,
    terminals: {
      phase: { x: 52, y: 150 },
      neutral: { x: 30, y: 122 },
    },
  },
  socket: {
    width: 110,
    height: 110,
    terminals: {
      phase: { x: 15, y: 110 },
      earth: { x: 55, y: 110 },
      neutral: { x: 95, y: 110 },
    },
  },
  earth: {
    width: 80,
    height: 85,
    terminals: { earth: { x: 40, y: 0 } },
  },
};
for (const type of ["stove", "airConditioner", "heater"]) {
  geometry[type] = {
    width: 120,
    height: 100,
    terminals: {
      phase: { x: 25, y: 100 },
      earth: { x: 60, y: 100 },
      neutral: { x: 95, y: 100 },
    },
  };
}

// Módulos trifásicos: cuatro polos (L1, L2, L3, N) en un mismo módulo.
const poles4 = (xs, yIn, yOut) => {
  const out = {};
  ["R", "S", "T", "N"].forEach((pole, i) => {
    const base = pole === "N" ? "neutral" : `phase${pole}`;
    out[`${base}In`] = { x: xs[i], y: yIn };
    out[`${base}Out`] = { x: xs[i], y: yOut };
  });
  return out;
};
geometry.source3 = {
  width: 100,
  height: 130,
  terminals: { phaseR: { x: 100, y: 26 }, phaseS: { x: 100, y: 52 }, phaseT: { x: 100, y: 78 }, neutral: { x: 100, y: 104 } },
};
geometry.meter3 = { width: 260, height: 245, terminals: poles4([25, 55, 85, 115], 174, 174) };
Object.assign(geometry.meter3.terminals, {
  phaseROut: { x: 145, y: 174 }, phaseSOut: { x: 175, y: 174 }, phaseTOut: { x: 205, y: 174 }, neutralOut: { x: 235, y: 174 },
});
geometry.breaker4 = { width: 208, height: 254, terminals: poles4([26, 78, 130, 182], 23, 231) };
geometry.differential4 = { width: 208, height: 254, terminals: poles4([26, 78, 130, 182], 23, 231) };
const PROTECTION_TYPES = new Set(["breaker", "differential", "breaker4", "differential4"]);
const TOGGLE_TYPES = new Set(["simple", "combination", "cross", ...PROTECTION_TYPES]);
const isSourceType = (type) => type === "source" || type === "source3";

const shortTerminalNames = {
  phaseR: "L1", phaseS: "L2", phaseT: "L3",
  phaseRIn: "L1", phaseSIn: "L2", phaseTIn: "L3",
  phaseROut: "L1′", phaseSOut: "L2′", phaseTOut: "L3′",
  phase: "L",
  neutral: "N",
  earth: "PE",
  in: "IN",
  out: "OUT",
  phaseIn: "L",
  neutralIn: "N",
  phaseOut: "L′",
  neutralOut: "N′",
  common: "C",
  travelerA: "1",
  travelerB: "2",
  leftA: "1",
  leftB: "2",
  rightA: "3",
  rightB: "4",
};

const typeNames = {
  source: "Alimentación",
  source3: "Alimentación trifásica",
  meter3: "Medidor trifásico",
  breaker4: "Interruptor termomagnético tetrapolar",
  differential4: "Diferencial tetrapolar",
  meter: "Medidor monofásico",
  breaker: "Interruptor termomagnético",
  differential: "Diferencial",
  simple: "Interruptor simple",
  combination: "Combinación",
  cross: "Llave de cruz",
  lamp: "Lámpara",
  stove: "Cocina eléctrica",
  airConditioner: "Aire acondicionado",
  heater: "Caloventor",
  socket: "Tomacorriente 2P+T",
  earth: "Tierra de protección",
};

let state = cadImport ? buildStateFromCad(cadImport) : createInitialState();
if (state.layout) {
  Object.assign(schematicDimensions, { width: state.layout.width, height: state.layout.height });
}
let selectedTerminal = null;
let draftWirePoints = [];
let selectedWireId = null;
let selectedDeviceId = null;
let drag = null;
let meterVisible = true;
let meterMode = "voltage";
let meterWireId = null;
const probes = {
  red: { x: 1230, y: 270, contact: null },
  black: { x: 1320, y: 270, contact: null },
};
let zoomScale = 1;
let fitZoomEnabled = true;
let hintMessage =
  "Los circuitos del ejemplo están conectados. Accioná una llave o explorá la biblioteca.";

const elements = {
  simulationStatus: document.querySelector("#simulation-status"),
  houseStatus: document.querySelector("#house-status"),
  viewport: document.querySelector(".canvas-viewport"),
  svg: document.querySelector("#schematic"),
  panelLayer: document.querySelector("#panel-layer"),
  wireHitLayer: document.querySelector("#wire-hit-layer"),
  deviceLayer: document.querySelector("#device-layer"),
  wireLayer: document.querySelector("#wire-layer"),
  lampLayer: document.querySelector("#lamp-layer"),
  lampConnectionLayer: document.querySelector("#lamp-connection-layer"),
  terminalLayer: document.querySelector("#terminal-layer"),
  plugLayer: document.querySelector("#plug-layer"),
  multimeterLayer: document.querySelector("#multimeter-layer"),
  zoomLabel: document.querySelector("#zoom-label"),
  zoomIn: document.querySelector("#zoom-in"),
  zoomOut: document.querySelector("#zoom-out"),
  zoomFit: document.querySelector("#zoom-fit"),
  editorHint: document.querySelector("#editor-hint"),
  removeWire: document.querySelector("#remove-wire"),
  removeDevice: document.querySelector("#remove-device"),
  resetButton: document.querySelector("#reset-button"),
  curveWire: document.querySelector("#curve-wire"),
  cancelWire: document.querySelector("#cancel-wire"),
  meterMode: document.querySelector("#multimeter-mode"),
  meterReading: document.querySelector("#multimeter-reading"),
  meterHelp: document.querySelector("#multimeter-help"),
  toggleMeter: document.querySelector("#toggle-multimeter"),
  powerForm: document.querySelector("#power-form"),
  powerLabel: document.querySelector("#power-label"),
  powerInput: document.querySelector("#power-input"),
  powerSave: document.querySelector("#power-save"),
  powerMessage: document.querySelector("#power-message"),
  faultAlert: document.querySelector("#fault-alert"),
  faultMessage: document.querySelector("#fault-message"),
  dismissFault: document.querySelector("#dismiss-fault"),
  floatingMeter: document.querySelector("#floating-meter"),
  floatingReading: document.querySelector("#floating-reading"),
  floatingHelp: document.querySelector("#floating-help"),
};

function svgElement(name, attributes = {}, textContent = "") {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  if (textContent) element.textContent = textContent;
  return element;
}

function addRect(parent, x, y, width, height, className, rx = 4) {
  parent.append(
    svgElement("rect", { x, y, width, height, rx, class: className }),
  );
}

function addLine(parent, x1, y1, x2, y2, className) {
  parent.append(svgElement("line", { x1, y1, x2, y2, class: className }));
}

function addText(parent, x, y, text, className, anchor = "middle") {
  parent.append(
    svgElement(
      "text",
      { x, y, class: className, "text-anchor": anchor },
      text,
    ),
  );
}

function terminalOffsets(device) {
  const points = geometry[device.type].terminals;
  if (device.type !== "combination" || !device.flipped) return points;
  return {
    common: { x: geometry.combination.width, y: 43 },
    travelerA: { x: 0, y: 28 },
    travelerB: { x: 0, y: 58 },
  };
}

function terminalPoint(device, terminalName) {
  const point = terminalOffsets(device)[terminalName];
  if (!point) {
    throw new RangeError(`El terminal ${terminalName} no existe en ${device.id}.`);
  }
  return { x: device.x + point.x, y: device.y + point.y };
}

function terminalReference(deviceId, terminalName) {
  return `${deviceId}:${terminalName}`;
}

function terminalFromReference(reference) {
  const separator = reference.indexOf(":");
  return {
    deviceId: reference.slice(0, separator),
    terminalName: reference.slice(separator + 1),
  };
}

function componentGroup(device, lampStates, loadStates = {}) {
  const group = svgElement("g", {
    class: `device-group${selectedDeviceId === device.id ? " is-selected" : ""}`,
    "data-device-id": device.id,
    "data-device-type": device.type,
    transform: `translate(${device.x} ${device.y})`,
    role: "button",
    tabindex: 0,
    "aria-label": `${typeNames[device.type]}: ${device.name}. Arrastrá para mover.`,
  });
  group.append(svgElement("title", {}, `${typeNames[device.type]} · ${device.name}`));

  if (device.type === "source") {
    drawSource(group, device);
  } else if (device.type === "source3") {
    drawSource3(group, device);
  } else if (device.type === "meter3") {
    drawMeter3(group, device);
  } else if (device.type === "breaker4" || device.type === "differential4") {
    drawProtection4(group, device, device.type === "differential4");
  } else if (device.type === "meter") {
    drawMeter(group);
  } else if (device.type === "breaker") {
    drawBreaker(group, device);
  } else if (device.type === "differential") {
    drawDifferential(group, device);
  } else if (device.type === "simple" || device.type === "combination") {
    drawWallSwitch(group, device);
  } else if (device.type === "cross") {
    drawCrossSwitch(group, device);
  } else if (device.type === "lamp") {
    drawLamp(group, device, Boolean(lampStates[device.id]));
  } else if (device.type === "socket") {
    drawSocket(group, device);
  } else if (device.type === "earth") {
    drawEarth(group, device);
  } else if (loadDefaults[device.type]) {
    drawAppliance(group, device, Boolean(loadStates[device.id]));
  }

  function drawSocket(group, device) {
    addText(group, 55, -9, device.name, "device-label");
    addRect(group, 3, 0, 104, 100, "socket-plate", 9);
    addRect(group, 24, 11, 62, 78, "socket-inset", 6);
    addLine(group, 39, 38, 48, 48, "socket-slot");
    addLine(group, 71, 38, 62, 48, "socket-slot");
    addLine(group, 55, 60, 55, 73, "socket-slot");
  }

  function drawEarth(group, device) {
    addText(group, 40, -12, device.name, "device-label");
    addLine(group, 40, 0, 40, 36, "earth-symbol");
    addLine(group, 14, 36, 66, 36, "earth-symbol");
    addLine(group, 21, 47, 59, 47, "earth-symbol");
    addLine(group, 30, 58, 50, 58, "earth-symbol");
  }

  function drawAppliance(group, device, isOn) {
    const { width } = geometry[device.type];
    addText(group, width / 2, -9, device.name, "device-label");
    addRect(group, 2, 0, width - 4, 94, "appliance-body", 7);
    addRect(group, 12, 12, width - 24, 38, "appliance-screen", 4);
    addText(group, width / 2, 36, isOn ? "EN SERVICIO" : "APAGADO", "protection-test-label");
    addText(group, width / 2, 70, `${device.powerW} W`, "appliance-label");
  }

  return group;
}

function drawSource(group) {
  addText(group, 50, -9, "ALIMENTACIÓN", "device-label");
  addRect(group, 4, 0, 92, 82, "device-body source-body", 6);
  addRect(group, 12, 9, 76, 17, "device-inset", 3);
  addText(group, 50, 21, "RED", "device-marking");
  addLine(group, 21, 41, 79, 41, "device-detail");
  addText(group, 26, 34, "L", "device-marking");
  addText(group, 26, 69, "N", "device-marking");
  addLine(group, 25, 50, 75, 50, "device-detail");
  addRect(group, 28, 57, 44, 13, "source-neutral", 2);
}

function drawSource3(group) {
  const { width, height } = geometry.source3;
  addText(group, 50, -9, "ALIMENTACIÓN 3F+N", "device-label");
  addRect(group, 4, 0, width - 8, height - 4, "device-body source-body", 6);
  addRect(group, 12, 7, width - 24, 13, "device-inset", 3);
  addText(group, 50, 17, "RED TRIFÁSICA", "device-marking");
  ["R", "S", "T"].forEach((pole, i) => {
    const y = geometry.source3.terminals[`phase${pole}`].y;
    addLine(group, 21, y, 96, y, "device-detail");
    addText(group, 34, y - 3, `L${i + 1}`, "device-marking");
  });
  const yn = geometry.source3.terminals.neutral.y;
  addLine(group, 21, yn, 96, yn, "device-detail");
  addText(group, 34, yn - 3, "N", "device-marking");
}

function drawMeter3(group) {
  const { width, height } = geometry.meter3;
  addRect(group, 0, 0, width, height, "device-body source-body", 8);
  addText(group, width / 2, 15, "MEDIDOR TRIFÁSICO", "device-marking");
  addRect(group, 22, 22, width - 44, 58, "device-inset", 4);
  addText(group, width / 2, 47, "kWh", "protection-test-label");
  addText(group, width / 2, 68, "3 × 220/380 V · 4 hilos", "device-marking");
  addRect(group, 14, 150, width - 28, 50, "breaker-seam", 3);
  addText(group, 70, 215, "ENTRADA", "device-marking");
  addText(group, 190, 215, "SALIDA", "device-marking");
  addLine(group, 130, 150, 130, 200, "device-detail");
}

function drawProtection4(group, device, isDifferential) {
  const { width, height } = geometry[device.type];
  const closed = Boolean(device.closed);
  addText(group, width / 2, -9, device.name, "device-label");
  const protection = svgElement("g", {
    class: "protection-illustration",
    role: "img",
    "aria-label": `${isDifferential ? "Diferencial" : "Termomagnética"} tetrapolar, posición ${closed ? "cerrada" : "abierta"}`,
  });
  addRect(protection, 0, 0, width, height, "breaker-case", 3);
  addRect(protection, 3, 5, width - 6, 43, "breaker-window", 2);
  addRect(protection, 3, height - 48, width - 6, 43, "breaker-window", 2);
  const xs = [26, 78, 130, 182];
  for (const x of xs) {
    for (const y of [23, 231]) {
      addCircle(protection, x, y, 11, "protection-screw");
      addLine(protection, x - 6, y, x + 6, y, "protection-screw-slot");
      addLine(protection, x, y - 6, x, y + 6, "protection-screw-slot");
    }
  }
  const top = isDifferential ? ["L1", "L2", "L3", "N"] : ["1", "3", "5", "N"];
  const bottom = isDifferential ? ["L1", "L2", "L3", "N"] : ["2", "4", "6", "N"];
  xs.forEach((x, i) => {
    addText(protection, x, 45, top[i], "breaker-marking");
    addText(protection, x, height - 35, bottom[i], "breaker-marking");
  });
  addLine(protection, 3, 60, width - 3, 60, "breaker-seam");
  addText(protection, width / 2, 78, isDifferential ? "DIFERENCIAL 4P" : "TERMOMAGNÉTICA 4P", "breaker-marking");
  for (const x of [52, 104, 156]) addLine(protection, x, 60, x, height - 48, "breaker-seam");
  if (isDifferential) {
    addRect(protection, 11, 92, 33, 17, "breaker-link", 2);
    addText(protection, 27, 104, "TEST", "protection-test-label");
  }
  for (const x of [width - 56, width - 30]) {
    addRect(protection, x, 94, 19, 13, `protection-indicator${closed ? " is-closed" : ""}`, 1);
  }
  addRect(protection, 10, 138, width - 20, 52, "breaker-toggle-well", 3);
  const handleY = closed ? 142 : 163;
  addRect(protection, 8, handleY, width - 16, 23, "breaker-handle", 3);
  addLine(protection, 15, handleY + 5, width - 15, handleY + 5, "handle-highlight");
  addText(protection, width / 2, handleY + 17, closed ? "I" : "O", "protection-test-label");
  group.append(protection);
  addRect(group, width / 2 - 30, height + 1, 60, 14, `protection-state-bg${closed ? " is-closed" : ""}`, 7);
  addText(group, width / 2, height + 11, closed ? "CERRADO" : "ABIERTO", `protection-state${closed ? " is-closed" : ""}`);
}

function drawMeter(group) {
  const { width, height } = geometry.meter;
  addText(group, width / 2, -9, "MEDIDOR MONOFÁSICO", "device-label");
  group.append(svgElement("image", {
    href: "./assets/medidor-monofasico.webp",
    x: 0,
    y: 0,
    width,
    height,
    preserveAspectRatio: "none",
    role: "img",
    "aria-label": "Imagen de un medidor monofásico electrónico",
  }));
}

function drawPanel(parent) {
  const supply = svgElement("g", { class: "supply-assembly" });
  const tri = Boolean(state.layout?.tri);
  addRect(supply, 164, 24, tri ? 292 : 212, 284, "panel-cabinet", 9);
  addText(supply, 180, 39, tri ? "CAJA DEL MEDIDOR" : "CAJA DEL MEDIDOR", "panel-heading", "start");
  addRect(supply, tri ? 480 : 470, 24, tri ? 260 : 320, 310, "panel-cabinet", 9);
  addRect(supply, tri ? 491 : 483, 48, tri ? 238 : 294, 272, "panel-backplate", 4);
  addText(supply, tri ? 492 : 482, 39, "TABLERO PRINCIPAL", "panel-heading", "start");
  addRect(supply, tri ? 496 : 490, 190, tri ? 226 : 280, 24, "din-rail", 3);
  parent.append(supply);
  const group = svgElement("g", {
    class: "panel-assembly",
    transform: "translate(0 340)",
    "aria-label": "Tablero seccional con protecciones sobre riel DIN",
  });
  const cabinetWidth = state.layout?.panelWidth || 950;
  addRect(group, 24, 24, cabinetWidth, 386, "panel-cabinet", 9);
  addRect(group, 40, 45, cabinetWidth - 32, 345, "panel-backplate", 4);
  addText(group, 60, 39, "TABLERO SECCIONAL", "panel-heading", "start");
  addText(group, 60, 57, "PROTECCIONES · VISTA DIDÁCTICA", "panel-subtitle", "start");
  addRect(group, 72, 195, cabinetWidth - 80, 24, "din-rail", 3);
  for (let x = 82; x <= cabinetWidth - 24; x += 24) {
    addRect(group, x, 204, 7, 5, "din-rail-hole", 2);
  }
  addRect(group, 52, 370, cabinetWidth - 60, 15, "panel-wire-duct", 3);
  for (let x = 66; x <= cabinetWidth - 30; x += 18) {
    addLine(group, x, 373, x, 382, "panel-duct-slot");
  }
  for (const [x, y] of [[34, 34], [cabinetWidth + 14, 34], [34, 400], [cabinetWidth + 14, 400]]) {
    addCircle(group, x, y, 3, "panel-fastener");
  }
  parent.append(group);
}

function drawBreaker(group, device) {
  const { width, height } = geometry.breaker;
  addText(group, width / 2, -9, device.name, "device-label");
  drawProtection(group, width, height, device.closed, false);
}

function drawDifferential(group, device) {
  const { width, height } = geometry.differential;
  addText(group, width / 2, -9, device.name, "device-label");
  drawProtection(group, width, height, device.closed, true);
}

function drawProtection(group, width, height, closed, isDifferential) {
  const protection = svgElement("g", {
    class: "protection-illustration",
    role: "img",
    "aria-label": `${isDifferential ? "Diferencial" : "Termomagnética"} bipolar, posición ${closed ? "cerrada" : "abierta"}`,
  });
  addRect(protection, 0, 0, width, height, "breaker-case", 3);
  addRect(protection, 3, 5, width - 6, 43, "breaker-window", 2);
  addRect(protection, 3, height - 48, width - 6, 43, "breaker-window", 2);
  const xs = isDifferential ? [27, 87] : [26, 78];
  const ys = isDifferential ? [19, 240] : [23, 231];
  for (const x of xs) {
    for (const y of ys) {
      addCircle(protection, x, y, 11, "protection-screw");
      addLine(protection, x - 6, y, x + 6, y, "protection-screw-slot");
      addLine(protection, x, y - 6, x, y + 6, "protection-screw-slot");
    }
  }
  addText(protection, xs[0], 45, isDifferential ? "N" : "1", "breaker-marking");
  addText(protection, xs[1], 45, isDifferential ? "1" : "3", "breaker-marking");
  addText(protection, xs[0], height - 35, isDifferential ? "N" : "2", "breaker-marking");
  addText(protection, xs[1], height - 35, isDifferential ? "2" : "4", "breaker-marking");
  addLine(protection, 3, 60, width - 3, 60, "breaker-seam");
  addText(protection, width / 2, 78, isDifferential ? "DIFERENCIAL" : "TERMOMAGNÉTICA", "breaker-marking");
  if (isDifferential) {
    addRect(protection, 11, 92, 33, 17, "breaker-link", 2);
    addText(protection, 27, 104, "TEST", "protection-test-label");
  } else {
    addLine(protection, width / 2, 60, width / 2, height - 48, "breaker-seam");
  }
  const indicatorXs = isDifferential ? [width - 30] : [17, width - 36];
  for (const x of indicatorXs) {
    addRect(protection, x, 94, 19, 13, `protection-indicator${closed ? " is-closed" : ""}`, 1);
  }
  addRect(protection, 10, 138, width - 20, 52, "breaker-toggle-well", 3);
  if (!isDifferential) addLine(protection, width / 2, 138, width / 2, 190, "breaker-seam");
  const handleY = closed ? 142 : 163;
  addRect(protection, 8, handleY, width - 16, 23, "breaker-handle", 3);
  addLine(protection, 15, handleY + 5, width - 15, handleY + 5, "handle-highlight");
  addText(protection, width / 2, handleY + 17, closed ? "I" : "O", "protection-test-label");
  group.append(protection);
  addRect(
    group,
    width / 2 - 30,
    height + 1,
    60,
    14,
    `protection-state-bg${closed ? " is-closed" : ""}`,
    7,
  );
  addText(
    group,
    width / 2,
    height + 11,
    closed ? "CERRADO" : "ABIERTO",
    `protection-state${closed ? " is-closed" : ""}`,
  );
}

function drawWallSwitch(group, device) {
  const isCombination = device.type === "combination";
  const width = geometry[device.type].width;
  const height = geometry[device.type].height;
  addText(group, width / 2, -9, device.name, "device-label");
  drawWallPlate(
    group,
    width,
    height,
    isCombination ? "COMB." : device.closed ? "ON" : "OFF",
    Boolean(device.closed || device.position),
  );
}

function drawCrossSwitch(group, device) {
  const { width, height } = geometry.cross;
  addText(group, width / 2, -9, device.name, "device-label");
  drawWallPlate(group, width, height, "CRUZ", device.position);
}

function drawWallPlate(group, width, height, marking, isOn) {
  const rockerX = width / 2 - 15;
  addRect(group, 5, 0, width - 10, height - 5, "switch-plate", 6);
  addCircle(group, width / 2, 8, 1.8, "plate-screw");
  addLine(group, width / 2 - 1, 8, width / 2 + 1, 8, "screw-slot");
  addCircle(group, width / 2, height - 13, 1.8, "plate-screw");
  addLine(
    group,
    width / 2 - 1,
    height - 13,
    width / 2 + 1,
    height - 13,
    "screw-slot",
  );
  addRect(group, rockerX - 3, 17, 36, 44, "rocker-well", 5);
  addRect(
    group,
    rockerX,
    19,
    30,
    40,
    `switch-rocker${isOn ? " is-on" : ""}`,
    5,
  );
  addLine(group, rockerX + 4, 23, rockerX + 26, 23, "rocker-highlight");
  addLine(group, rockerX + 4, 55, rockerX + 26, 55, "rocker-highlight");
  addText(group, width / 2, height - 2, marking, "device-marking");
}

function drawLamp(group, device, isOn) {
  const { width } = geometry.lamp;
  group.classList.toggle("lamp-group", true);
  group.classList.toggle("is-on", isOn);
  addText(group, width / 2, -9, device.name, "device-label");
  group.append(svgElement("circle", { cx: width / 2, cy: 52, r: 52, class: "lamp-glow" }));
  group.append(
    svgElement("path", {
      d: "M52 8c-21 0-36 16-36 38 0 18 9 30 19 41 4 5 6 10 6 16h22c0-6 2-11 6-16 10-11 19-23 19-41C88 24 73 8 52 8Z",
      class: "lamp-bulb",
    }),
  );
  addRect(group, 38, 101, 28, 11, "lamp-neck", 4);
  group.append(
    svgElement("path", {
      d: "M36 108h32l4 10-3 15-6 9H41l-6-9-3-15 4-10Z",
      class: "lamp-screw",
    }),
  );
  for (const y of [114, 120, 126, 132, 138]) {
    addLine(group, 35, y, 69, y, "lamp-thread");
  }
  addRect(group, 27, 118, 9, 8, "lamp-side-contact", 2);
  addCircle(group, 32, 122, 2.5, "lamp-side-rivet");
  addRect(group, 43, 140, 18, 8, "lamp-contact", 3);
  addCircle(group, width / 2, 97, 3, "lamp-state-dot");
}

function addCircle(parent, cx, cy, r, className, extra = {}) {
  parent.append(svgElement("circle", { cx, cy, r, class: className, ...extra }));
}

function terminalLabelPosition(point, terminalName, device) {
  if (device.type === "meter" || device.type === "meter3") {
    return { x: point.x, y: point.y + 17, anchor: "middle" };
  }
  if (PROTECTION_TYPES.has(device.type)) {
    const isInput = point.y < geometry[device.type].height / 2;
    return {
      x: point.x,
      y: point.y + (isInput ? -10 : -12),
      anchor: "middle",
    };
  }
  if (device.type === "lamp") {
    if (terminalName === "neutral") {
      return {
        x: point.x - 9,
        y: point.y + 3,
        anchor: "end",
      };
    }
    return {
      x: point.x,
      y: point.y + 15,
      anchor: "middle",
    };
  }
  const isLeft =
    point.x === 0 ||
    (device.type === "combination" && device.flipped && point.x === 0);
  return {
    x: point.x + (isLeft ? -8 : 8),
    y: point.y + 3,
    anchor: isLeft ? "end" : "start",
  };
}

function drawTerminals(group, device) {
  const points = terminalOffsets(device);
  for (const terminalName of getTerminalNames(device.type)) {
    const point = points[terminalName];
    const reference = terminalReference(device.id, terminalName);
    const circle = svgElement("circle", {
      cx: point.x,
      cy: point.y,
      r: PROTECTION_TYPES.has(device.type) ? 11 : 6,
      class: `terminal${PROTECTION_TYPES.has(device.type) ? " photo-terminal" : ""}${selectedTerminal === reference ? " is-selected" : ""}`,
      "data-terminal-ref": reference,
      role: "button",
      tabindex: 0,
      "aria-label": `Terminal ${shortTerminalNames[terminalName]} de ${device.name}`,
    });
    group.append(circle);
    const label = terminalLabelPosition(point, terminalName, device);
    group.append(
      svgElement(
        "text",
        {
          x: label.x,
          y: label.y,
          class: "terminal-label",
          "text-anchor": label.anchor,
        },
        shortTerminalNames[terminalName],
      ),
    );
  }
}

function pathForWire(wire) {
  const first = terminalFromReference(wire.from);
  const second = terminalFromReference(wire.to);
  const firstDevice = state.devices.find(({ id }) => id === first.deviceId);
  const secondDevice = state.devices.find(({ id }) => id === second.deviceId);
  if (!firstDevice || !secondDevice) return "";

  const points = [
    terminalPoint(firstDevice, first.terminalName),
    ...wire.via,
    terminalPoint(secondDevice, second.terminalName),
  ];
  if (wire.curved && points.length === 2) {
    const [start, end] = points;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return `M${start.x},${start.y}`;

    let normalX = -dy / length;
    let normalY = dx / length;
    if (
      Math.abs(dx) >= Math.abs(dy)
        ? normalY > 0
        : normalX < 0
    ) {
      normalX *= -1;
      normalY *= -1;
    }

    const offset = Math.min(96, Math.max(42, length * 0.22), length * 0.4);
    const firstControl = {
      x: start.x + dx / 3 + normalX * offset,
      y: start.y + dy / 3 + normalY * offset,
    };
    const secondControl = {
      x: start.x + (dx * 2) / 3 + normalX * offset,
      y: start.y + (dy * 2) / 3 + normalY * offset,
    };
    return `M${start.x},${start.y} C${firstControl.x},${firstControl.y} ${secondControl.x},${secondControl.y} ${end.x},${end.y}`;
  }

  if (wire.curved && points.length > 2) {
    let path = `M${points[0].x},${points[0].y}`;
    for (let index = 1; index < points.length - 1; index += 1) {
      const previous = points[index - 1];
      const corner = points[index];
      const next = points[index + 1];
      const beforeLength = Math.hypot(corner.x - previous.x, corner.y - previous.y);
      const afterLength = Math.hypot(next.x - corner.x, next.y - corner.y);
      const radius = Math.min(34, beforeLength * 0.42, afterLength * 0.42);
      if (radius === 0) {
        path += ` L${corner.x},${corner.y}`;
        continue;
      }

      const before = {
        x: corner.x + ((previous.x - corner.x) * radius) / beforeLength,
        y: corner.y + ((previous.y - corner.y) * radius) / beforeLength,
      };
      const after = {
        x: corner.x + ((next.x - corner.x) * radius) / afterLength,
        y: corner.y + ((next.y - corner.y) * radius) / afterLength,
      };
      path += ` L${before.x},${before.y} Q${corner.x},${corner.y} ${after.x},${after.y}`;
    }
    const end = points[points.length - 1];
    return `${path} L${end.x},${end.y}`;
  }

  return points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
}

function renderWires(views = null, lampStates = null) {
  const circuitViews =
    views ||
    Object.fromEntries(
      getCircuits(state).map((circuit) => [
        circuit.id,
        getCircuitView(state, circuit.id),
      ]),
    );
  const allLampStates = lampStates || getLampStates(state);
  const anyLampOn = Object.values(allLampStates).some(Boolean);
  elements.wireHitLayer.replaceChildren();
  elements.wireLayer.replaceChildren();

  for (const wire of state.wires) {
    const first = terminalFromReference(wire.from);
    const second = terminalFromReference(wire.to);
    const firstDevice = state.devices.find(({ id }) => id === first.deviceId);
    const secondDevice = state.devices.find(({ id }) => id === second.deviceId);
    if (!firstDevice || !secondDevice) continue;
    const path = pathForWire(wire);
    const live =
      wire.circuitId === "general"
        ? anyLampOn
        : Boolean(circuitViews[wire.circuitId]?.lampOn);
    const hitArea = svgElement("path", {
      d: path,
      class: "wire-hit-area",
      "data-wire-id": wire.id,
      "aria-label": "Seleccionar conexión para curvarla o quitarla",
    });
    const visible = svgElement("path", {
      d: path,
      class: `wire wire-${wire.kind}${live ? " is-live" : ""}${selectedWireId === wire.id ? " is-selected" : ""}`,
    });
    elements.wireHitLayer.append(hitArea);
    elements.wireLayer.append(visible);
    if (selectedWireId === wire.id) {
      const bends =
        wire.via.length > 0
          ? wire.via.map((point, index) => ({ point, index }))
          : (() => {
              const start = terminalPoint(firstDevice, first.terminalName);
              const end = terminalPoint(secondDevice, second.terminalName);
              return [{
                point: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
                index: 0,
              }];
            })();
      for (const { point, index } of bends) {
        elements.wireLayer.append(
          svgElement("circle", {
            cx: point.x,
            cy: point.y,
            r: 8,
            class: "wire-bend-handle",
            "data-wire-id": wire.id,
            "data-wire-bend": index,
            role: "slider",
            tabindex: 0,
            "aria-label": "Arrastrar para mover la curva del cable",
          }),
        );
      }
    }
  }
  if (selectedTerminal && draftWirePoints.length > 0) {
    const { deviceId, terminalName } = terminalFromReference(selectedTerminal);
    const device = state.devices.find(({ id }) => id === deviceId);
    const points = [terminalPoint(device, terminalName), ...draftWirePoints];
    elements.wireLayer.append(svgElement("polyline", {
      points: points.map(({ x, y }) => `${x},${y}`).join(" "),
      class: "wire-draft",
    }));
    for (const point of draftWirePoints) {
      elements.wireLayer.append(svgElement("circle", {
        cx: point.x, cy: point.y, r: 6, class: "wire-draft-point",
      }));
    }
  }
}

function renderDevices(lampStates, loadStates) {
  elements.deviceLayer.replaceChildren();
  for (const device of state.devices) {
    if (device.type === "lamp") continue;
    elements.deviceLayer.append(componentGroup(device, lampStates, loadStates));
  }
}

function renderLamps(lampStates) {
  elements.lampLayer.replaceChildren();
  for (const device of state.devices) {
    if (device.type === "lamp") {
      elements.lampLayer.append(componentGroup(device, lampStates));
    }
  }
}

function renderLampConnectionStubs(views = null, lampStates = null) {
  elements.lampConnectionLayer.replaceChildren();
  const circuitViews =
    views ||
    Object.fromEntries(
      getCircuits(state).map((circuit) => [
        circuit.id,
        getCircuitView(state, circuit.id),
      ]),
    );
  const allLampStates = lampStates || getLampStates(state);
  const anyLampOn = Object.values(allLampStates).some(Boolean);

  for (const wire of state.wires) {
    const first = terminalFromReference(wire.from);
    const second = terminalFromReference(wire.to);
    for (const [deviceRef, otherRef, from] of [
      [first, second, true],
      [second, first, false],
    ]) {
      const device = state.devices.find(({ id }) => id === deviceRef.deviceId);
      if (device?.type !== "lamp") continue;
      const otherDevice = state.devices.find(({ id }) => id === otherRef.deviceId);
      if (!otherDevice) continue;

      const point = terminalPoint(device, deviceRef.terminalName);
      const otherPoint = from
        ? wire.via[0] || terminalPoint(otherDevice, otherRef.terminalName)
        : wire.via[wire.via.length - 1] ||
          terminalPoint(otherDevice, otherRef.terminalName);
      const length = Math.hypot(otherPoint.x - point.x, otherPoint.y - point.y);
      if (length === 0) continue;
      const stubLength = Math.min(20, length);
      const endX = point.x + ((otherPoint.x - point.x) / length) * stubLength;
      const endY = point.y + ((otherPoint.y - point.y) / length) * stubLength;
      const live =
        wire.circuitId === "general"
          ? anyLampOn
          : Boolean(circuitViews[wire.circuitId]?.lampOn);
      elements.lampConnectionLayer.append(
        svgElement("path", {
          d: `M${point.x},${point.y} L${endX},${endY}`,
          class: `wire wire-${wire.kind}${live ? " is-live" : ""}${selectedWireId === wire.id ? " is-selected" : ""}`,
        }),
      );
    }
  }
}

function renderTerminalLayer() {
  elements.terminalLayer.replaceChildren();
  for (const device of state.devices) {
    const group = svgElement("g", {
      "data-device-terminals": device.id,
      transform: `translate(${device.x} ${device.y})`,
    });
    drawTerminals(group, device);
    elements.terminalLayer.append(group);
  }
}

function plugPosition(device) {
  const socket = state.devices.find(({ id }) => id === device.plug.socketId);
  return socket ? { x: socket.x + 55, y: socket.y + 35 } : device.plug;
}

function renderPlugs() {
  elements.plugLayer.replaceChildren();
  for (const device of state.devices.filter(({ plug }) => plug)) {
    const point = plugPosition(device);
    const start = { x: device.x + geometry[device.type].width, y: device.y + 50 };
    elements.plugLayer.append(svgElement("path", {
      d: `M${start.x},${start.y} C${start.x + 40},${start.y} ${point.x - 40},${point.y} ${point.x},${point.y}`,
      class: "plug-cord",
    }));
    const group = svgElement("g", {
      transform: `translate(${point.x} ${point.y}) scale(${1 / zoomScale})`,
      class: "plug",
      "data-plug": device.id,
      role: "button",
      "aria-label": `Ficha de ${device.name}. ${device.plug.socketId ? "Enchufada; arrastrá para desenchufar." : "Arrastrá hasta un tomacorriente."}`,
    });
    group.append(svgElement("title", {}, `Ficha de ${device.name}`));
    group.append(svgElement("rect", { x: -14, y: -14, width: 28, height: 28, class: "plug-hit-area" }));
    group.append(svgElement("rect", { x: -10, y: -9, width: 20, height: 20, rx: 5, class: "plug-body" }));
    for (const [x1, y1, x2, y2] of [[-5, -9, -8, -15], [5, -9, 8, -15], [0, -9, 0, -17]]) {
      group.append(svgElement("line", { x1, y1, x2, y2, class: "plug-pin" }));
    }
    if (device.plug.socketId) {
      group.append(svgElement("circle", { cx: 7, cy: 7, r: 3, class: "plug-connected" }));
    }
    elements.plugLayer.append(group);
  }
}

function socketAtPoint(point) {
  const matrix = elements.svg.getScreenCTM();
  const screen = (x, y) => ({
    x: matrix.a * x + matrix.c * y + matrix.e,
    y: matrix.b * x + matrix.d * y + matrix.f,
  });
  const target = screen(point.x, point.y);
  let closest = null;
  let bestDistance = Infinity;
  for (const device of state.devices.filter(({ type }) => type === "socket")) {
    const topLeft = screen(device.x, device.y);
    const bottomRight = screen(device.x + geometry.socket.width, device.y + geometry.socket.height);
    if (target.x < topLeft.x - 10 || target.x > bottomRight.x + 10 ||
        target.y < topLeft.y - 10 || target.y > bottomRight.y + 10) continue;
    const center = screen(device.x + 55, device.y + 50);
    const distance = Math.hypot(target.x - center.x, target.y - center.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      closest = device;
    }
  }
  return closest;
}

function contactReference(probe) {
  if (!probe.contact) return null;
  if (probe.contact.kind === "terminal") {
    const ref = terminalFromReference(probe.contact.ref);
    if (!state.devices.some(({ id }) => id === ref.deviceId)) {
      probe.contact = null;
      return null;
    }
    return probe.contact.ref;
  }
  const wire = state.wires.find(({ id }) => id === probe.contact.id);
  if (!wire) {
    probe.contact = null;
    return null;
  }
  return wire.from;
}

function probePosition(probe) {
  if (!contactReference(probe)) return { x: probe.x, y: probe.y };
  if (probe.contact.kind === "terminal") {
    const { deviceId, terminalName } = terminalFromReference(probe.contact.ref);
    const device = state.devices.find(({ id }) => id === deviceId);
    const point = terminalPoint(device, terminalName);
    probe.x = point.x;
    probe.y = point.y;
    return point;
  }
  const path = elements.wireHitLayer.querySelector(`[data-wire-id="${probe.contact.id}"]`);
  if (!path) return { x: probe.x, y: probe.y };
  const point = path.getPointAtLength(path.getTotalLength() * probe.contact.fraction);
  probe.x = point.x;
  probe.y = point.y;
  return { x: point.x, y: point.y };
}

function contactDescription(contact) {
  if (contact.kind === "wire") return `el cable ${contact.id}`;
  const { deviceId, terminalName } = terminalFromReference(contact.ref);
  const device = state.devices.find(({ id }) => id === deviceId);
  return `el borne ${shortTerminalNames[terminalName]} de ${device.name}`;
}

function contactAtPoint(point) {
  const matrix = elements.svg.getScreenCTM();
  const screenPoint = (x, y) => ({
    x: matrix.a * x + matrix.c * y + matrix.e,
    y: matrix.b * x + matrix.d * y + matrix.f,
  });
  const target = screenPoint(point.x, point.y);
  let closest = null;
  let distance = 18;
  for (const device of state.devices) {
    for (const terminalName of getTerminalNames(device.type)) {
      const point = terminalPoint(device, terminalName);
      const screen = screenPoint(point.x, point.y);
      const current = Math.hypot(target.x - screen.x, target.y - screen.y);
      if (current < distance) {
        distance = current;
        closest = { kind: "terminal", ref: terminalReference(device.id, terminalName) };
      }
    }
  }
  if (closest) return closest;
  distance = 12;
  for (const wire of state.wires) {
    const path = elements.wireHitLayer.querySelector(`[data-wire-id="${wire.id}"]`);
    if (!path) continue;
    const length = path.getTotalLength();
    const steps = Math.max(1, Math.ceil(length * zoomScale / 6));
    for (let i = 0; i <= steps; i++) {
      const point = path.getPointAtLength(length * i / steps);
      const screen = screenPoint(point.x, point.y);
      const current = Math.hypot(target.x - screen.x, target.y - screen.y);
      if (current < distance) {
        distance = current;
        closest = { kind: "wire", id: wire.id, fraction: i / steps };
      }
    }
  }
  return closest;
}

function meterResult() {
  if (meterMode === "current") {
    if (!meterWireId || !state.wires.some(({ id }) => id === meterWireId)) {
      meterWireId = null;
      return { display: "— A", help: "Seleccioná un cable para insertar el amperímetro en serie. Usá el zoom si hace falta." };
    }
    const result = measureCurrent(state, meterWireId);
    const wire = state.wires.find(({ id }) => id === meterWireId);
    const endpoint = (ref) => {
      const { deviceId, terminalName } = terminalFromReference(ref);
      const device = state.devices.find(({ id }) => id === deviceId);
      return `${device.name} (${shortTerminalNames[terminalName]})`;
    };
    return result.error
      ? { display: "NO DISPONIBLE", help: result.error }
      : { display: `${result.value.toFixed(3)} A`, help: `En serie: ${endpoint(wire.from)} → ${endpoint(wire.to)}. Modelo ideal.` };
  }
  const red = contactReference(probes.red);
  const black = contactReference(probes.black);
  if (!red || !black) {
    return { display: "—", help: "Arrastrá las puntas roja y negra hasta bornes o cables." };
  }
  const result = meterMode === "voltage"
    ? measureVoltage(state, red, black)
    : measureContinuity(state, red, black);
  if (result.error) return { display: "NO DISPONIBLE", help: result.error };
  return meterMode === "voltage"
    ? { display: `${result.value.toFixed(1)} V`, help: "Tensión alterna eficaz, modelo didáctico de 220 V." }
    : { display: result.value ? "CONTINUIDAD" : "SIN CONTINUIDAD", help: "Continuidad de conductores y contactos ideales; no mide resistencia de cargas." };
}

function renderMultimeter() {
  const result = meterResult();
  elements.meterReading.textContent = result.display;
  elements.floatingReading.textContent = result.display;
  elements.floatingHelp.textContent = result.help;
  elements.floatingMeter.hidden = !meterVisible;
  elements.meterHelp.textContent = result.help;
  elements.toggleMeter.textContent = meterVisible ? "Ocultar multímetro" : "Mostrar multímetro";
  elements.multimeterLayer.replaceChildren();
  if (!meterVisible) return;
  const layer = elements.multimeterLayer;
  addRect(layer, 990, 50, 165, 190, "instrument-body", 12);
  addText(layer, 1072, 70, "MULTÍMETRO", "instrument-text");
  addRect(layer, 1002, 81, 141, 40, "instrument-display", 3);
  addText(layer, 1072, 107, result.display.slice(0, 15), "instrument-text");
  addText(layer, 1072, 150, meterMode === "voltage" ? "V ~" : meterMode === "current" ? "A ~" : "CONT.", "instrument-text");
  for (const [name, probe] of Object.entries(probes)) {
    const point = probePosition(probe);
    const startX = name === "red" ? 1115 : 1030;
    const scale = 1 / zoomScale;
    const side = name === "red" ? -12 : 12;
    const direction = point.y * zoomScale < 42 ? -1 : 1;
    const handleY = point.y - direction * 30 * scale;
    const handleX = point.x + side * scale;
    layer.append(svgElement("path", {
      d: `M${startX},230 C${startX},280 ${handleX},${handleY + 45} ${handleX},${handleY}`,
      class: `probe-lead ${name}`,
    }));
    const handle = svgElement("g", {
      transform: `translate(${point.x} ${point.y}) scale(${scale} ${direction * scale})`,
      class: "meter-probe",
      "data-probe": name,
      role: "button",
      "aria-label": `Punta ${name === "red" ? "roja" : "negra"}; arrastrar hasta un borne o cable`,
    });
    handle.append(svgElement("rect", {
      x: side - 11, y: -38, width: 22, height: 27, class: "probe-hit-area",
    }));
    handle.append(svgElement("rect", {
      x: side - 3, y: -30, width: 6, height: 20, rx: 3, class: `probe-handle ${name}`,
    }));
    handle.append(svgElement("path", {
      d: `M${side - 1.6},-10 L${side + 1.6},-10 L0,0 Z`, class: "probe-tip",
    }));
    layer.append(handle);
  }
}

function renderPowerEditor() {
  const device = state.devices.find(({ id }) => id === selectedDeviceId);
  const editable = device && loadDefaults[device.type];
  elements.powerInput.disabled = !editable;
  elements.powerSave.disabled = !editable;
  elements.powerLabel.textContent = editable
    ? `${device.name}: potencia nominal (W)`
    : "Seleccioná una lámpara o carga";
  elements.powerInput.value = editable ? device.powerW : "";
}

function applyZoom(scale, keepCenter = false) {
  const previousScale = zoomScale;
  const centerX =
    (elements.viewport.scrollLeft + elements.viewport.clientWidth / 2) /
    previousScale;
  const centerY =
    (elements.viewport.scrollTop + elements.viewport.clientHeight / 2) /
    previousScale;
  zoomScale = Math.min(1.75, Math.max(0.15, scale));
  elements.svg.style.width = `${schematicDimensions.width * zoomScale}px`;
  elements.svg.style.height = `${schematicDimensions.height * zoomScale}px`;
  elements.zoomLabel.textContent = `${Math.round(zoomScale * 100)}%`;
  elements.zoomOut.disabled = zoomScale <= 0.15;
  elements.zoomIn.disabled = zoomScale >= 1.75;
  renderPlugs();
  renderMultimeter();

  if (keepCenter) {
    elements.viewport.scrollLeft =
      centerX * zoomScale - elements.viewport.clientWidth / 2;
    elements.viewport.scrollTop =
      centerY * zoomScale - elements.viewport.clientHeight / 2;
  } else {
    elements.viewport.scrollLeft = 0;
    elements.viewport.scrollTop = 0;
  }
}

function fitZoomToViewport() {
  const widthScale =
    elements.viewport.clientWidth / schematicDimensions.width;
  const heightScale =
    elements.viewport.clientHeight / schematicDimensions.height;
  applyZoom(Math.min(widthScale, heightScale, 1));
}

function render() {
  const isTri = state.devices.some(({ type }) => type === "source3");
  document.querySelectorAll(".legend-tri").forEach((el) => { el.hidden = !isTri; });
  const fault = resolveShortCircuit(state);
  state = fault.state;
  if (fault.detected) {
    elements.faultAlert.hidden = false;
    const protections = fault.tripped.map(({ name }) => name).join(", ");
    elements.faultMessage.textContent = fault.isolated
      ? `Se abrió: ${protections}. Quitá la conexión defectuosa antes de rearmar.`
      : `${protections ? `Se abrió: ${protections}. ` : ""}La falla no pudo aislarse con las termomagnéticas disponibles. Quitá la conexión defectuosa.`;
  }
  elements.dismissFault.disabled = !elements.faultAlert.hidden && hasShortCircuit(state);
  const views = Object.fromEntries(
    getCircuits(state).map((circuit) => [
      circuit.id,
      getCircuitView(state, circuit.id),
    ]),
  );
  const lampStates = getLampStates(state);
  const lightsOn = Object.values(lampStates).filter(Boolean).length;
  const lampCount = Object.keys(lampStates).length;

  const faultActive = hasShortCircuit(state);
  elements.simulationStatus.dataset.state = faultActive || !elements.faultAlert.hidden ? "fault" : lightsOn > 0 ? "on" : "off";
  elements.houseStatus.textContent =
    faultActive
      ? "Cortocircuito no aislado"
      : !elements.faultAlert.hidden
        ? "Protección disparada"
      : lightsOn === 0
      ? "Simulación lista · luces apagadas"
      : `${lightsOn} de ${lampCount} lámparas encendidas`;

  elements.panelLayer.replaceChildren();
  drawPanel(elements.panelLayer);
  renderDevices(lampStates, getLoadStates(state));
  renderWires(views, lampStates);
  renderLamps(lampStates);
  renderLampConnectionStubs(views, lampStates);
  renderTerminalLayer();
  renderPlugs();
  renderMultimeter();
  renderPowerEditor();
  elements.editorHint.textContent = hintMessage;
  const selectedWire = state.wires.find(({ id }) => id === selectedWireId);
  elements.curveWire.disabled = !selectedWire;
  elements.curveWire.textContent = selectedWire?.curved
    ? "Enderezar cable"
    : "Curvar cable";
  elements.curveWire.setAttribute("aria-pressed", String(Boolean(selectedWire?.curved)));
  elements.removeWire.disabled = !selectedWire;
  elements.removeDevice.disabled =
    !selectedDeviceId ||
    isSourceType(state.devices.find(({ id }) => id === selectedDeviceId)?.type);
  elements.cancelWire.disabled = !selectedTerminal;
  elements.svg.classList.toggle("is-connecting", Boolean(selectedTerminal));
}

function setHint(message) {
  hintMessage = message;
  elements.editorHint.textContent = message;
}

function clearDraftWire() {
  selectedTerminal = null;
  draftWirePoints = [];
}

function cancelDraftWire() {
  clearDraftWire();
  setHint("Trazado de cable cancelado.");
  render();
}

function handleTerminalSelection(reference) {
  selectedDeviceId = null;
  selectedWireId = null;
  if (!selectedTerminal) {
    selectedTerminal = reference;
    draftWirePoints = [];
    const { deviceId, terminalName } = terminalFromReference(reference);
    const device = state.devices.find(({ id }) => id === deviceId);
    setHint(
      `Terminal ${shortTerminalNames[terminalName]} de ${device.name} seleccionado. Marcá puntos en el esquema y elegí el borne de destino.`,
    );
    render();
    elements.svg.focus({ preventScroll: true });
    return;
  }

  if (selectedTerminal === reference) {
    cancelDraftWire();
    return;
  }

  try {
    state = connectTerminals(state, selectedTerminal, reference, draftWirePoints);
    clearDraftWire();
    selectedWireId = null;
    setHint("Conexión agregada. Probá las llaves para ver cómo responde el circuito.");
    render();
  } catch (error) {
    setHint(error.message);
  }
}

function toSchematicPoint(event) {
  const point = elements.svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(elements.svg.getScreenCTM().inverse());
}

function pointerDown(event) {
  const probe = event.target.closest("[data-probe]");
  if (probe) {
    event.preventDefault();
    clearDraftWire();
    const name = probe.dataset.probe;
    const position = probePosition(probes[name]);
    const pointer = toSchematicPoint(event);
    probes[name].x = position.x;
    probes[name].y = position.y;
    probes[name].contact = null;
    meterWireId = null;
    drag = {
      kind: "probe", name, pointerId: event.pointerId,
      offsetX: pointer.x - position.x, offsetY: pointer.y - position.y,
    };
    if (event.isTrusted && elements.svg.setPointerCapture) {
      elements.svg.setPointerCapture(event.pointerId);
    }
    return;
  }
  const plug = event.target.closest("[data-plug]");
  if (plug) {
    event.preventDefault();
    const device = state.devices.find(({ id }) => id === plug.dataset.plug);
    const position = plugPosition(device);
    const pointer = toSchematicPoint(event);
    selectedDeviceId = device.id;
    selectedWireId = null;
    clearDraftWire();
    drag = {
      kind: "plug", deviceId: device.id, pointerId: event.pointerId,
      offsetX: pointer.x - position.x, offsetY: pointer.y - position.y,
      startClientX: event.clientX, startClientY: event.clientY, moved: false,
    };
    if (event.isTrusted && elements.svg.setPointerCapture) {
      elements.svg.setPointerCapture(event.pointerId);
    }
    return;
  }
  const terminal = event.target.closest("[data-terminal-ref]");
  if (terminal) {
    event.preventDefault();
    handleTerminalSelection(terminal.dataset.terminalRef);
    return;
  }

  if (selectedTerminal) {
    drag = {
      kind: "draft-point",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      point: toSchematicPoint(event),
      moved: false,
    };
    return;
  }

  const bendHandle = event.target.closest("[data-wire-bend]");
  if (bendHandle) {
    event.preventDefault();
    selectedWireId = bendHandle.dataset.wireId;
    selectedDeviceId = null;
    clearDraftWire();
    drag = {
      kind: "wire-bend",
      wireId: selectedWireId,
      bendIndex: Number(bendHandle.dataset.wireBend),
      pointerId: event.pointerId,
    };
    if (event.isTrusted && elements.svg.setPointerCapture) {
      elements.svg.setPointerCapture(event.pointerId);
    }
    return;
  }

  const wire = event.target.closest("[data-wire-id]");
  if (wire) {
    selectedWireId = wire.dataset.wireId;
    selectedDeviceId = null;
    clearDraftWire();
    if (meterMode === "current") selectCurrentWire(selectedWireId);
    setHint(meterMode === "current"
      ? "Amperímetro insertado virtualmente en el cable seleccionado."
      : "Conexión seleccionada. Podés curvarla o quitarla.");
    render();
    elements.svg.focus({ preventScroll: true });
    return;
  }

  const group = event.target.closest("[data-device-id]");
  if (!group) {
    if (selectedDeviceId || selectedWireId || selectedTerminal) {
      selectedDeviceId = null;
      selectedWireId = null;
      clearDraftWire();
      setHint("Selección cancelada.");
      render();
    }
    return;
  }

  const device = state.devices.find(({ id }) => id === group.dataset.deviceId);
  selectedDeviceId = device.id;
  selectedWireId = null;
  clearDraftWire();
  const point = toSchematicPoint(event);
  drag = {
    kind: "device",
    deviceId: device.id,
    group,
    pointerId: event.pointerId,
    startX: point.x,
    startY: point.y,
    originX: device.x,
    originY: device.y,
    moved: false,
  };
  if (event.isTrusted && elements.svg.setPointerCapture) {
    elements.svg.setPointerCapture(event.pointerId);
  }
  event.preventDefault();
}

function pointerMove(event) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  if (drag.kind === "plug") {
    if (!drag.moved && Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY) < 5) return;
    drag.moved = true;
    const point = toSchematicPoint(event);
    state = movePlug(state, drag.deviceId, point.x - drag.offsetX, point.y - drag.offsetY);
    render();
    return;
  }
  if (drag.kind === "probe") {
    const point = toSchematicPoint(event);
    probes[drag.name].x = point.x - drag.offsetX;
    probes[drag.name].y = point.y - drag.offsetY;
    renderMultimeter();
    return;
  }
  if (drag.kind === "draft-point") {
    if (Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY) > 8) {
      drag.moved = true;
    }
    return;
  }
  const point = toSchematicPoint(event);
  if (drag.kind === "wire-bend") {
    state = moveWireBend(state, drag.wireId, drag.bendIndex, point.x, point.y);
    renderWires();
    renderLampConnectionStubs();
    renderPlugs();
    renderMultimeter();
    return;
  }
  const dx = point.x - drag.startX;
  const dy = point.y - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;

  drag.moved = true;
  state = moveDevice(
    state,
    drag.deviceId,
    Math.round((drag.originX + dx) / 12) * 12,
    Math.round((drag.originY + dy) / 12) * 12,
  );
  drag.group.setAttribute(
    "transform",
    `translate(${state.devices.find(({ id }) => id === drag.deviceId).x} ${state.devices.find(({ id }) => id === drag.deviceId).y})`,
  );
  elements.terminalLayer
    .querySelector(`[data-device-terminals="${drag.deviceId}"]`)
    ?.setAttribute(
      "transform",
      `translate(${state.devices.find(({ id }) => id === drag.deviceId).x} ${state.devices.find(({ id }) => id === drag.deviceId).y})`,
    );
  renderWires();
  renderLampConnectionStubs();
  renderPlugs();
  renderMultimeter();
}

function pointerUp(event) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const dragged = drag;
  drag = null;
  if (dragged.kind === "plug") {
    if (!dragged.moved) {
      setHint("Arrastrá la ficha hasta un tomacorriente o fuera de él para desenchufar.");
      render();
      return;
    }
    const pointer = toSchematicPoint(event);
    const point = { x: pointer.x - dragged.offsetX, y: pointer.y - dragged.offsetY };
    state = movePlug(state, dragged.deviceId, point.x, point.y);
    const socket = socketAtPoint(point);
    if (socket) {
      try {
        state = connectPlug(state, dragged.deviceId, socket.id);
        setHint("Ficha enchufada. Arrastrala fuera del toma para desenchufar.");
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        setHint(`${error.message} La ficha quedó desenchufada.`);
      }
    } else {
      setHint("Ficha desenchufada.");
    }
    render();
    return;
  }
  if (dragged.kind === "probe") {
    const pointer = toSchematicPoint(event);
    const point = { x: pointer.x - dragged.offsetX, y: pointer.y - dragged.offsetY };
    const probe = probes[dragged.name];
    probe.x = point.x;
    probe.y = point.y;
    probe.contact = contactAtPoint(point);
    setHint(probe.contact
      ? `Punta ${dragged.name === "red" ? "roja" : "negra"} apoyada en ${contactDescription(probe.contact)}.`
      : "Punta libre: acercala a un borne o cable para medir.");
    render();
    return;
  }
  if (dragged.kind === "draft-point") {
    if (!dragged.moved && selectedTerminal) {
      draftWirePoints.push({ x: Math.round(dragged.point.x), y: Math.round(dragged.point.y) });
      setHint("Punto agregado. Marcá otro punto o elegí el borne de destino; usá Cancelar trazado para empezar de nuevo.");
      render();
    }
    return;
  }
  if (dragged.kind === "wire-bend") {
    setHint("Curva del cable actualizada.");
    render();
    return;
  }

  if (!dragged.moved) {
    const device = state.devices.find(({ id }) => id === dragged.deviceId);
    if (TOGGLE_TYPES.has(device.type)) {
      state = toggleDevice(state, device.id);
      setHint(`${device.name}: estado actualizado.`);
    } else if (isSourceType(device.type)) {
      setHint("La alimentación principal no se puede eliminar.");
    }
  } else {
    setHint("Componente movido. Las conexiones acompañan sus terminales.");
  }
  elements.svg.focus({ preventScroll: true });
  render();
}

function defaultPlacement(type) {
  const { width, height } = geometry[type];
  const footprintHeight = Math.max(height, plugTypes.includes(type) ? 225 : 0);
  const occupied = [
    { x: 164, y: 24, width: 212, height: 284 },
    { x: 470, y: 24, width: 320, height: 310 },
    { x: 24, y: 364, width: 950, height: 386 },
    { x: 990, y: 50, width: 165, height: 190 },
    ...state.devices.map((device) => ({
      x: device.x,
      y: device.y,
      width: geometry[device.type].width,
      height: geometry[device.type].height,
    })),
    ...state.devices.filter(({ plug }) => plug && !plug.socketId).map((device) => ({
      x: device.plug.x - 20 / zoomScale,
      y: device.plug.y - 20 / zoomScale,
      width: 40 / zoomScale,
      height: 40 / zoomScale,
    })),
  ];
  const overlaps = (x, y, item) =>
    x < item.x + item.width + 12 && x + width + 12 > item.x &&
    y < item.y + item.height + 12 && y + footprintHeight + 12 > item.y;
  for (let y = 24; y + footprintHeight <= schematicDimensions.height - 24; y += 24) {
    for (let x = 24; x + width <= schematicDimensions.width - 24; x += 24) {
      if (!occupied.some((item) => overlaps(x, y, item))) return { x, y };
    }
  }
  return null;
}

function addPaletteDevice(type, x, y) {
  const dropped = Number.isFinite(x) && Number.isFinite(y);
  const position =
    dropped
      ? { x, y }
      : defaultPlacement(type);
  if (!position) {
    setHint("No hay espacio libre para agregar el componente. Mové otros o arrastralo a la grilla.");
    elements.editorHint.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  selectedDeviceId = `component-${state.nextDeviceId}`;
  selectedWireId = null;
  clearDraftWire();
  state = addDevice(state, type, position.x, position.y);
  setHint(
    state.devices.find(({ id }) => id === selectedDeviceId).plug
      ? `${typeNames[type]} agregado. Arrastrá su ficha a un toma o conectá sus terminales.`
      : `${typeNames[type]} agregado. Arrastralo a la grilla y conectá sus terminales.`,
  );
  render();
  if (!dropped) {
    const { width, height } = geometry[type];
    elements.viewport.scrollLeft = Math.max(0, (position.x + width / 2) * zoomScale - elements.viewport.clientWidth / 2);
    elements.viewport.scrollTop = Math.max(0, (position.y + height / 2) * zoomScale - elements.viewport.clientHeight / 2);
    elements.viewport.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

function removeSelectedDevice() {
  if (!selectedDeviceId) return;
  const device = state.devices.find(({ id }) => id === selectedDeviceId);
  if (!device || isSourceType(device.type)) return;
  state = removeDevice(state, device.id);
  selectedDeviceId = null;
  clearDraftWire();
  selectedWireId = null;
  setHint(`${device.name} y sus conexiones fueron eliminados.`);
  render();
  elements.svg.focus({ preventScroll: true });
}

let lastPaletteDragAt = 0;
document.querySelectorAll("[data-add-type]").forEach((button) => {
  button.draggable = true;
  button.addEventListener("dragstart", (event) => {
    lastPaletteDragAt = Date.now();
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("text/plain", button.dataset.addType);
  });
  button.addEventListener("dragend", () => {
    lastPaletteDragAt = Date.now();
  });
  button.addEventListener("click", () => {
    if (Date.now() - lastPaletteDragAt < 500) return;
    addPaletteDevice(button.dataset.addType);
  });
});

elements.viewport.addEventListener("dragover", (event) => {
  event.preventDefault();
  elements.viewport.classList.add("is-drop-target");
});
elements.viewport.addEventListener("dragleave", (event) => {
  if (!elements.viewport.contains(event.relatedTarget)) {
    elements.viewport.classList.remove("is-drop-target");
  }
});
elements.viewport.addEventListener("drop", (event) => {
  event.preventDefault();
  elements.viewport.classList.remove("is-drop-target");
  const type = event.dataTransfer.getData("text/plain");
  if (!typeNames[type] || isSourceType(type) || type === "meter3") return;
  const point = toSchematicPoint(event);
  addPaletteDevice(
    type,
    Math.round(point.x / 12) * 12,
    Math.round(point.y / 12) * 12,
  );
});

elements.svg.addEventListener("pointerdown", pointerDown);
elements.svg.addEventListener("pointermove", pointerMove);
elements.svg.addEventListener("pointerup", pointerUp);
elements.svg.addEventListener("pointercancel", () => {
  if (!drag) return;
  if (drag.kind === "plug" && drag.moved) setHint("Ficha desenchufada; arrastrala a un toma para conectarla.");
  drag = null;
  render();
});

elements.zoomIn.addEventListener("click", () => {
  fitZoomEnabled = false;
  applyZoom(zoomScale * 1.2, true);
});
elements.zoomOut.addEventListener("click", () => {
  fitZoomEnabled = false;
  applyZoom(zoomScale / 1.2, true);
});
elements.zoomFit.addEventListener("click", () => {
  fitZoomEnabled = true;
  fitZoomToViewport();
});
window.addEventListener("resize", () => {
  if (fitZoomEnabled) fitZoomToViewport();
});
new ResizeObserver(() => {
  if (fitZoomEnabled) fitZoomToViewport();
}).observe(elements.viewport);

elements.svg.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selectedTerminal) {
    event.preventDefault();
    cancelDraftWire();
    return;
  }
  if (event.key === "Enter" || event.key === " ") {
    const terminal = event.target.closest("[data-terminal-ref]");
    if (terminal) {
      event.preventDefault();
      handleTerminalSelection(terminal.dataset.terminalRef);
      return;
    }
    const group = event.target.closest("[data-device-id]");
    if (group) {
      const device = state.devices.find(({ id }) => id === group.dataset.deviceId);
      selectedDeviceId = device.id;
      selectedWireId = null;
      clearDraftWire();
      if (TOGGLE_TYPES.has(device.type)) {
        state = toggleDevice(state, device.id);
      }
      event.preventDefault();
      render();
      elements.svg.focus({ preventScroll: true });
    }
  }

  if (event.key === "Delete" && selectedWireId) {
    state = disconnectWire(state, selectedWireId);
    selectedWireId = null;
    setHint("Conexión eliminada.");
    render();
  } else if (event.key === "Delete" && selectedDeviceId) {
    event.preventDefault();
    removeSelectedDevice();
  }
});

elements.removeWire.addEventListener("click", () => {
  if (!selectedWireId) return;
  state = disconnectWire(state, selectedWireId);
  selectedWireId = null;
  setHint("Conexión eliminada.");
  render();
});

elements.removeDevice.addEventListener("click", removeSelectedDevice);
elements.cancelWire.addEventListener("click", cancelDraftWire);

function selectCurrentWire(wireId) {
  const wire = state.wires.find(({ id }) => id === wireId);
  if (!wire) return;
  meterWireId = wireId;
  probes.red.contact = { kind: "terminal", ref: wire.from };
  probes.black.contact = { kind: "terminal", ref: wire.to };
}

elements.meterMode.addEventListener("change", () => {
  meterMode = elements.meterMode.value;
  meterWireId = null;
  if (meterMode === "current" && selectedWireId) selectCurrentWire(selectedWireId);
  renderMultimeter();
});
elements.toggleMeter.addEventListener("click", () => {
  meterVisible = !meterVisible;
  renderMultimeter();
});
elements.dismissFault.addEventListener("click", () => {
  if (!hasShortCircuit(state)) {
    elements.faultAlert.hidden = true;
    render();
  }
});
elements.powerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const power = Number(elements.powerInput.value);
  try {
    state = setDevicePower(state, selectedDeviceId, power);
    elements.powerMessage.textContent = "Potencia actualizada.";
    render();
  } catch (error) {
    elements.powerMessage.textContent = error.message;
  }
});

elements.curveWire.addEventListener("click", () => {
  if (!selectedWireId) return;
  state = toggleWireCurve(state, selectedWireId);
  const wire = state.wires.find(({ id }) => id === selectedWireId);
  setHint(wire.curved ? "Curva suave activada para este cable." : "Cable enderezado.");
  render();
});

elements.resetButton.addEventListener("click", () => {
  state = resetProtections(state);
  setHint("Protecciones rearmadas. Las posiciones de las llaves no cambiaron.");
  render();
});

render();
if (cadImport) {
  elements.svg.setAttribute("viewBox", `0 0 ${schematicDimensions.width} ${schematicDimensions.height}`);
  const crumb = document.getElementById('crumbProyecto');
  if (crumb) crumb.textContent = 'Proyecto CAD: ' + (cadImport.nombre || 'sin nombre');
  if (state.meta?.avisos?.length) setHint(state.meta.avisos.join(' '));
}
