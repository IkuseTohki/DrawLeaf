"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app");

function seedGraph(app, docData) {
  const DL = app.window.DrawLeaf;
  DL.docData = docData;
  DL.renderFromData(false);
  return DL;
}

function openContextMenuOnNode(app, nodeId) {
  const DL = app.window.DrawLeaf;
  DL.network.getNodeAt = () => nodeId;
  const graphView = app.$("graph-view");
  const ev = new app.window.MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    clientX: 100,
    clientY: 100,
  });
  graphView.dispatchEvent(ev);
  return Array.from(app.$("context-menu").querySelectorAll(".ctx-item")).map(
    (el) => el.textContent,
  );
}

test("Delete キーを押すと選択中のノードが削除される", async () => {
  const app = await loadApp();
  const DL = seedGraph(app, {
    version: "1.0",
    meta: {
      projectName: "Test",
      createdAt: "",
      updatedAt: "",
      description: "",
    },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    entities: [],
    nodes: [
      { id: "n1", name: "Run", container: "Svc", layer: "l1", kind: "method" },
    ],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: { positions: { n1: { x: 0, y: 0 } } },
  });
  DL.network.getSelectedNodes = () => ["n1"];

  app.window.dispatchEvent(
    new app.window.KeyboardEvent("keydown", {
      key: "Delete",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(DL.docData.nodes.length, 0);
});

test("Backspace キーを押すと選択中のノードが削除される", async () => {
  const app = await loadApp();
  const DL = seedGraph(app, {
    version: "1.0",
    meta: {
      projectName: "Test",
      createdAt: "",
      updatedAt: "",
      description: "",
    },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    entities: [],
    nodes: [
      { id: "n1", name: "Run", container: "Svc", layer: "l1", kind: "method" },
    ],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: { positions: { n1: { x: 0, y: 0 } } },
  });
  DL.network.getSelectedNodes = () => ["n1"];

  app.window.dispatchEvent(
    new app.window.KeyboardEvent("keydown", {
      key: "Backspace",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(DL.docData.nodes.length, 0);
});

test("normalizeLoadedDocData がエイリアスの自己参照・多段チェーン・循環・異種コレクション参照を正規化する", async () => {
  const app = await loadApp();
  const DL = app.window.DrawLeaf;

  const normalized = DL.normalizeLoadedDocData({
    version: "1.0",
    meta: { projectName: "AliasTest" },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    nodes: [
      { id: "n_canon", name: "A", container: "S", layer: "l1", kind: "method" },
      {
        id: "n_chain1",
        name: "A",
        container: "S",
        layer: "l1",
        kind: "method",
        aliasOf: "n_canon",
      },
      {
        id: "n_chain2",
        name: "A",
        container: "S",
        layer: "l1",
        kind: "method",
        aliasOf: "n_chain1",
      },
      {
        id: "n_self",
        name: "Self",
        container: "S",
        layer: "l1",
        kind: "method",
        aliasOf: "n_self",
      },
      {
        id: "n_cyc1",
        name: "C1",
        container: "S",
        layer: "l1",
        kind: "method",
        aliasOf: "n_cyc2",
      },
      {
        id: "n_cyc2",
        name: "C2",
        container: "S",
        layer: "l1",
        kind: "method",
        aliasOf: "n_cyc1",
      },
      {
        id: "n_cross",
        name: "X",
        container: "S",
        layer: "l1",
        kind: "method",
        aliasOf: "e1",
      },
    ],
    entities: [{ id: "e1", name: "users", columns: [] }],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: { positions: {} },
  });

  const byId = new Map(normalized.nodes.map((n) => [n.id, n]));
  assert.equal(byId.get("n_chain2").aliasOf, "n_canon");
  assert.equal(byId.get("n_self").aliasOf, undefined);
  assert.equal(byId.get("n_cyc1").aliasOf, undefined);
  assert.equal(byId.get("n_cyc2").aliasOf, undefined);
  assert.equal(byId.get("n_cross").aliasOf, undefined);
});

test("normalizeLoadedDocData が customData など未知フィールドを保持する", async () => {
  const app = await loadApp();
  const DL = app.window.DrawLeaf;

  const normalized = DL.normalizeLoadedDocData({
    version: "1.0",
    meta: { projectName: "UnknownFieldsTest" },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    entities: [],
    nodes: [],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: { positions: {}, viewMode: "graph" },
    customData: { tool: "cli", version: 2 },
    futureFlag: true,
  });

  assert.deepEqual(app.plain(normalized.customData), {
    tool: "cli",
    version: 2,
  });
  assert.equal(normalized.futureFlag, true);
  assert.equal(normalized.layout.viewMode, "graph");
});

test("ポータルを右クリックしたとき、「ここから接続」「ペア側へジャンプ」「削除」のみが表示される", async () => {
  const app = await loadApp();
  seedGraph(app, {
    version: "1.0",
    meta: {
      projectName: "PortalTest",
      createdAt: "",
      updatedAt: "",
      description: "",
    },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    entities: [],
    nodes: [],
    callEdges: [],
    crudEdges: [],
    annotations: [
      {
        id: "pA",
        kind: "portal",
        text: "Flow (A)",
        pairId: "pair1",
        peerId: "pB",
      },
      {
        id: "pB",
        kind: "portal",
        text: "Flow (B)",
        pairId: "pair1",
        peerId: "pA",
      },
    ],
    layout: { positions: { pA: { x: 0, y: 0 }, pB: { x: 200, y: 0 } } },
  });

  const labels = openContextMenuOnNode(app, "pA");
  assert.deepEqual(labels, [
    "🔗 ここから接続",
    "🌀 ペア側へジャンプ",
    "🗑 削除 (Del)",
  ]);
});

test("ペアが存在しないポータルを右クリックしたとき、「ここから接続」「削除」のみが表示される", async () => {
  const app = await loadApp();
  seedGraph(app, {
    version: "1.0",
    meta: {
      projectName: "PortalOrphanTest",
      createdAt: "",
      updatedAt: "",
      description: "",
    },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    entities: [],
    nodes: [],
    callEdges: [],
    crudEdges: [],
    annotations: [{ id: "pA", kind: "portal", text: "Orphan" }],
    layout: { positions: { pA: { x: 0, y: 0 } } },
  });

  const labels = openContextMenuOnNode(app, "pA");
  assert.deepEqual(labels, ["🔗 ここから接続", "🗑 削除 (Del)"]);
});

test("エイリアスを右クリックしたとき、「ノードを複製」「エイリアスを作成」が表示されない", async () => {
  const app = await loadApp();
  seedGraph(app, {
    version: "1.0",
    meta: {
      projectName: "AliasMenuTest",
      createdAt: "",
      updatedAt: "",
      description: "",
    },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    entities: [],
    nodes: [
      { id: "n1", name: "Run", container: "Svc", layer: "l1", kind: "method" },
      {
        id: "n2",
        name: "Run",
        container: "Svc",
        layer: "l1",
        kind: "method",
        aliasOf: "n1",
      },
    ],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: { positions: { n1: { x: 0, y: 0 }, n2: { x: 100, y: 0 } } },
  });

  const labels = openContextMenuOnNode(app, "n2");
  assert.equal(labels.includes("📋 ノードを複製"), false);
  assert.equal(labels.includes("↪ この要素のエイリアスを作成"), false);
  assert.equal(labels.includes("↗ 元要素へジャンプ"), true);
});

test("元ノードを右クリックしたとき、「ノードを複製」「エイリアスを作成」が表示される", async () => {
  const app = await loadApp();
  seedGraph(app, {
    version: "1.0",
    meta: {
      projectName: "CanonMenuTest",
      createdAt: "",
      updatedAt: "",
      description: "",
    },
    layers: [
      {
        id: "l1",
        name: "Service",
        order: 1,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
    ],
    entities: [],
    nodes: [
      { id: "n1", name: "Run", container: "Svc", layer: "l1", kind: "method" },
    ],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: { positions: { n1: { x: 0, y: 0 } } },
  });

  const labels = openContextMenuOnNode(app, "n1");
  assert.equal(labels.includes("📋 ノードを複製"), true);
  assert.equal(labels.includes("↪ この要素のエイリアスを作成"), true);
});
