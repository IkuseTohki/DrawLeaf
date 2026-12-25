const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadMatrixExport(overrides = {}) {
  const makeEl = () => ({
    style: {},
    value: "",
    textContent: "",
    innerHTML: "",
    dataset: {},
    classList: {
      add() {},
      remove() {},
      toggle() {
        return false;
      },
      contains() {
        return false;
      },
    },
    addEventListener() {},
    removeEventListener() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    closest() {
      return null;
    },
    appendChild() {},
    setAttribute() {},
    click() {},
  });

  const tableEl = makeEl();
  const elements = new Map([["matrix-table-dom", tableEl]]);

  const docData = overrides.docData || {
    nodes: [
      {
        id: "m_b",
        name: "saveUser",
        kind: "method",
        layer: "l1",
        parameters: [],
      },
      {
        id: "m_a",
        name: "findUser",
        kind: "method",
        layer: "l1",
        parameters: [],
      },
    ],
    entities: [
      { id: "e_b", name: "Users", logicalName: "ユーザー" },
      { id: "e_a", name: "AuditLogs", logicalName: "監査" },
    ],
    crudEdges: [
      {
        id: "c1",
        nodeId: "m_b",
        entityId: "e_b",
        actions: [{ type: "DELETE" }],
      },
      { id: "c2", nodeId: "m_a", entityId: "e_a", actions: [{ type: "READ" }] },
    ],
    layers: [
      {
        id: "l1",
        name: "Service",
        color: { background: "#eef", text: "#111" },
      },
    ],
    meta: { projectName: "DrawLeaf" },
  };

  const windowObj = {
    addEventListener() {},
    DrawLeaf: {
      currentViewMode: "graph",
      matrixFilter: "all",
      docData,
      graphContainer: makeEl(),
      network: { redraw() {}, selectNodes() {}, focus() {} },
      closeLayerDrawer() {},
      hideInspector() {},
      formatParameters() {
        return "";
      },
      escapeHtml(s) {
        return String(s || "");
      },
      showToast() {},
    },
  };

  const documentMock = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl());
      return elements.get(id);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    body: makeEl(),
  };

  const context = vm.createContext({
    window: windowObj,
    document: documentMock,
    Intl,
    Set,
    Map,
    Array,
    Object,
    Boolean,
    Number,
    String,
    JSON,
    console,
  });

  const relPath = "app/js/matrix-export.js";
  const code = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
  vm.runInContext(code, context, { filename: relPath });
  return { DL: windowObj.DrawLeaf, tableEl };
}

test("デフォルトソートが名前順になり、C/R/U/D フィルタと表示切替が反映される", () => {
  const { DL, tableEl } = loadMatrixExport();

  DL.renderMatrixTable();
  const firstIdx = tableEl.innerHTML.indexOf("findUser");
  const secondIdx = tableEl.innerHTML.indexOf("saveUser");
  assert.ok(firstIdx !== -1 && secondIdx !== -1 && firstIdx < secondIdx);

  // DELETE のみに絞ると saveUser のみ残る
  DL.matrixOpFilters = new Set(["DELETE"]);
  DL.renderMatrixTable();
  assert.ok(tableEl.innerHTML.includes("saveUser"));
  assert.ok(!tableEl.innerHTML.includes("findUser"));

  // 行非表示で saveUser を隠せる
  DL.matrixHiddenRowIds.add("m_b");
  DL.renderMatrixTable();
  assert.ok(!tableEl.innerHTML.includes("saveUser"));
});

test("右側表示切替パネルの開閉と graph 切替時のクローズが動作する", () => {
  const { DL } = loadMatrixExport();
  assert.equal(typeof DL.openMatrixVisibilityDrawer, "function");
  assert.equal(typeof DL.closeMatrixVisibilityDrawer, "function");
  assert.doesNotThrow(() => {
    DL.openMatrixVisibilityDrawer();
    DL.switchViewMode("graph");
  });
});
