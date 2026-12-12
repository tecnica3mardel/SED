// import-cad.js — arma un estado del simulador a partir de un proyecto del CAD
// (https://hectorallotecnica3mdp.github.io/cad-electrico-domiciliario/).
//
// Formato de entrada (descriptor v1):
//   { v: 1, nombre: "Casa", circuitos: [
//       { id, nombre, tipo: "IUG"|"TUG"|"TUE", proteccion: 16,
//         puntos: [{ id, tipo: "luz"|"interruptor"|"combinacion"|"toma1"|"toma2"|"aire"|"cocina", x, y, nombre? }] } ] }
// Descriptor v2 (opcional): { v: 2, sistema: "mono"|"tri", general: 40, diferencial: 63,
//   circuitos: [{ ..., fase: "R"|"S"|"T" }] }. Con sistema "tri" se arma un tablero trifásico:
//   alimentación 3F+N, medidor trifásico, interruptor principal, general y diferencial tetrapolares, y cada
//   termomagnética bipolar toma su fase (R, S o T) del diferencial.
// Se transporta por URL como  #cad=<JSON en base64url>.
import { createInitialState, loadDefaults } from "./simulator.js?v=14";

const BASE_IDS = new Set(["source", "meter", "principal", "main", "differential"]);
const SWITCH_TYPES = new Set(["interruptor", "combinacion"]);

const BREAKER_X0 = 460;
const BREAKER_STEP = 130;
const ROW_X0 = 200;
const ROWS_Y0 = 790;
const MIN_WIDTH = 1400;

export function encodeCad(descriptor) {
  const bytes = new TextEncoder().encode(JSON.stringify(descriptor));
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCad(text) {
  const clean = String(text).replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function readCadFromHash(hash) {
  const raw = String(hash || "").replace(/^#/, "");
  if (!raw) return null;
  const encoded = new URLSearchParams(raw).get("cad");
  if (!encoded) return null;
  try {
    const descriptor = decodeCad(encoded);
    return descriptor && Array.isArray(descriptor.circuitos) ? descriptor : null;
  } catch {
    return null;
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---- Base trifásica (alimentación 3F+N → medidor → principal 4P → general 4P → diferencial 4P) ----
const PHASE_IDS = ["R", "S", "T"];
export const POLE_X = [26, 78, 130, 182]; // R, S, T, N dentro de un módulo tetrapolar
const TRI = {
  source: { x: 30, y: 100 },
  meter: { x: 180, y: 50 },
  principal: { x: 500, y: 70 },
  main: { x: 190, y: 420 },
  differential: { x: 470, y: 420 },
  breakerX0: 730,
};
const SRC_Y = [26, 52, 78, 104]; // terminales de source3 (borde derecho, x = 100)
const METER_IN_X = [25, 55, 85, 115];
const METER_OUT_X = [145, 175, 205, 235];
const POLES = ["R", "S", "T", "N"];
const KIND_BY_POLE = ["phase", "phaseS", "phaseT", "neutral"]; // solo para colorear los cables de la maqueta
const poleName = (i, side, suffix = "") => (i < 3 ? `phase${POLES[i]}${side}` : `neutral${side}`) + suffix;

export function createTriBase(descriptor = {}) {
  const general = descriptor.general ? ` · ${descriptor.general} A` : "";
  const dif = descriptor.diferencial ? ` · ${descriptor.diferencial} A / 30 mA` : "";
  const devices = [
    { id: "source", type: "source3", name: "Alimentación 3F+N", x: TRI.source.x, y: TRI.source.y },
    { id: "meter", type: "meter3", name: "Medidor trifásico", x: TRI.meter.x, y: TRI.meter.y },
    { id: "principal", type: "breaker4", name: "Principal 4P", x: TRI.principal.x, y: TRI.principal.y, closed: true },
    { id: "main", type: "breaker4", name: `General 4P${general}`, x: TRI.main.x, y: TRI.main.y, closed: true },
    { id: "differential", type: "differential4", name: `Diferencial 4P${dif}`, x: TRI.differential.x, y: TRI.differential.y, closed: true },
  ];
  const wires = [];
  let n = 1;
  const add = (from, to, kind, via) => wires.push({ id: `wire-${n++}`, from, to, circuitId: "general", kind, via, curved: via.length > 0 });
  for (let i = 0; i < 4; i += 1) {
    const kind = KIND_BY_POLE[i];
    const sy = TRI.source.y + SRC_Y[i];
    const mx = TRI.meter.x + METER_IN_X[i];
    // alimentación → medidor
    add(`source:${i < 3 ? `phase${POLES[i]}` : "neutral"}`, `meter:${poleName(i, "In")}`, kind,
      [{ x: 170 - 10 * i, y: sy }, { x: 170 - 10 * i, y: 246 + 12 * i }, { x: mx, y: 246 + 12 * i }]);
    // medidor → principal
    const ox = TRI.meter.x + METER_OUT_X[i];
    const px = TRI.principal.x + POLE_X[i];
    add(`meter:${poleName(i, "Out")}`, `principal:${poleName(i, "In")}`, kind,
      [{ x: ox, y: 324 - 8 * i }, { x: 490 - 10 * i, y: 324 - 8 * i }, { x: 490 - 10 * i, y: 75 - 10 * i }, { x: px, y: 75 - 10 * i }]);
    // principal → general
    const mxn = TRI.main.x + POLE_X[i];
    add(`principal:${poleName(i, "Out")}`, `main:${poleName(i, "In")}`, kind,
      [{ x: px, y: 336 + 8 * i }, { x: 170 + 10 * i, y: 336 + 8 * i }, { x: 170 + 10 * i, y: 410 - 10 * i }, { x: mxn, y: 410 - 10 * i }]);
    // general → diferencial
    const dx = TRI.differential.x + POLE_X[i];
    add(`main:${poleName(i, "Out")}`, `differential:${poleName(i, "In")}`, kind,
      [{ x: mxn, y: 700 - 6 * i }, { x: 446 - 12 * i, y: 700 - 6 * i }, { x: 446 - 12 * i, y: 410 - 10 * i }, { x: dx, y: 410 - 10 * i }]);
  }
  return { devices, wires, nextWireId: n };
}

// Agrupa las llaves con la lámpara más cercana; las lámparas sin llave comparten
// el mando del grupo más próximo y, si no hay llaves, quedan siempre conectadas.
export function agruparIluminacion(puntos, avisos = []) {
  const lamps = puntos.filter((p) => p.tipo === "luz");
  const switches = puntos.filter((p) => SWITCH_TYPES.has(p.tipo));
  if (!lamps.length) return switches.length ? [{ switches, lamps: [] }] : [];
  if (!switches.length) return [{ switches: [], lamps }];

  const byLamp = new Map();
  for (const sw of switches) {
    const near = lamps.reduce((best, l) => (dist(sw, l) < dist(sw, best) ? l : best), lamps[0]);
    if (!byLamp.has(near.id)) byLamp.set(near.id, { switches: [], lamps: [near] });
    byLamp.get(near.id).switches.push(sw);
  }
  const groups = [...byLamp.values()];
  for (const lamp of lamps) {
    if (byLamp.has(lamp.id)) continue;
    const target = groups.reduce((best, g) => (dist(lamp, g.lamps[0]) < dist(lamp, best.lamps[0]) ? g : best), groups[0]);
    target.lamps.push(lamp);
  }
  groups.forEach((g) => {
    const combos = g.switches.filter((s) => s.tipo === "combinacion");
    const simples = g.switches.filter((s) => s.tipo === "interruptor");
    let chain;
    if (combos.length >= 2) {
      chain = combos;
      if (simples.length) avisos.push("Un grupo mezcla interruptor y combinación: se simuló solo la combinación.");
    } else {
      chain = [g.switches[0]];
      if (g.switches.length > 1) avisos.push("Varias llaves sobre la misma luz: se simuló una sola.");
    }
    g.switches = chain;
  });
  groups.sort((a, b) => a.lamps[0].x - b.lamps[0].x || a.lamps[0].y - b.lamps[0].y);
  return groups;
}

export function buildStateFromCad(descriptor) {
  const avisos = [];
  const tri = descriptor.sistema === "tri";
  const mono = createInitialState();
  const triBase = tri ? createTriBase(descriptor) : null;
  const devices = tri ? triBase.devices : mono.devices.filter((d) => BASE_IDS.has(d.id)).map((d) => ({ ...d }));
  const wires = tri ? triBase.wires : mono.wires.filter((w) => BASE_IDS.has(w.from.split(":")[0]) && BASE_IDS.has(w.to.split(":")[0])).map((w) => ({ ...w }));
  const breakerX0 = tri ? TRI.breakerX0 : BREAKER_X0;
  let wireId = 1000;
  const wire = (from, to, circuitId, kind, via = []) => {
    wires.push({ id: `wire-${wireId++}`, from, to, circuitId, kind, via, curved: via.length > 0 });
  };

  const circuitos = (descriptor.circuitos || []).filter((c) => (c.puntos || []).length > 0);
  const n = circuitos.length;
  const circuits = [];
  const step = n > 1 ? Math.min(6, 32 / n) : 6;
  let rowY = ROWS_Y0;
  let maxX = 0;

  circuitos.forEach((c, k) => {
    const bx = breakerX0 + BREAKER_STEP * k;
    const fase = PHASE_IDS.includes(c.fase) ? c.fase : PHASE_IDS[k % 3];
    const breakerId = `breaker-${c.id}`;
    const label = `${c.nombre || c.tipo} · ${c.proteccion || "?"} A`;
    const name = tri ? `${c.tipo} · ${c.proteccion || "?"} A · ${fase}` : label.length > 16 ? `${c.tipo} · ${c.proteccion} A` : label;
    devices.push({ id: breakerId, type: "breaker", name, x: bx, y: 420, closed: true, circuitId: c.id });

    // Alimentación desde el diferencial: sube por la izquierda de cada protección.
    if (tri) {
      // La fase sale del diferencial tetrapolar (R, S o T) y el neutro del cuarto polo.
      const feed = 680 + k * Math.min(4, 30 / n);
      const fx = TRI.differential.x + POLE_X[PHASE_IDS.indexOf(fase)];
      const nx = TRI.differential.x + POLE_X[3];
      wire(`differential:phase${fase}Out`, `${breakerId}:phaseIn`, "general", KIND_BY_POLE[PHASE_IDS.indexOf(fase)],
        [{ x: fx, y: feed }, { x: bx - 20, y: feed }, { x: bx - 20, y: 398 }, { x: bx + 26, y: 398 }]);
      wire("differential:neutralOut", `${breakerId}:neutralIn`, "general", "neutral",
        [{ x: nx, y: feed + 2 }, { x: bx - 8, y: feed + 2 }, { x: bx - 8, y: 389 }, { x: bx + 78, y: 389 }]);
    } else {
      const feed = 680 + k * 4;
      wire("differential:phaseOut", `${breakerId}:phaseIn`, "general", "phase",
        [{ x: 405, y: feed }, { x: bx - 20, y: feed }, { x: bx - 20, y: 398 }, { x: bx + 26, y: 398 }]);
      wire("differential:neutralOut", `${breakerId}:neutralIn`, "general", "neutral",
        [{ x: 345, y: feed + 2 }, { x: bx - 8, y: feed + 2 }, { x: bx - 8, y: 389 }, { x: bx + 78, y: 389 }]);
    }

    const laneP = 712 + k * step;
    const laneN = laneP + step / 2;
    const gxP = 70 + 12 * k;
    const gxN = gxP + 6;
    const out = { p: { x: bx + 26 }, n: { x: bx + 78 } };

    const circuit = { id: c.id, name: c.nombre || c.tipo, tipo: c.tipo, breakerId, lampIds: [], ...(tri ? { fase } : {}) };
    circuits.push(circuit);
    const pts = c.puntos;
    let height = 0;

    if (c.tipo === "IUG") {
      const groups = agruparIluminacion(pts, avisos);
      let x0 = ROW_X0;
      groups.forEach((g, gi) => {
        const ys = rowY + 110;
        const yl = rowY + 50;
        const bus = rowY + 225;
        const m = g.switches.length;
        const chain = [];
        g.switches.forEach((sw, j) => {
          const sx = x0 + j * 150;
          const isCombo = m >= 2;
          const id = `sw-${c.id}-${gi}-${j}`;
          if (!isCombo) {
            devices.push({ id, type: "simple", name: "Llave simple", x: sx, y: ys, closed: false, circuitId: c.id });
          } else if (j === 0) {
            devices.push({ id, type: "combination", name: "Combinación A", x: sx, y: ys, position: false, circuitId: c.id });
          } else if (j === m - 1) {
            devices.push({ id, type: "combination", name: "Combinación B", x: sx, y: ys, position: false, flipped: true, circuitId: c.id });
          } else {
            devices.push({ id, type: "cross", name: "Llave de cruz", x: sx, y: ys, position: false, circuitId: c.id });
          }
          chain.push({ id, x: sx });
        });
        const lampX0 = x0 + (m ? m * 150 + 40 : 0);
        const lampList = g.lamps.map((l, li) => {
          const lx = lampX0 + li * 130;
          const id = `lamp-${c.id}-${gi}-${li}`;
          devices.push({ id, type: "lamp", name: l.nombre || "Luz", x: lx, y: yl, powerW: loadDefaults.lamp.powerW, circuitId: c.id });
          circuit.lampIds.push(id);
          return { id, x: lx };
        });

        if (m) {
          const first = chain[0];
          const inTerminal = m >= 2 ? "common" : "in";
          wire(`${breakerId}:phaseOut`, `${first.id}:${inTerminal}`, c.id, "phase",
            [{ x: out.p.x, y: laneP }, { x: gxP, y: laneP }, { x: gxP, y: rowY + 25 }, { x: first.x - 25, y: rowY + 25 }, { x: first.x - 25, y: ys + 43 }]);
          if (m >= 2) {
            for (let j = 0; j < m - 1; j += 1) {
              const a = chain[j].id, b = chain[j + 1].id;
              const aIsFirst = j === 0, bIsLast = j + 1 === m - 1;
              const aOut = aIsFirst ? ["travelerA", "travelerB"] : ["rightA", "rightB"];
              const bIn = bIsLast ? ["travelerA", "travelerB"] : ["leftA", "leftB"];
              wire(`${a}:${aOut[0]}`, `${b}:${bIn[0]}`, c.id, "traveler");
              wire(`${a}:${aOut[1]}`, `${b}:${bIn[1]}`, c.id, "traveler");
            }
          }
          const last = chain[m - 1];
          const outTerminal = m >= 2 ? "common" : "out";
          const outX = m >= 2 ? last.x + 112 : last.x + 90;
          lampList.forEach((l) => {
            wire(`${last.id}:${outTerminal}`, `${l.id}:phase`, c.id, "phase",
              [{ x: outX + 20, y: ys + 43 }, { x: outX + 20, y: bus }, { x: l.x + 52, y: bus }]);
          });
        } else {
          lampList.forEach((l) => {
            wire(`${breakerId}:phaseOut`, `${l.id}:phase`, c.id, "phase",
              [{ x: out.p.x, y: laneP }, { x: gxP, y: laneP }, { x: gxP, y: bus }, { x: l.x + 52, y: bus }]);
          });
        }
        lampList.forEach((l) => {
          wire(`${breakerId}:neutralOut`, `${l.id}:neutral`, c.id, "neutral",
            [{ x: out.n.x, y: laneN }, { x: gxN, y: laneN }, { x: gxN, y: rowY + 10 }, { x: l.x - 18, y: rowY + 10 }, { x: l.x - 18, y: yl + 122 }]);
        });
        x0 = lampX0 + Math.max(lampList.length, 1) * 130 + 60;
        maxX = Math.max(maxX, x0);
      });
      height = 260;
    } else {
      const perRow = 12;
      const items = pts.filter((p) => !SWITCH_TYPES.has(p.tipo) && p.tipo !== "luz");
      const slot = c.tipo === "TUE" ? 330 : 140;
      const rows = Math.max(1, Math.ceil(items.length / (c.tipo === "TUE" ? 4 : perRow)));
      const perThis = Math.ceil(items.length / rows) || 1;
      for (let r = 0; r < rows; r += 1) {
        const Y = rowY + r * 270;
        const chunk = items.slice(r * perThis, (r + 1) * perThis);
        const earthId = `earth-${c.id}-${r}`;
        const earthX = ROW_X0 + chunk.length * slot + 20;
        devices.push({ id: earthId, type: "earth", name: "Tierra", x: earthX, y: Y + 225, circuitId: c.id });
        chunk.forEach((p, i) => {
          const sx = ROW_X0 + i * slot + (c.tipo === "TUE" ? 170 : 0);
          const sy = Y + 50;
          const sid = `socket-${c.id}-${r}-${i}`;
          devices.push({ id: sid, type: "socket", name: p.nombre || (p.tipo === "toma2" ? "Toma doble" : "Toma"), x: sx, y: sy, circuitId: c.id });
          if (c.tipo === "TUE") {
            const type = p.tipo === "cocina" ? "stove" : p.tipo === "aire" ? "airConditioner" : "heater";
            const ax = sx - 170;
            devices.push({
              id: `load-${c.id}-${r}-${i}`, type, name: loadDefaults[type].name, x: ax, y: sy,
              powerW: p.va || loadDefaults[type].powerW, circuitId: c.id,
              plug: { x: sx + 55, y: sy + 35, socketId: sid },
            });
          }
          const yp = Y + 180, ye = Y + 195, yn = Y + 210;
          wire(`${breakerId}:phaseOut`, `${sid}:phase`, c.id, "phase",
            [{ x: out.p.x, y: laneP }, { x: gxP, y: laneP }, { x: gxP, y: yp }, { x: sx + 15, y: yp }]);
          wire(`${breakerId}:neutralOut`, `${sid}:neutral`, c.id, "neutral",
            [{ x: out.n.x, y: laneN }, { x: gxN, y: laneN }, { x: gxN, y: yn }, { x: sx + 95, y: yn }]);
          wire(`${sid}:earth`, `${earthId}:earth`, c.id, "earth",
            [{ x: sx + 55, y: ye }, { x: earthX + 40, y: ye }]);
          maxX = Math.max(maxX, sx + 130);
        });
        maxX = Math.max(maxX, earthX + 100);
      }
      height = rows * 270 - 10;
    }
    rowY += height + 40;
  });

  if (tri) {
    // Los cables de línea de cada circuito llevan el color de su fase.
    wires.forEach((w) => {
      const c = circuits.find((x) => x.id === w.circuitId);
      if (c && w.kind === "phase") w.kind = KIND_BY_POLE[PHASE_IDS.indexOf(c.fase)];
    });
  }
  const lastBreakerEnd = breakerX0 + BREAKER_STEP * Math.max(n - 1, 0) + 104;
  const panelWidth = Math.max(950, lastBreakerEnd + 60 - 24);
  const layout = {
    tri,
    panelWidth,
    width: Math.max(MIN_WIDTH, maxX + 80, panelWidth + 60, ...devices.map((d) => d.x + 200)),
    height: Math.max(1440, rowY + 40),
  };

  return {
    devices,
    wires,
    nextDeviceId: 1,
    nextWireId: wireId + 1,
    circuits,
    layout,
    meta: { nombre: descriptor.nombre || "Proyecto del CAD", avisos },
  };
}
