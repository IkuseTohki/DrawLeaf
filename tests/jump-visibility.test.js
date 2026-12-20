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
        id: "n_alias",
        name: "Entry",
        container: "Ctrl",
        layer: "l_visible",
        kind: "method",
        aliasOf: "n_vis",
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
        n_alias: { x: 40, y: 0 },
        n_hid: { x: 100, y: 0 },
        n_hid2: { x: 200, y: 0 },
      },
    },
  };
  DL.hiddenLayerIds.add("l_hidden");
  DL.renderFromData(false);
  return DL;
}

test("非表示ノードへのジャンプは上部トーストで「解除して移動」と「キャンセル」を提示する", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);

  const jumped = DL.jumpToElement("n_hid", {
    openInspector: true,
    silentToast: true,
  });

  assert.equal(jumped, false);
  assert.equal(DL.hiddenLayerIds.has("l_hidden"), true);
  assert.equal(DL.visNodes.get("n_hid").hidden, true);
  const topToast = app.$("toast-top");
  assert.ok(topToast && topToast.classList.contains("show"));
  assert.equal(topToast.style.display, "flex");
  assert.ok(app.$("toast-reveal-jump-btn"), "解除して移動ボタンがある");
  assert.ok(app.$("toast-reveal-cancel-btn"), "キャンセルボタンがある");
});

test("「キャンセル」を選ぶと状態を変更せず上部トーストを閉じる", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);

  DL.jumpToElement("n_hid", { openInspector: true, silentToast: true });
  app.$("toast-reveal-cancel-btn").click();

  assert.equal(DL.hiddenLayerIds.has("l_hidden"), true);
  assert.equal(DL.visNodes.get("n_hid").hidden, true);
  assert.equal(DL.pendingRevealJump, null);
  assert.equal(app.$("toast-top").classList.contains("show"), false);
  assert.equal(app.$("toast-top").style.display, "none");
});

test("「解除して移動」で対象レイヤーのみ解除して遷移できる", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);
  let inspectedId = null;
  DL.showNodeInspector = (id) => {
    inspectedId = id;
  };

  DL.jumpToElement("n_hid", { openInspector: true, silentToast: true });
  app.$("toast-reveal-jump-btn").click();

  assert.equal(DL.hiddenLayerIds.has("l_hidden"), false);
  assert.equal(DL.visNodes.get("n_hid").hidden, false);
  assert.equal(inspectedId, "n_hid");
  assert.equal(app.$("toast-top").classList.contains("show"), false);
  assert.equal(app.$("toast-top").style.display, "none");
});

test("検索で非表示ノードがヒットすると一時表示＋上部トーストが出て、クリアで枠ごと消える", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);

  DL.performSearch("SecretRepo");

  assert.equal(DL.hiddenLayerIds.has("l_hidden"), true);
  assert.equal(DL.visNodes.get("n_hid").hidden, false);
  const topToast = app.$("toast-top");
  assert.ok(topToast && topToast.classList.contains("show"));
  assert.equal(topToast.style.display, "flex");
  assert.ok(topToast.textContent.includes("一時的に表示"));

  DL.clearSearch();

  assert.equal(DL.hiddenLayerIds.has("l_hidden"), true);
  assert.equal(DL.visNodes.get("n_hid").hidden, true);
  assert.equal(topToast.classList.contains("show"), false);
  assert.equal(topToast.style.display, "none");
  assert.equal(topToast.textContent, "");
});

test("検索入力欄にフォーカスがなくても Esc で検索条件がクリアされ一時表示と上部トーストが解除される", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);
  const searchInput = app.$("search-input");

  searchInput.value = "SecretRepo";
  DL.performSearch("SecretRepo");
  searchInput.blur();

  assert.equal(DL.currentSearchQuery, "SecretRepo");
  assert.equal(DL.visNodes.get("n_hid").hidden, false);

  app.window.dispatchEvent(
    new app.window.KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );

  assert.equal(DL.currentSearchQuery, "");
  assert.equal(searchInput.value, "");
  assert.equal(DL.visNodes.get("n_hid").hidden, true);
  assert.equal(app.$("toast-top").classList.contains("show"), false);
  assert.equal(app.$("toast-top").style.display, "none");
});

test("jumpToElement はエッジID指定で showEdgeInspector を呼び、軽微な通知は下部トーストに出る", async () => {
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

test("jumpToElement は silentToast: true でトーストを表示せず、toastMessage を尊重する", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);

  DL.showToast("事前通知");
  assert.equal(app.$("toast-msg").textContent, "事前通知");

  const okSilent = DL.jumpToElement("n_vis", {
    openInspector: false,
    silentToast: true,
  });
  assert.equal(okSilent, true);
  assert.equal(app.$("toast-msg").classList.contains("show"), false);

  const okCustom = DL.jumpToElement("n_vis", {
    openInspector: false,
    toastMessage: "テスト",
  });
  assert.equal(okCustom, true);
  assert.equal(app.$("toast-msg").textContent, "テスト");
});

test("エイリアス元へのジャンプでは「元要素へジャンプしました」と表示される", async () => {
  const app = await loadApp();
  const DL = seedVisibilityGraph(app);

  const ok = DL.jumpToElement("n_vis", {
    sourceId: "n_alias",
    jumpKind: "alias",
    openInspector: false,
  });
  assert.equal(ok, true);
  assert.equal(app.$("toast-msg").textContent, "元要素へジャンプしました");
});
