"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app");

test("structuredClone が存在しない環境でも polyfill で補完して起動できる", async () => {
  const app = await loadApp({
    setup(win) {
      delete win.structuredClone;
    },
  });
  assert.equal(typeof app.window.structuredClone, "function");
  assert.deepEqual(app.plain(app.window.structuredClone({ a: 1, b: [2, 3] })), {
    a: 1,
    b: [2, 3],
  });
  assert.deepEqual(app.errors, []);
});
