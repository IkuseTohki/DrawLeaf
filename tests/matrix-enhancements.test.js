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

test("十字ハイライトが対象行・列・ヘッダに付与され、mouseleave で解除される", () => {
  const { DL, tableEl } = loadMatrixExport();
  const hoverTargets = [];
  const makeHoverEl = (tagName, attrs = {}) => {
    const classes = new Set();
    return {
      tagName,
      dataset: { ...attrs },
      classList: {
        add(...names) {
          names.forEach((n) => classes.add(n));
        },
        remove(...names) {
          names.forEach((n) => classes.delete(n));
        },
        contains(n) {
          return classes.has(n);
        },
      },
      _classes: classes,
    };
  };

  const tr0 = makeHoverEl("TR", { rowIdx: "0" });
  const td00 = makeHoverEl("TD", { rowIdx: "0", colIdx: "0" });
  const td10 = makeHoverEl("TD", { rowIdx: "1", colIdx: "0" });
  const thCol0 = makeHoverEl("TH");
  hoverTargets.push(tr0, td00, td10, thCol0);

  tableEl.querySelectorAll = (selector) => {
    if (
      selector.includes("matrix-hover-row") ||
      selector.includes("matrix-hover-col") ||
      selector.includes("matrix-hover-cell")
    ) {
      return hoverTargets.filter(
        (el) =>
          el.classList.contains("matrix-hover-row") ||
          el.classList.contains("matrix-hover-col") ||
          el.classList.contains("matrix-hover-cell"),
      );
    }
    if (selector.includes('data-col-idx="0"')) {
      return [td00, td10, thCol0];
    }
    return [];
  };

  DL.renderMatrixTable();
  assert.equal(typeof tableEl.onmouseover, "function");
  assert.equal(typeof tableEl.onmouseleave, "function");

  tableEl.onmouseover({
    target: {
      closest(sel) {
        if (sel === "td[data-col-idx]") return td00;
        if (sel === "tr[data-row-idx]") return tr0;
        return null;
      },
    },
  });

  assert.equal(tr0.classList.contains("matrix-hover-row"), true);
  assert.equal(td00.classList.contains("matrix-hover-cell"), true);
  assert.equal(td10.classList.contains("matrix-hover-col"), true);
  assert.equal(thCol0.classList.contains("matrix-hover-col"), true);

  tableEl.onmouseleave();
  assert.equal(tr0.classList.contains("matrix-hover-row"), false);
  assert.equal(td00.classList.contains("matrix-hover-cell"), false);
  assert.equal(td10.classList.contains("matrix-hover-col"), false);
  assert.equal(thCol0.classList.contains("matrix-hover-col"), false);
});

test("十字ハイライトの colIdx 連番性と hover / mouseleave の対象範囲を検証する", () => {
  const { DL, tableEl } = loadMatrixExport({
    docData: {
      nodes: [
        {
          id: "m_a",
          name: "alpha",
          kind: "method",
          layer: "l1",
          parameters: [],
        },
        {
          id: "m_b",
          name: "beta",
          kind: "method",
          layer: "l1",
          parameters: [],
        },
        {
          id: "p_1",
          name: "token",
          kind: "property",
          container: "Session",
          layer: "l1",
          parameters: [],
        },
      ],
      entities: [{ id: "e_1", name: "Users", logicalName: "ユーザー" }],
      crudEdges: [
        {
          id: "c1",
          nodeId: "m_a",
          entityId: "e_1",
          actions: [{ type: "READ" }],
        },
        {
          id: "c2",
          nodeId: "m_b",
          entityId: "p_1",
          actions: [{ type: "UPDATE" }],
        },
      ],
      layers: [
        {
          id: "l1",
          name: "Service",
          color: { background: "#eef", text: "#111" },
        },
      ],
      meta: { projectName: "DrawLeaf" },
    },
  });

  DL.renderMatrixTable();

  // 1. 生成HTMLに undefined や重複・欠番がないか確認
  assert.doesNotMatch(tableEl.innerHTML, /data-col-idx="undefined"/);
  const colMatches = [
    ...tableEl.innerHTML.matchAll(/data-col-idx="(\d+)"/g),
  ].map((m) => Number(m[1]));
  assert.ok(colMatches.length > 0);
  const uniqueCols = [...new Set(colMatches)].sort((a, b) => a - b);
  assert.deepEqual(uniqueCols, [0, 1]);

  // 2. 実セレクタを解釈する最小DOMモックで hover / leave を検証
  const makeNode = (tag, attrs = {}) => {
    const classes = new Set();
    const removed = [];
    return {
      tagName: tag,
      dataset: { ...attrs },
      _removed: removed,
      classList: {
        add(...names) {
          names.forEach((n) => classes.add(n));
        },
        remove(...names) {
          removed.push(...names);
          names.forEach((n) => classes.delete(n));
        },
        contains(n) {
          return classes.has(n);
        },
      },
      matches(sel) {
        const colEq = sel.match(/^td\[data-col-idx="(\d+)"\]$/);
        if (colEq) return tag === "TD" && attrs.colIdx === colEq[1];
        const nthTh = sel.match(/^thead th:nth-child\((\d+)\)$/);
        if (nthTh) return tag === "TH" && attrs.nthChild === Number(nthTh[1]);
        if (sel === ".matrix-hover-row") return classes.has("matrix-hover-row");
        if (sel === ".matrix-hover-col") return classes.has("matrix-hover-col");
        if (sel === ".matrix-hover-cell")
          return classes.has("matrix-hover-cell");
        return false;
      },
    };
  };

  const tr0 = makeNode("TR", { rowIdx: "0" });
  const tr1 = makeNode("TR", { rowIdx: "1" });
  const td00 = makeNode("TD", { rowIdx: "0", colIdx: "0" });
  const td01 = makeNode("TD", { rowIdx: "0", colIdx: "1" });
  const td10 = makeNode("TD", { rowIdx: "1", colIdx: "0" });
  const td11 = makeNode("TD", { rowIdx: "1", colIdx: "1" });
  const th1 = makeNode("TH", { nthChild: 2 }); // col 0 -> nth-child(2)
  const th2 = makeNode("TH", { nthChild: 3 }); // col 1 (prop) -> nth-child(3)
  const allNodes = [tr0, tr1, td00, td01, td10, td11, th1, th2];

  const seenSelectors = [];
  tableEl.querySelectorAll = (selector) => {
    seenSelectors.push(selector);
    const parts = selector.split(",").map((s) => s.trim());
    return allNodes.filter((el) => parts.some((p) => el.matches(p)));
  };

  // props列 (colIdx = 1) にホバー
  tableEl.onmouseover({
    target: {
      closest(sel) {
        if (sel === "td[data-col-idx]") return td01;
        if (sel === "tr[data-row-idx]") return tr0;
        return null;
      },
    },
  });

  assert.ok(seenSelectors.some((s) => s.includes("thead th:nth-child(3)")));
  assert.equal(tr0.classList.contains("matrix-hover-row"), true);
  assert.equal(tr1.classList.contains("matrix-hover-row"), false);
  assert.equal(td01.classList.contains("matrix-hover-cell"), true);
  assert.equal(td11.classList.contains("matrix-hover-col"), true);
  assert.equal(th2.classList.contains("matrix-hover-col"), true);
  assert.equal(td00.classList.contains("matrix-hover-col"), false);
  assert.equal(th1.classList.contains("matrix-hover-col"), false);

  // mouseleave で全クラス解除
  tableEl.onmouseleave();
  for (const el of allNodes) {
    assert.equal(el.classList.contains("matrix-hover-row"), false);
    assert.equal(el.classList.contains("matrix-hover-col"), false);
    assert.equal(el.classList.contains("matrix-hover-cell"), false);
  }
});
