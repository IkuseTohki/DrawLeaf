const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function makeClassList() {
  const set = new Set();
  return {
    add(...names) {
      names.forEach((n) => set.add(n));
    },
    remove(...names) {
      names.forEach((n) => set.delete(n));
    },
    toggle(name, force) {
      if (force === undefined) {
        if (set.has(name)) {
          set.delete(name);
          return false;
        }
        set.add(name);
        return true;
      }
      if (force) set.add(name);
      else set.delete(name);
      return Boolean(force);
    },
    contains(name) {
      return set.has(name);
    },
  };
}

function makeEl(tagName = "DIV", attrs = {}) {
  const listeners = new Map();
  return {
    tagName,
    style: {},
    value: "",
    textContent: "",
    innerHTML: "",
    dataset: { ...attrs },
    classList: makeClassList(),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener() {},
    dispatch(type, event = {}) {
      for (const fn of listeners.get(type) || []) fn(event);
    },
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
    click() {
      this.dispatch("click", { stopPropagation() {} });
    },
  };
}

function loadMatrixExport(overrides = {}) {
  const tableEl = makeEl("TABLE");
  const drawerEl = makeEl("ASIDE");
  const toggleBtnEl = makeEl("BUTTON");
  const closeBtnEl = makeEl("BUTTON");
  const visPanelEl = makeEl("DIV");
  const elements = new Map([
    ["matrix-table-dom", tableEl],
    ["matrix-visibility-drawer", drawerEl],
    ["btn-toggle-matrix-visibility", toggleBtnEl],
    ["btn-close-matrix-visibility", closeBtnEl],
    ["matrix-visibility-panel", visPanelEl],
  ]);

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
      {
        id: "p_1",
        name: "currentUser",
        kind: "property",
        container: "Session",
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
      {
        id: "c3",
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
  };

  const selectedNodesHistory = [];
  const focusedHistory = [];
  const highlightedHistory = [];

  const windowObj = {
    addEventListener() {},
    DrawLeaf: {
      currentViewMode: "graph",
      matrixFilter: "all",
      docData,
      graphContainer: makeEl(),
      network: {
        redraw() {},
        selectNodes(ids) {
          selectedNodesHistory.push(Array.from(ids));
        },
        focus(id) {
          focusedHistory.push(id);
        },
      },
      highlightEdges(ids) {
        highlightedHistory.push(ids);
      },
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

  return {
    DL: windowObj.DrawLeaf,
    tableEl,
    drawerEl,
    toggleBtnEl,
    closeBtnEl,
    visPanelEl,
    selectedNodesHistory,
    focusedHistory,
    highlightedHistory,
  };
}

test("デフォルトソートが名前順になり、C/R/U/D フィルタと行・列の表示切替が反映される", () => {
  const { DL, tableEl, visPanelEl } = loadMatrixExport();

  DL.renderMatrixTable();
  const firstRow = tableEl.innerHTML.indexOf("findUser");
  const secondRow = tableEl.innerHTML.indexOf("saveUser");
  assert.ok(firstRow !== -1 && secondRow !== -1 && firstRow < secondRow);

  const firstCol = tableEl.innerHTML.indexOf("AuditLogs");
  const secondCol = tableEl.innerHTML.indexOf("Users");
  assert.ok(firstCol !== -1 && secondCol !== -1 && firstCol < secondCol);

  // 表示切替パネルに全行・全列のチェックボックスが出力される
  assert.match(visPanelEl.innerHTML, /data-vis-kind="row" data-vis-id="m_a"/);
  assert.match(visPanelEl.innerHTML, /data-vis-kind="col" data-vis-id="e_a"/);
  assert.match(visPanelEl.innerHTML, /data-vis-kind="col" data-vis-id="p_1"/);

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

test("右側表示切替パネルは open/close/toggle で状態が変わり、graph 切替時に自動で閉じる", () => {
  const { DL, drawerEl, toggleBtnEl, closeBtnEl } = loadMatrixExport();

  assert.equal(drawerEl.classList.contains("open"), false);
  assert.equal(toggleBtnEl.classList.contains("active-toggle"), false);

  toggleBtnEl.click();
  assert.equal(drawerEl.classList.contains("open"), true);
  assert.equal(toggleBtnEl.classList.contains("active-toggle"), true);

  closeBtnEl.click();
  assert.equal(drawerEl.classList.contains("open"), false);
  assert.equal(toggleBtnEl.classList.contains("active-toggle"), false);

  DL.openMatrixVisibilityDrawer();
  assert.equal(drawerEl.classList.contains("open"), true);

  DL.switchViewMode("graph");
  assert.equal(drawerEl.classList.contains("open"), false);
  assert.equal(toggleBtnEl.classList.contains("active-toggle"), false);
});

test("十字ハイライトの colIdx 連番性と hover / mouseleave の対象範囲を検証する", () => {
  const { DL, tableEl } = loadMatrixExport();

  DL.renderMatrixTable();

  // entities (e_a, e_b -> 0, 1) と props (p_1 -> 2) が欠番・重複なく連番であること
  assert.doesNotMatch(tableEl.innerHTML, /data-col-idx="undefined"/);
  const colMatches = [
    ...tableEl.innerHTML.matchAll(/data-col-idx="(\d+)"/g),
  ].map((m) => Number(m[1]));
  assert.ok(colMatches.length > 0);
  const uniqueCols = [...new Set(colMatches)].sort((a, b) => a - b);
  assert.deepEqual(uniqueCols, [0, 1, 2]);

  const makeNode = (tag, attrs = {}) => {
    const classes = new Set();
    return {
      tagName: tag,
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
  const td02 = makeNode("TD", { rowIdx: "0", colIdx: "2" });
  const td10 = makeNode("TD", { rowIdx: "1", colIdx: "0" });
  const td12 = makeNode("TD", { rowIdx: "1", colIdx: "2" });
  const th0 = makeNode("TH", { nthChild: 2 }); // col 0 -> nth-child(2)
  const th2 = makeNode("TH", { nthChild: 4 }); // col 2 (prop) -> nth-child(4)
  const allNodes = [tr0, tr1, td00, td02, td10, td12, th0, th2];

  const seenSelectors = [];
  tableEl.querySelectorAll = (selector) => {
    seenSelectors.push(selector);
    const parts = selector.split(",").map((s) => s.trim());
    return allNodes.filter((el) => parts.some((p) => el.matches(p)));
  };

  // props列 (colIdx = 2) にホバー
  tableEl.onmouseover({
    target: {
      closest(sel) {
        if (sel === "td[data-col-idx]") return td02;
        if (sel === "tr[data-row-idx]") return tr0;
        return null;
      },
    },
  });

  assert.ok(seenSelectors.some((s) => s.includes("thead th:nth-child(4)")));
  assert.equal(tr0.classList.contains("matrix-hover-row"), true);
  assert.equal(tr1.classList.contains("matrix-hover-row"), false);
  assert.equal(td02.classList.contains("matrix-hover-cell"), true);
  assert.equal(td12.classList.contains("matrix-hover-col"), true);
  assert.equal(th2.classList.contains("matrix-hover-col"), true);
  assert.equal(td00.classList.contains("matrix-hover-col"), false);
  assert.equal(th0.classList.contains("matrix-hover-col"), false);

  // mouseleave で全クラス解除
  tableEl.onmouseleave();
  for (const el of allNodes) {
    assert.equal(el.classList.contains("matrix-hover-row"), false);
    assert.equal(el.classList.contains("matrix-hover-col"), false);
    assert.equal(el.classList.contains("matrix-hover-cell"), false);
  }
});

test("マトリクスのセルクリックで対象ノードとCRUDエッジを強調してグラフへ遷移する", () => {
  const {
    DL,
    tableEl,
    selectedNodesHistory,
    focusedHistory,
    highlightedHistory,
  } = loadMatrixExport();

  DL.switchViewMode("matrix");
  DL.renderMatrixTable();

  const cellTarget = {
    dataset: { nodeId: "m_b", entityId: "e_b" },
    closest(sel) {
      return sel === ".matrix-jump-cell" ? this : null;
    },
  };
  tableEl.onclick({ target: cellTarget });

  assert.equal(DL.currentViewMode, "graph");
  assert.deepEqual([...DL.highlightedEdgeIds], ["c1"]);
  assert.deepEqual(highlightedHistory, [["c1"]]);
  assert.deepEqual(selectedNodesHistory, [["m_b", "e_b"]]);
  assert.deepEqual(focusedHistory, ["m_b"]);
});

test("エイリアスIDのCRUDエッジがカノニカル側へ集約され、エイリアスは重複行・重複列にならない", () => {
  const { DL, tableEl } = loadMatrixExport({
    docData: {
      nodes: [
        {
          id: "m_canon",
          name: "findUser",
          kind: "method",
          layer: "l1",
          parameters: [],
        },
        {
          id: "m_alias",
          name: "findUserAlias",
          kind: "method",
          layer: "l1",
          aliasOf: "m_canon",
          parameters: [],
        },
      ],
      entities: [
        { id: "e_canon", name: "Users", logicalName: "ユーザー" },
        {
          id: "e_alias",
          name: "UsersAlias",
          logicalName: "別名",
          aliasOf: "e_canon",
        },
      ],
      crudEdges: [
        {
          id: "c1",
          nodeId: "m_canon",
          entityId: "e_canon",
          actions: [{ type: "READ" }],
        },
        {
          id: "c2",
          nodeId: "m_alias",
          entityId: "e_alias",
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

  assert.match(tableEl.innerHTML, /data-node-id="m_canon"/);
  assert.doesNotMatch(tableEl.innerHTML, /data-node-id="m_alias"/);
  assert.match(tableEl.innerHTML, /data-entity-id="e_canon"/);
  assert.doesNotMatch(tableEl.innerHTML, /data-entity-id="e_alias"/);
  assert.match(tableEl.innerHTML, /badge-r/);
  assert.match(tableEl.innerHTML, /badge-u/);
});

test("表示対象が0件のときは空表示メッセージを出す", () => {
  const { DL, tableEl } = loadMatrixExport();

  DL.matrixHiddenRowIds.add("m_a");
  DL.matrixHiddenRowIds.add("m_b");
  DL.renderMatrixTable();

  assert.match(tableEl.innerHTML, /表示するメソッドまたは対象/);
});

test("行ヘッダ・プロパティ列ヘッダのクリックでもグラフ遷移が発火する", () => {
  const { DL, tableEl, selectedNodesHistory, focusedHistory } =
    loadMatrixExport();

  DL.switchViewMode("matrix");
  DL.renderMatrixTable();

  tableEl.onclick({
    target: {
      dataset: { nodeId: "m_a" },
      closest(sel) {
        return sel === ".matrix-jump-row" ? this : null;
      },
    },
  });
  assert.deepEqual(selectedNodesHistory.at(-1), ["m_a"]);
  assert.equal(focusedHistory.at(-1), "m_a");

  tableEl.onclick({
    target: {
      dataset: { nodeId: "p_1" },
      closest(sel) {
        return sel === ".matrix-jump-col" ? this : null;
      },
    },
  });
  assert.deepEqual(selectedNodesHistory.at(-1), ["p_1"]);
  assert.equal(focusedHistory.at(-1), "p_1");
});
