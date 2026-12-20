"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/app");

function seedVisibilityGraph(app) {
  const DL = app.window.DrawLeaf;
  DL.hiddenLayerIds.clear();
  DL.docData = {
    version: "1.0",
    meta: {
      projectName: "JumpVisibilityTest",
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
    callEdges: [{ id: "e_call", fromNodeId: "n_vis", toNodeId: "n_hid" }],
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
  return DL;
}

test("#1 レイヤー非表示ノードへのジャンプはサイレント解除せず確認トーストを出す", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);

  const jumped = DL.jumpToElement("n_hid", {
    openInspector: true,
    silentToast: true,
  });

  assert.equal(jumped, false);
  assert.equal(DL.hiddenLayerIds.has("l_hidden"), true);
  assert.equal(DL.visNodes.get("n_hid").hidden, true);
  assert.ok(app.$("toast-msg").textContent.includes("解除して移動"));
});

test("#1 確認トーストの「解除して移動」で対象レイヤーのみ解除して遷移できる", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);
  let inspectedId = null;
  DL.showNodeInspector = (id) => {
    inspectedId = id;
  };

  DL.jumpToElement("n_hid", { openInspector: true, silentToast: true });
  const btn = app.$("toast-reveal-jump-btn");
  assert.ok(btn, "解除して移動ボタンが表示される");
  btn.click();

  assert.equal(DL.hiddenLayerIds.has("l_hidden"), false);
  assert.equal(DL.visNodes.get("n_hid").hidden, false);
  assert.equal(inspectedId, "n_hid");
});

test("#1 検索で非表示ノードがヒットしてもサイレントに解除されない", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);

  DL.performSearch("SecretRepo");

  assert.equal(DL.hiddenLayerIds.has("l_hidden"), true);
  assert.equal(DL.visNodes.get("n_hid").hidden, true);
  assert.ok(app.$("toast-msg").textContent.includes("解除して移動"));
});

test("jumpToElement はエッジID指定で showEdgeInspector を呼び、silentToast/toastMessage を尊重する", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);
  let edgeInspectedId = null;
  DL.showEdgeInspector = (id) => {
    edgeInspectedId = id;
  };

  const ok = DL.jumpToElement("e_call", {
    openInspector: true,
    toastMessage: "エッジへ移動",
  });

  assert.equal(ok, true);
  assert.equal(edgeInspectedId, "e_call");
  assert.equal(app.$("toast-msg").textContent, "エッジへ移動");
});
