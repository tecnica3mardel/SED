import test from "node:test";
import assert from "node:assert/strict";
import {
  addDevice,
  connectTerminals,
  createInitialState,
  disconnectWire,
  getLampStates,
  hasShortCircuit,
  resetProtections,
  resolveShortCircuit,
  toggleDevice,
} from "../src/simulator.js";
import { measureContinuity, measureVoltage } from "../src/measurements.js";

test("a downstream short trips the lighting breaker and retrips when rearmed", () => {
  let state = connectTerminals(createInitialState(), "switch-dormitorio:in", "lamp-dormitorio:neutral");
  assert.equal(hasShortCircuit(state), true);
  const first = resolveShortCircuit(state);
  assert.equal(first.detected, true);
  assert.equal(first.isolated, true);
  assert.deepEqual(first.tripped.map(({ id }) => id), ["breaker-iluminacion"]);
  assert.equal(first.state.devices.find(({ id }) => id === "breaker-iluminacion").closed, false);
  assert.equal(first.state.devices.find(({ id }) => id === "main").closed, true);
  const rearmed = resolveShortCircuit(resetProtections(first.state));
  assert.equal(rearmed.detected, true);
  assert.deepEqual(rearmed.tripped.map(({ id }) => id), ["breaker-iluminacion"]);
  const repaired = disconnectWire(rearmed.state, state.wires.at(-1).id);
  const restored = resolveShortCircuit(resetProtections(repaired));
  assert.equal(restored.detected, false);
  assert.equal(restored.state.devices.find(({ id }) => id === "breaker-iluminacion").closed, true);
});

test("a short behind an open switch trips only when the switch closes", () => {
  let state = connectTerminals(createInitialState(), "switch-dormitorio:out", "lamp-dormitorio:neutral");
  assert.equal(resolveShortCircuit(state).detected, false);
  state = toggleDevice(state, "switch-dormitorio");
  assert.deepEqual(resolveShortCircuit(state).tripped.map(({ id }) => id), ["breaker-iluminacion"]);
});

test("an upstream unprotected short remains explicitly unisolated and lights are off", () => {
  let state = toggleDevice(createInitialState(), "switch-dormitorio");
  state = connectTerminals(state, "source:phase", "meter:neutralIn");
  const result = resolveShortCircuit(state);
  assert.equal(result.detected, true);
  assert.equal(result.isolated, false);
  assert.deepEqual(result.tripped, []);
  assert.ok(Object.values(getLampStates(result.state)).every((on) => !on));
});

test("parallel breaker feeds must both open to isolate the fault", () => {
  let state = addDevice(createInitialState(), "breaker", 0, 0);
  state = connectTerminals(state, "differential:phaseOut", "component-1:phaseIn");
  state = connectTerminals(state, "differential:neutralOut", "component-1:neutralIn");
  state = connectTerminals(state, "component-1:phaseOut", "switch-dormitorio:in");
  state = connectTerminals(state, "component-1:neutralOut", "lamp-dormitorio:neutral");
  state = connectTerminals(state, "switch-dormitorio:in", "lamp-dormitorio:neutral");
  const result = resolveShortCircuit(state);
  assert.equal(result.isolated, true);
  assert.deepEqual(result.tripped.map(({ id }) => id).sort(), ["breaker-iluminacion", "component-1"]);
  assert.equal(hasShortCircuit(result.state), false);
});

test("socket has independent L, N and PE; earth continuity is isolated from supply", () => {
  let state = createInitialState();
  state = addDevice(state, "socket", 100, 100);
  state = addDevice(state, "earth", 200, 200);
  state = connectTerminals(state, "component-1:earth", "component-2:earth");
  assert.equal(state.wires.at(-1).kind, "earth");
  assert.equal(measureContinuity(state, "component-1:earth", "component-2:earth").value, true);
  state = connectTerminals(state, "breaker-iluminacion:phaseOut", "component-1:phase");
  state = connectTerminals(state, "breaker-iluminacion:neutralOut", "component-1:neutral");
  assert.equal(measureVoltage(state, "component-1:phase", "component-1:neutral").value, 220);
  assert.match(measureVoltage(state, "component-1:phase", "component-1:earth").error, /flotante/);
  assert.equal(hasShortCircuit(state), false);
});
