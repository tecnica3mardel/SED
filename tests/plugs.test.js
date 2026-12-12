import test from "node:test";
import assert from "node:assert/strict";
import {
  addDevice, connectPlug, connectTerminals, createInitialState, getLoadStates,
  hasShortCircuit, moveDevice, movePlug, removeDevice, resolveShortCircuit, toggleDevice,
} from "../src/simulator.js";
import { measureContinuity, measureCurrent, measureVoltage } from "../src/measurements.js";

function wiredSocket() {
  let state = addDevice(createInitialState(), "socket", 100, 100);
  state = connectTerminals(state, "breaker-iluminacion:phaseOut", "component-1:phase");
  return connectTerminals(state, "breaker-iluminacion:neutralOut", "component-1:neutral");
}

for (const type of ["stove", "heater", "airConditioner"]) {
  test(`${type} can be plugged in and unplugged without removing direct wiring`, () => {
    let state = addDevice(wiredSocket(), type, 250, 200);
    assert.equal(getLoadStates(state)["component-2"], false);
    state = connectPlug(state, "component-2", "component-1");
    assert.equal(getLoadStates(state)["component-2"], true);
    assert.equal(measureVoltage(state, "component-2:phase", "component-2:neutral").value, 220);
    const power = state.devices.find(({ id }) => id === "component-2").powerW;
    const wire = state.wires.find(({ to }) => to === "component-1:phase");
    assert.ok(Math.abs(measureCurrent(state, wire.id).value - power / 220) < 1e-8);
    state = movePlug(state, "component-2", 500, 300);
    assert.equal(getLoadStates(state)["component-2"], false);
    assert.equal(state.wires.some(({ id }) => id === wire.id), true);
  });
}

test("one socket accepts one plug and removing the socket releases it", () => {
  let state = addDevice(wiredSocket(), "heater", 250, 200);
  state = addDevice(state, "stove", 350, 200);
  state = connectPlug(state, "component-2", "component-1");
  assert.throws(() => connectPlug(state, "component-3", "component-1"), /ocupado/);
  state = moveDevice(state, "component-1", 150, 100);
  const plug = state.devices.find(({ id }) => id === "component-2").plug;
  assert.equal(plug.x, 360);
  state = removeDevice(state, "component-1");
  assert.equal(state.devices.find(({ id }) => id === "component-2").plug.socketId, null);
  assert.equal(getLoadStates(state)["component-2"], false);
  state = movePlug(state, "component-2", 400, 300);
  assert.throws(() => connectPlug(state, "component-2", "component-3"), /tomacorriente/);
});

test("moving an appliance moves its loose plug but leaves a connected plug in the socket", () => {
  let state = addDevice(wiredSocket(), "heater", 250, 200);
  state = moveDevice(state, "component-2", 300, 240);
  assert.deepEqual(state.devices.find(({ id }) => id === "component-2").plug, { x: 360, y: 440, socketId: null });
  state = connectPlug(state, "component-2", "component-1");
  state = moveDevice(state, "component-2", 350, 240);
  assert.deepEqual(state.devices.find(({ id }) => id === "component-2").plug, { x: 360, y: 440, socketId: "component-1" });
});

test("deleting an appliance frees its socket for another plug", () => {
  let state = addDevice(wiredSocket(), "heater", 250, 200);
  state = addDevice(state, "stove", 350, 200);
  state = connectPlug(state, "component-2", "component-1");
  state = removeDevice(state, "component-2");
  state = connectPlug(state, "component-3", "component-1");
  assert.equal(getLoadStates(state)["component-3"], true);
});

test("plug connects PE for continuity but does not assign a voltage to earth", () => {
  let state = addDevice(wiredSocket(), "heater", 250, 200);
  state = addDevice(state, "earth", 300, 300);
  state = connectTerminals(state, "component-1:earth", "component-3:earth");
  state = connectPlug(state, "component-2", "component-1");
  assert.equal(measureContinuity(state, "component-2:earth", "component-3:earth").value, true);
  assert.match(measureVoltage(state, "component-2:phase", "component-2:earth").error, /flotante/);
  state = toggleDevice(state, "breaker-iluminacion");
  assert.equal(getLoadStates(state)["component-2"], false);
});

test("direct connections continue to power an unplugged appliance", () => {
  let state = addDevice(wiredSocket(), "heater", 250, 200);
  state = connectTerminals(state, "breaker-iluminacion:phaseOut", "component-2:phase");
  state = connectTerminals(state, "breaker-iluminacion:neutralOut", "component-2:neutral");
  state = connectPlug(state, "component-2", "component-1");
  state = movePlug(state, "component-2", 500, 300);
  assert.equal(getLoadStates(state)["component-2"], true);
});

test("a conflicting direct connection while plugged triggers short-circuit protection", () => {
  let state = addDevice(wiredSocket(), "heater", 250, 200);
  state = connectPlug(state, "component-2", "component-1");
  state = connectTerminals(state, "component-1:neutral", "component-2:phase");
  assert.equal(hasShortCircuit(state), true);
  const result = resolveShortCircuit(state);
  assert.equal(result.isolated, true);
  assert.equal(result.state.devices.find(({ id }) => id === "breaker-iluminacion").closed, false);
});
