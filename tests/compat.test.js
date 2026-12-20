"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app");

test("structuredClone が存在しない環境でも起動できる", async () => {
  const app = await loadApp({
    setup(win) {
      delete win.structuredClone;
    },
  });
  assert.equal(app.window.structuredClone, undefined);
  assert.deepEqual(app.errors, []);
});
