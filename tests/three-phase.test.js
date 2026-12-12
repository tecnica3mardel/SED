import test from "node:test";
import assert from "node:assert/strict";
import { buildStateFromCad } from "../src/import-cad.js";
import {
  getLampStates, getLoadStates, hasShortCircuit, resolveShortCircuit, toggleDevice, validateTerminal,
  connectTerminals, sourcePhases, addDevice, getTerminalNames,
} from "../src/simulator.js";
import { measureVoltage } from "../src/measurements.js";

const descriptor = {
  v: 2, sistema: "tri", nombre: "Casa trifásica", general: 25, diferencial: 40,
  circuitos: [
    { id: "c1", nombre: "IUG 1", tipo: "IUG", fase: "R", proteccion: 10, puntos: [
      { id: "p1", tipo: "luz", x: 100, y: 100 }, { id: "p2", tipo: "interruptor", x: 120, y: 100 } ] },
    { id: "c2", nombre: "TUG 1", tipo: "TUG", fase: "S", proteccion: 16, puntos: [{ id: "p3", tipo: "toma1", x: 300, y: 100 }] },
    { id: "c3", nombre: "TUE 1", tipo: "TUE", fase: "T", proteccion: 20, puntos: [{ id: "p4", tipo: "aire", x: 500, y: 100 }] },
  ],
};
const dev = (s, id) => s.devices.find((d) => d.id === id);
const close = (s, id) => (dev(s, id).closed ? s : toggleDevice(s, id));

test("el importador arma un tablero trifásico con módulos tetrapolares", () => {
  const s = buildStateFromCad(descriptor);
  assert.equal(dev(s, "source").type, "source3");
  assert.equal(dev(s, "meter").type, "meter3");
  for (const id of ["principal", "main"]) assert.equal(dev(s, id).type, "breaker4");
  assert.equal(dev(s, "differential").type, "differential4");
  assert.match(dev(s, "main").name, /25 A/);
  assert.match(dev(s, "differential").name, /40 A/);
  assert.equal(s.layout.tri, true);
  // cada circuito toma su fase del diferencial
  const feed = (id) => s.wires.find((w) => w.to === `breaker-${id}:phaseIn`).from;
  assert.equal(feed("c1"), "differential:phaseROut");
  assert.equal(feed("c2"), "differential:phaseSOut");
  assert.equal(feed("c3"), "differential:phaseTOut");
  for (const w of s.wires) { validateTerminal(s, w.from); validateTerminal(s, w.to); }
  assert.deepEqual(sourcePhases(s), ["source:phaseR", "source:phaseS", "source:phaseT"]);
});

test("sin fallas todo alimenta; abrir el general o el diferencial tetrapolar corta las tres fases", () => {
  let s = buildStateFromCad(descriptor);
  const cargas = getLoadStates(s);
  assert.ok(Object.keys(cargas).length >= 1);
  assert.equal(hasShortCircuit(s), false);
  const lamp = s.devices.find((d) => d.type === "lamp").id;
  s = toggleDevice(s, "main");
  assert.equal(dev(s, "main").closed, false);
  assert.equal(getLampStates(s)[lamp], false);
  s = toggleDevice(s, "main");
  s = toggleDevice(s, "differential");
  assert.equal(getLampStates(s)[lamp], false);
  assert.equal(Object.values(getLoadStates(s)).some(Boolean), false);
});

test("la tensión entre fases es ≈ 381 V y fase–neutro 220 V", () => {
  const s = buildStateFromCad(descriptor);
  const ll = measureVoltage(s, "differential:phaseROut", "differential:phaseSOut");
  const lt = measureVoltage(s, "differential:phaseSOut", "differential:phaseTOut");
  const ln = measureVoltage(s, "differential:phaseTOut", "differential:neutralOut");
  assert.ok(Math.abs(ll.value - 381) < 1, `R–S: ${ll.value}`);
  assert.ok(Math.abs(lt.value - 381) < 1, `S–T: ${lt.value}`);
  assert.ok(Math.abs(ln.value - 220) < 1e-6, `T–N: ${ln.value}`);
  assert.equal(measureVoltage(s, "differential:phaseROut", "main:phaseRIn").value, 0);
});

test("unir dos fases es cortocircuito y dispara una tetrapolar", () => {
  let s = buildStateFromCad(descriptor);
  // la fase R se une con la entrada de la protección del circuito que está en la fase S
  s = connectTerminals(s, "differential:phaseROut", "breaker-c2:phaseIn");
  assert.equal(hasShortCircuit(s), true);
  const r = resolveShortCircuit(s);
  assert.equal(r.detected, true);
  assert.ok(r.tripped.length >= 1);
  assert.equal(hasShortCircuit(r.state), false);
});

test("fase–neutro también es cortocircuito en trifásica", () => {
  let s = buildStateFromCad(descriptor);
  s = connectTerminals(s, "differential:phaseTOut", "breaker-c3:neutralIn");
  assert.equal(hasShortCircuit(s), true);
});

test("la biblioteca puede agregar tetrapolares y no se puede agregar otra alimentación", () => {
  let s = buildStateFromCad(descriptor);
  s = addDevice(s, "breaker4", 100, 100);
  s = addDevice(s, "differential4", 300, 100);
  assert.equal(s.devices.at(-2).closed, true);
  assert.equal(getTerminalNames("breaker4").length, 8);
  assert.throws(() => addDevice(s, "source3", 0, 0));
});

test("sin sistema trifásico el importador sigue armando el tablero monofásico", () => {
  const s = buildStateFromCad({ ...descriptor, sistema: "mono", circuitos: descriptor.circuitos });
  assert.equal(dev(s, "source").type, "source");
  assert.equal(dev(s, "differential").type, "differential");
  assert.equal(sourcePhases(s).length, 1);
});
