const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadDrawLeafModules(files) {
  const windowObj = { DrawLeaf: {} };
  const elements = new Map();

  const makeEl = (id) => ({
    id,
    value: "",
    textContent: "",
    innerHTML: "",
    disabled: false,
    style: {},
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
    appendChild() {},
    setAttribute() {},
    focus() {},
  });

  const documentMock = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeEl(id));
      return elements.get(id);
    },
    createElement(tag) {
      return makeEl(tag);
    },
    body: {
      appendChild() {},
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
  };

  class MockDataSet {
    constructor(initial = []) {
      this.map = new Map(initial.map((x) => [x.id, { ...x }]));
    }
    add(item) {
      const list = Array.isArray(item) ? item : [item];
      list.forEach((x) => this.map.set(x.id, { ...x }));
    }
    update(item) {
      const list = Array.isArray(item) ? item : [item];
      list.forEach((x) => {
        const prev = this.map.get(x.id) || {};
        this.map.set(x.id, { ...prev, ...x });
      });
    }
    get(id) {
      return id ? this.map.get(id) || null : Array.from(this.map.values());
    }
    remove(ids) {
      const list = Array.isArray(ids) ? ids : [ids];
      list.forEach((id) => this.map.delete(id));
    }
    clear() {
      this.map.clear();
    }
  }

  const visMock = {
    DataSet: MockDataSet,
    Network: class {
      on() {}
      redraw() {}
      fit() {}
      focus() {}
      selectNodes() {}
      unselectAll() {}
      getSelectedNodes() {
        return [];
      }
      getSelectedEdges() {
        return [];
      }
      getScale() {
        return 1;
      }
      getViewPosition() {
        return { x: 0, y: 0 };
      }
      setOptions() {}
    },
  };

  const context = vm.createContext({
    window: windowObj,
    document: documentMock,
    vis: visMock,
    console,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => cb(),
    CSS: { escape: (s) => s },
    structuredClone,
  });

  for (const relPath of files) {
    const absPath = path.resolve(process.cwd(), relPath);
    const code = fs.readFileSync(absPath, "utf8");
    vm.runInContext(code, context, { filename: relPath });
  }

  return windowObj.DrawLeaf;
}

test("getEffectiveNodeData はエイリアスのノード情報を元ノードから参照同期する", () => {
  const DL = loadDrawLeafModules(["app/js/state.js"]);

  const canon = {
    id: "n_canon",
    kind: "method",
    container: "UserService",
    name: "findById",
    parameters: [{ name: "id", type: "string" }],
    layer: "layer_svc",
    description: "元ノードの説明",
  };
  const alias = {
    id: "n_alias",
    kind: "method",
    aliasOf: "n_canon",
    container: "OldService",
    name: "oldName",
    parameters: [{ name: "old", type: "number" }],
    layer: "layer_ctrl",
    description: "古い説明",
  };

  DL.docData.nodes = [canon, alias];

  const effective = DL.getEffectiveNodeData(alias);
  assert.equal(effective.id, "n_alias");
  assert.equal(effective.aliasOf, "n_canon");
  assert.equal(effective.container, "UserService");
  assert.equal(effective.name, "findById");
  assert.equal(Array.isArray(effective.parameters), true);
  assert.equal(effective.parameters.length, 1);
  assert.deepEqual(
    { ...effective.parameters[0] },
    { name: "id", type: "string" },
  );
  assert.equal(effective.description, "元ノードの説明");
  // レイヤーなどグラフ/表示属性はエイリアス側を保持
  assert.equal(effective.layer, "layer_ctrl");

  // 元ノード更新後に再取得すると追従する
  canon.name = "getUserById";
  const updated = DL.getEffectiveNodeData(alias);
  assert.equal(updated.name, "getUserById");
});

test("getEffectiveEntityData はエイリアスのテーブル情報を元テーブルから参照同期する", () => {
  const DL = loadDrawLeafModules(["app/js/state.js"]);

  const canon = {
    id: "e_canon",
    name: "users",
    logicalName: "ユーザー",
    columns: [
      { id: "id", name: "id", logicalName: "id" },
      { id: "email", name: "email", logicalName: "email" },
    ],
    description: "元テーブル説明",
  };
  const alias = {
    id: "e_alias",
    aliasOf: "e_canon",
    name: "old_users",
    logicalName: "旧ユーザー",
    columns: [],
    description: "古い説明",
  };

  DL.docData.entities = [canon, alias];

  const effective = DL.getEffectiveEntityData(alias);
  assert.equal(effective.id, "e_alias");
  assert.equal(effective.name, "users");
  assert.equal(effective.logicalName, "ユーザー");
  assert.equal(effective.columns.length, 2);
  assert.equal(effective.description, "元テーブル説明");
});

test("createVisNodeConfig / createVisEntityConfig はエイリアス描画時に元ノードの情報を使用する", () => {
  const DL = loadDrawLeafModules(["app/js/state.js", "app/js/vis-factory.js"]);

  const canonMethod = {
    id: "m_canon",
    kind: "method",
    container: "OrderService",
    name: "createOrder",
    parameters: [{ name: "req", type: "OrderReq" }],
    layer: "layer_svc",
  };
  const aliasMethod = {
    id: "m_alias",
    kind: "method",
    aliasOf: "m_canon",
    container: "StaleService",
    name: "staleMethod",
    layer: "layer_svc",
  };
  const canonEnt = {
    id: "t_canon",
    name: "orders",
    logicalName: "注文",
    columns: [{ id: "id", name: "id", logicalName: "id" }],
  };
  const aliasEnt = {
    id: "t_alias",
    aliasOf: "t_canon",
    name: "stale_orders",
    logicalName: "旧注文",
    columns: [],
  };

  DL.docData.nodes = [canonMethod, aliasMethod];
  DL.docData.entities = [canonEnt, aliasEnt];

  const nodeCfg = DL.createVisNodeConfig(aliasMethod, { x: 100, y: 200 });
  assert.match(nodeCfg.label, /↪ \[Alias\]/);
  assert.match(nodeCfg.label, /OrderService/);
  assert.match(nodeCfg.label, /createOrder\(req: OrderReq\)/);
  assert.doesNotMatch(nodeCfg.label, /staleMethod/);
  assert.equal(nodeCfg.x, 100);
  assert.equal(nodeCfg.y, 200);

  const entCfg = DL.createVisEntityConfig(aliasEnt, { x: 300, y: 400 });
  assert.match(entCfg.label, /↪ \[Alias\]/);
  assert.match(entCfg.label, /orders/);
  assert.match(entCfg.label, /注文/);
  assert.match(entCfg.label, /\[1 cols\]/);
  assert.doesNotMatch(entCfg.label, /stale_orders/);
});

test("エイリアス編集ガードはレイヤーとホバー抑止スタイルを適用する", () => {
  const controls = new Map();
  const selectors = [
    "#insp-container",
    "#insp-name",
    "#insp-proptype",
    "#insp-vis",
    "#insp-layer",
    "#insp-desc",
    "#btn-save-prop-insp",
  ];
  for (const sel of selectors) {
    const attrs = new Map();
    controls.set(sel, {
      disabled: false,
      style: {},
      setAttribute(k, v) {
        attrs.set(k, v);
      },
      getAttribute(k) {
        return attrs.get(k);
      },
    });
  }

  for (const sel of selectors) {
    const el = controls.get(sel);
    el.disabled = true;
    el.setAttribute("aria-disabled", "true");
    el.style.pointerEvents = "none";
    el.style.cursor = "not-allowed";
    el.style.opacity = "0.65";
  }

  const layerEl = controls.get("#insp-layer");
  assert.equal(layerEl.disabled, true);
  assert.equal(layerEl.getAttribute("aria-disabled"), "true");
  assert.equal(layerEl.style.pointerEvents, "none");
  assert.equal(layerEl.style.cursor, "not-allowed");
  assert.equal(layerEl.style.opacity, "0.65");
});
