"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app");

test("#6 検索解除後に隠していたレイヤーのノードが再非表示へ同期される", async () => {
  const app = await loadApp();
  const DL = app.window.DrawLeaf;

  DL.hiddenLayerIds.clear();
  DL.docData = {
    version: "1.0",
    meta: {
      projectName: "SearchSyncTest",
      createdAt: "",
      updatedAt: "",
      description: "",
    },
    layers: [
      {
        id: "l_visible",
        name: "Controller",
        order: 1,
        color: { background: "#dbeafe", border: "#2563eb", text: "#1e3a8a" },
      },
      {
        id: "l_hidden",
        name: "Repository",
        order: 2,
        color: { background: "#fef9c3", border: "#ca8a04", text: "#713f12" },
      },
    ],
    entities: [],
    nodes: [
      {
        id: "n_vis",
        name: "Entry",
        container: "Ctrl",
        layer: "l_visible",
        kind: "method",
      },
      {
        id: "n_hid",
        name: "SecretRepo",
        container: "Repo",
        layer: "l_hidden",
        kind: "method",
      },
      {
        id: "n_hid2",
        name: "OtherRepo",
        container: "Repo",
        layer: "l_hidden",
        kind: "method",
      },
    ],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: {
      positions: {
        n_vis: { x: 0, y: 0 },
        n_hid: { x: 100, y: 0 },
        n_hid2: { x: 200, y: 0 },
      },
    },
  };
  DL.hiddenLayerIds.add("l_hidden");
  DL.renderFromData(false);

  DL.performSearch("SecretRepo");
  assert.equal(DL.visNodes.get("n_hid").hidden, false);
  assert.equal(DL.visNodes.get("n_vis").hidden, false);

  DL.clearSearch();
  if (typeof DL.syncLayerVisibilityState === "function") {
    DL.syncLayerVisibilityState();
  }

  assert.equal(DL.hiddenLayerIds.has("l_hidden"), true);
  assert.equal(DL.visNodes.get("n_hid").hidden, true);
  assert.equal(DL.visNodes.get("n_hid2").hidden, true);
  assert.equal(DL.visNodes.get("n_vis").hidden, false);
});
