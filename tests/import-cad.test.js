import test from "node:test";
import assert from "node:assert/strict";
import { buildStateFromCad, encodeCad, readCadFromHash } from "../src/import-cad.js";
import { getCircuitView, getLampStates, validateTerminal } from "../src/simulator.js";

const descriptor = {
  v: 1,
  nombre: "Casa",
  circuitos: [
    {
      id: "c1", nombre: "IUG 1", tipo: "IUG", proteccion: 10,
      puntos: [
        { id: "a", tipo: "luz", x: 100, y: 100 },
        { id: "b", tipo: "luz", x: 300, y: 100 },
        { id: "s1", tipo: "combinacion", x: 120, y: 200 },
        { id: "s2", tipo: "combinacion", x: 280, y: 200 },
      ],
    },
    { id: "c2", nombre: "TUG", tipo: "TUG", proteccion: 16, puntos: [{ id: "t", tipo: "toma2", x: 1, y: 1 }] },
    { id: "c3", nombre: "TUE", tipo: "TUE", proteccion: 20, puntos: [{ id: "ac", tipo: "aire", x: 1, y: 1 }] },
  ],
};

test("el hash round-trip devuelve el descriptor", () => {
  const out = readCadFromHash("#cad=" + encodeCad(descriptor));
  assert.equal(out.nombre, "Casa");
  assert.equal(readCadFromHash("#otro"), null);
});

test("el estado importado tiene terminales válidos y circuitos", () => {
  const state = buildStateFromCad(descriptor);
  assert.equal(state.circuits.length, 3);
  const ids = new Set(state.devices.map((d) => d.id));
  for (const w of state.wires) {
    for (const ref of [w.from, w.to]) {
      assert.ok(ids.has(ref.split(":")[0]), ref);
      validateTerminal(state, ref);
    }
  }
  assert.ok(getCircuitView(state, "c1"));
  assert.ok(getLampStates(state));
});
