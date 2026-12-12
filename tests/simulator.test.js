import test from "node:test";
import assert from "node:assert/strict";
import {
  addDevice,
  connectTerminals,
  createInitialState,
  disconnectWire,
  getCircuitView,
  getLampStates,
  moveDevice,
  moveWireBend,
  removeDevice,
  resetProtections,
  toggleDevice,
  toggleWireCurve,
} from "../src/simulator.js";

test("a simple switch completes its own lamp circuit", () => {
  const state = createInitialState();
  const on = toggleDevice(state, "switch-dormitorio");

  assert.equal(getCircuitView(state, "dormitorio").lampOn, false);
  assert.equal(getCircuitView(on, "dormitorio").lampOn, true);
  assert.equal(getCircuitView(on, "dormitorio2").lampOn, false);
});

test("either combination switch changes the same lamp", () => {
  const state = createInitialState();
  const on = toggleDevice(state, "switch-estar-a");
  const off = toggleDevice(on, "switch-estar-b");

  assert.equal(getCircuitView(state, "estar").lampOn, false);
  assert.equal(getCircuitView(on, "estar").lampOn, true);
  assert.equal(getCircuitView(off, "estar").lampOn, false);
});

test("the three-point circuit responds to both combination and cross switches", () => {
  const state = createInitialState();
  const combinationOn = toggleDevice(state, "switch-pasillo-a");
  const crossOff = toggleDevice(combinationOn, "switch-pasillo-cross");
  const finalOn = toggleDevice(crossOff, "switch-pasillo-b");

  assert.equal(getCircuitView(state, "pasillo").lampOn, false);
  assert.equal(getCircuitView(combinationOn, "pasillo").lampOn, true);
  assert.equal(getCircuitView(crossOff, "pasillo").lampOn, false);
  assert.equal(getCircuitView(finalOn, "pasillo").lampOn, true);
});

test("the four shared protections interrupt all four lighting circuits", () => {
  let state = createInitialState();
  for (const id of [
    "switch-dormitorio",
    "switch-estar-a",
    "switch-pasillo-cross",
    "switch-dormitorio2",
  ]) {
    state = toggleDevice(state, id);
  }

  const circuits = ["dormitorio", "estar", "pasillo", "dormitorio2"];
  assert.equal(state.devices.filter(({ type }) => type === "breaker" || type === "differential").length, 4);
  for (const circuit of circuits) assert.equal(getCircuitView(state, circuit).lampOn, true);
  for (const id of ["principal", "main", "differential", "breaker-iluminacion"]) {
    const opened = toggleDevice(state, id);
    for (const circuit of circuits) assert.equal(getCircuitView(opened, circuit).lampOn, false);
    assert.equal(getCircuitView(resetProtections(opened), "estar").lampOn, true);
  }
});

test("the meter and principal breaker feed all the sectional circuits", () => {
  let state = createInitialState();
  for (const id of ["switch-dormitorio", "switch-estar-a"]) {
    state = toggleDevice(state, id);
  }
  assert.equal(getCircuitView(state, "dormitorio").lampOn, true);
  assert.equal(getCircuitView(state, "estar").lampOn, true);

  const opened = toggleDevice(state, "principal");
  assert.equal(getCircuitView(opened, "dormitorio").lampOn, false);
  assert.equal(getCircuitView(opened, "estar").lampOn, false);
  assert.match(getCircuitView(opened, "estar").explanation, /interruptor principal está abierto/);
  assert.equal(getCircuitView(resetProtections(opened), "estar").lampOn, true);

  for (const terminal of ["phaseIn", "neutralIn"]) {
    const wire = state.wires.find(({ to }) => to === `meter:${terminal}`);
    const disconnected = disconnectWire(state, wire.id);
    assert.equal(getCircuitView(disconnected, "dormitorio").lampOn, false);
    assert.equal(getCircuitView(disconnected, "estar").lampOn, false);
  }
  const removed = removeDevice(state, "meter");
  assert.equal(getCircuitView(removed, "estar").lampOn, false);
  assert.match(getCircuitView(removed, "estar").explanation, /Falta el medidor/);
});

test("an added protection can be connected to an individual lighting branch", () => {
  let state = toggleDevice(createInitialState(), "switch-dormitorio");
  state = toggleDevice(state, "switch-estar-a");
  const feed = state.wires.find(({ to }) => to === "switch-dormitorio:in");
  state = disconnectWire(state, feed.id);
  state = addDevice(state, "breaker", 700, 70);
  state = connectTerminals(state, feed.from, "component-1:phaseIn");
  state = connectTerminals(state, "component-1:phaseOut", feed.to);
  assert.equal(getCircuitView(state, "dormitorio").lampOn, true);
  assert.equal(getCircuitView(state, "estar").lampOn, true);
  const opened = toggleDevice(state, "component-1");
  assert.equal(getCircuitView(opened, "dormitorio").lampOn, false);
  assert.equal(getCircuitView(opened, "estar").lampOn, true);
});

test("a user can add a component, connect terminals, and break a live path", () => {
  let state = createInitialState();
  state = toggleDevice(state, "switch-dormitorio");
  const lampWire = state.wires.find(
    ({ from, to }) =>
      (from === "switch-dormitorio:out" && to === "lamp-dormitorio:phase") ||
      (to === "switch-dormitorio:out" && from === "lamp-dormitorio:phase"),
  );
  assert.equal(getCircuitView(state, "dormitorio").lampOn, true);

  state = disconnectWire(state, lampWire.id);
  assert.equal(getCircuitView(state, "dormitorio").lampOn, false);
  state = connectTerminals(state, lampWire.from, lampWire.to);
  assert.equal(getCircuitView(state, "dormitorio").lampOn, true);

  const withAddedLamp = addDevice(state, "lamp", 1200, 800);
  const moved = moveDevice(withAddedLamp, "component-1", 1220, 830);
  assert.deepEqual(
    moved.devices.find(({ id }) => id === "component-1"),
    { id: "component-1", type: "lamp", name: "Lámpara", x: 1220, y: 830, powerW: 9 },
  );
});

test("a cable cannot directly short two terminals on one component", () => {
  const state = createInitialState();

  assert.throws(
    () =>
      connectTerminals(
        state,
        "lamp-dormitorio:phase",
        "lamp-dormitorio:neutral",
      ),
    /componentes distintos/,
  );
});

test("a new connection keeps the chosen route without changing electrical continuity", () => {
  let state = toggleDevice(createInitialState(), "switch-dormitorio");
  const wire = state.wires.find(({ from }) => from === "switch-dormitorio:out");
  state = disconnectWire(state, wire.id);
  const points = [{ x: 850, y: 810 }, { x: 880, y: 900 }];
  const connected = connectTerminals(state, wire.from, wire.to, points);
  points[0].x = 0;
  assert.deepEqual(connected.wires.at(-1).via, [
    { x: 850, y: 810 }, { x: 880, y: 900 },
  ]);
  assert.equal(connected.wires.at(-1).curved, true);
  assert.equal(getCircuitView(connected, "dormitorio").lampOn, true);
  assert.throws(
    () => connectTerminals(state, wire.from, wire.to, [{ x: NaN, y: 0 }]),
    /puntos del cable no son válidos/,
  );
});

test("panel supply routes enter protection terminals vertically", () => {
  const state = createInitialState();
  for (const wire of state.wires.filter(({ to }) =>
    to.endsWith(":phaseIn") || to.endsWith(":neutralIn")
  )) {
    const device = state.devices.find(({ id }) => wire.to.startsWith(`${id}:`));
    if (device.type !== "breaker" && device.type !== "differential") continue;
    const name = wire.to.split(":")[1];
    const offset = device.type === "differential"
      ? (name === "phaseIn" ? 87 : 27)
      : (name === "phaseIn" ? 26 : 78);
    const last = wire.via.at(-1);
    assert.equal(last.x, device.x + offset, wire.id);
    assert.ok(last.y < device.y, wire.id);
  }
});

test("panel supply routes avoid the bodies of other protections", () => {
  const state = createInitialState();
  const protections = state.devices.filter(({ type }) =>
    type === "breaker" || type === "differential"
  );
  const supply = state.wires.filter(({ to }) =>
    protections.some(({ id }) => to === `${id}:phaseIn` || to === `${id}:neutralIn`)
  );
  for (const wire of supply) {
    for (const device of protections) {
      if (wire.from.startsWith(`${device.id}:`) || wire.to.startsWith(`${device.id}:`)) continue;
      const width = device.type === "breaker" ? 104 : 112;
      const height = device.type === "breaker" ? 254 : 260;
      for (let i = 1; i < wire.via.length; i++) {
        const a = wire.via[i - 1];
        const b = wire.via[i];
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
        for (let step = 0; step <= steps; step++) {
          const ratio = steps === 0 ? 0 : step / steps;
          const x = a.x + (b.x - a.x) * ratio;
          const y = a.y + (b.y - a.y) * ratio;
          assert.ok(
            x <= device.x || x >= device.x + width ||
            y <= device.y || y >= device.y + height,
            `${wire.id} crosses ${device.id}`,
          );
        }
      }
    }
  }
});

test("removing a component also removes its connections and preserves the simulation", () => {
  const initial = createInitialState();
  const removedSwitch = removeDevice(initial, "switch-dormitorio");

  assert.equal(
    removedSwitch.devices.some(({ id }) => id === "switch-dormitorio"),
    false,
  );
  assert.equal(
    removedSwitch.wires.some(
      ({ from, to }) =>
        from.startsWith("switch-dormitorio:") ||
        to.startsWith("switch-dormitorio:"),
    ),
    false,
  );
  assert.equal(getCircuitView(removedSwitch, "dormitorio").lampOn, false);

  const removedMain = removeDevice(initial, "principal");
  assert.match(
    getCircuitView(removedMain, "estar").explanation,
    /Falta el interruptor principal/,
  );
  const removedSectionMain = removeDevice(initial, "main");
  assert.match(
    getCircuitView(removedSectionMain, "estar").explanation,
    /Falta el interruptor general del seccional/,
  );
  assert.throws(
    () => removeDevice(initial, "source"),
    /No se puede quitar la alimentación principal/,
  );
});

test("an added lamp responds to its wired branch and protection", () => {
  let state = addDevice(createInitialState(), "lamp", 1200, 850);
  state = connectTerminals(
    state,
    "breaker-iluminacion:phaseOut",
    "component-1:phase",
  );
  state = connectTerminals(
    state,
    "breaker-iluminacion:neutralOut",
    "component-1:neutral",
  );

  assert.equal(getLampStates(state)["component-1"], true);
  assert.equal(
    getLampStates(toggleDevice(state, "breaker-iluminacion"))["component-1"],
    false,
  );
});

test("a two-pole thermomagnetic breaker interrupts the neutral pole too", () => {
  let state = addDevice(createInitialState(), "lamp", 1200, 850);
  state = connectTerminals(
    state,
    "differential:phaseOut",
    "component-1:phase",
  );
  state = connectTerminals(
    state,
    "breaker-iluminacion:neutralOut",
    "component-1:neutral",
  );

  assert.equal(getLampStates(state)["component-1"], true);
  assert.equal(
    getLampStates(toggleDevice(state, "breaker-iluminacion"))["component-1"],
    false,
  );
});

test("a selected cable can be curved and straightened without changing continuity", () => {
  let state = toggleDevice(createInitialState(), "switch-dormitorio");
  const cable = state.wires.find(
    ({ from, to }) =>
      (from === "breaker-iluminacion:phaseOut" && to === "switch-dormitorio:in") ||
      (to === "breaker-iluminacion:phaseOut" && from === "switch-dormitorio:in"),
  );
  const straight = toggleWireCurve(state, cable.id);
  const curved = toggleWireCurve(straight, cable.id);

  assert.equal(straight.wires.find(({ id }) => id === cable.id).curved, false);
  assert.equal(curved.wires.find(({ id }) => id === cable.id).curved, true);
  assert.equal(getCircuitView(curved, "dormitorio").lampOn, true);
  assert.equal(getCircuitView(straight, "dormitorio").lampOn, true);
});

test("a cable bend can be dragged and keeps the circuit connected", () => {
  let state = toggleDevice(createInitialState(), "switch-dormitorio");
  const cable = state.wires.find(
    ({ from, to }) =>
      (from === "switch-dormitorio:out" && to === "lamp-dormitorio:phase") ||
      (to === "switch-dormitorio:out" && from === "lamp-dormitorio:phase"),
  );
  const bent = moveWireBend(state, cable.id, 0, 920, 505);
  const movedCable = bent.wires.find(({ id }) => id === cable.id);

  assert.deepEqual(movedCable.via[0], { x: 920, y: 505 });
  assert.deepEqual(movedCable.via[1], { x: 880, y: 900 });
  assert.equal(movedCable.curved, true);
  assert.equal(getCircuitView(bent, "dormitorio").lampOn, true);
});

test("demo cable routes include visible bends while direct cables remain straight", () => {
  const state = createInitialState();

  assert.ok(state.wires.some(({ via, curved }) => via.length > 0 && curved));
  assert.ok(state.wires.some(({ via, curved }) => via.length === 0 && !curved));
});
