"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app");

test("アプリがエラーなく起動し、主要要素が存在する", async () => {
  const app = await loadApp();
  assert.deepEqual(app.errors, []);
  assert.ok(app.$("graph-view"), "graph-view が存在する");
  assert.ok(app.$("floating-inspector"), "floating-inspector が存在する");
  assert.ok(app.$("context-menu"), "context-menu が存在する");
});
