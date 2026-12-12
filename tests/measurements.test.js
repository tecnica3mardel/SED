import test from "node:test";
import assert from "node:assert/strict";
import {
  addDevice,
  connectTerminals,
  createInitialState,
  setDevicePower,
  toggleDevice,
} from "../src/simulator.js";
import {
  measureContinuity,
  measureCurrent,
  measureVoltage,
} from "../src/measurements.js";

test("AC voltage follows switches and identifies floating points", () => {
  const state = createInitialState();
  assert.equal(measureVoltage(state, "source:phase", "source:neutral").value, 220);
  assert.equal(measureVoltage(state, "lamp-dormitorio:phase", "lamp-dormitorio:neutral").value, 0);
  const on = toggleDevice(state, "switch-dormitorio");
  assert.equal(measureVoltage(on, "lamp-dormitorio:phase", "lamp-dormitorio:neutral").value, 220);
  const isolated = toggleDevice(on, "principal");
  assert.match(measureVoltage(isolated, "source:phase", "lamp-dormitorio:phase").error, /flotante/);
});

test("continuity is allowed only on isolated circuits and follows switches", () => {
  const state = createInitialState();
  assert.match(measureContinuity(state, "switch-dormitorio:in", "switch-dormitorio:out").error, /Desconectá/);
  const isolated = toggleDevice(state, "principal");
  assert.equal(measureContinuity(isolated, "switch-dormitorio:in", "switch-dormitorio:out").value, false);
  assert.equal(measureContinuity(toggleDevice(isolated, "switch-dormitorio"), "switch-dormitorio:in", "switch-dormitorio:out").value, true);
});

test("series current reflects lamps and editable appliance power", () => {
  let state = toggleDevice(createInitialState(), "switch-dormitorio");
  const branch = state.wires.find(({ to }) => to === "switch-dormitorio:in");
  const supply = state.wires.find(({ from, to }) => from === "principal:phaseOut" && to === "main:phaseIn");
  assert.ok(Math.abs(measureCurrent(state, branch.id).value - 9 / 220) < 1e-8);
  assert.ok(Math.abs(measureCurrent(state, supply.id).value - 9 / 220) < 1e-8);
  state = addDevice(state, "heater", 700, 900);
  state = setDevicePower(state, "component-1", 1100);
  state = connectTerminals(state, "breaker-iluminacion:phaseOut", "component-1:phase");
  state = connectTerminals(state, "breaker-iluminacion:neutralOut", "component-1:neutral");
  assert.ok(Math.abs(measureCurrent(state, supply.id).value - 1109 / 220) < 1e-8);
  assert.ok(Math.abs(measureCurrent(state, branch.id).value - 9 / 220) < 1e-8);
  assert.throws(() => setDevicePower(state, "component-1", 0), /potencia mayor/);
});

test("current measurement warns about a direct short or ideal parallel path", () => {
  let state = createInitialState();
  state = connectTerminals(state, "source:phase", "meter:neutralIn");
  const short = state.wires.at(-1);
  assert.match(measureCurrent(state, short.id).error, /cortocircuito/);
  assert.match(measureVoltage(state, "source:phase", "source:neutral").error, /Cortocircuito/);
});

test("current is zero with an open switch and matches on phase and neutral", () => {
  let state = createInitialState();
  const phase = state.wires.find(({ to }) => to === "switch-dormitorio:in");
  const neutral = state.wires.find(({ to }) => to === "lamp-dormitorio:neutral");
  assert.equal(measureCurrent(state, phase.id).value, 0);
  assert.equal(measureCurrent(state, neutral.id).value, 0);
  state = toggleDevice(state, "switch-dormitorio");
  assert.ok(Math.abs(measureCurrent(state, phase.id).value - 9 / 220) < 1e-8);
  assert.ok(Math.abs(measureCurrent(state, neutral.id).value - 9 / 220) < 1e-8);
});

test("parallel ideal paths have indeterminate current", () => {
  let state = createInitialState();
  const wire = state.wires.find(({ from, to }) => from === "source:phase" && to === "meter:phaseIn");
  state = connectTerminals(state, "source:phase", "meter:phaseOut");
  assert.match(measureCurrent(state, wire.id).error, /paralelo ideal/);
});

test("voltage and current reflect two equal loads in series", () => {
  let state = createInitialState();
  state = addDevice(state, "lamp", 700, 900);
  state = addDevice(state, "lamp", 850, 900);
  state = connectTerminals(state, "source:phase", "component-1:phase");
  state = connectTerminals(state, "component-1:neutral", "component-2:phase");
  state = connectTerminals(state, "component-2:neutral", "source:neutral");
  const wire = state.wires.at(-1);
  assert.ok(Math.abs(measureVoltage(state, "component-1:phase", "component-1:neutral").value - 110) < 1e-8);
  assert.ok(Math.abs(measureCurrent(state, wire.id).value - 9 / 440) < 1e-8);
});

test("isolated points report zero only when conductively connected", () => {
  const state = toggleDevice(createInitialState(), "principal");
  assert.equal(measureVoltage(state, "switch-dormitorio:in", "breaker-iluminacion:phaseOut").value, 0);
  assert.match(measureVoltage(state, "switch-dormitorio:out", "lamp-dormitorio:neutral").error, /flotante/);
  assert.equal(measureContinuity(state, "switch-dormitorio:out", "lamp-dormitorio:phase").value, true);
});
