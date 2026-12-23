const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadStateModule() {
  const windowObj = { DrawLeaf: {} };
  const documentMock = {
    getElementById() {
      return null;
    },
    createElement() {
      return { style: {}, classList: { toggle() {} }, setAttribute() {} };
    },
    body: { appendChild() {} },
  };

  const context = vm.createContext({
    window: windowObj,
    document: documentMock,
    console,
    setTimeout,
    clearTimeout,
    structuredClone,
  });

  const relPath = "app/js/state.js";
  const code = fs.readFileSync(path.resolve(process.cwd(), relPath), "utf8");
  vm.runInContext(code, context, { filename: relPath });
  return windowObj.DrawLeaf;
}

test("findDuplicateMethodNode は空白・大文字小文字・引数区切りの揺れを正規化して検出する", () => {
  const DL = loadStateModule();
  DL.docData.nodes = [
    {
      id: "m_canon",
      kind: "method",
      container: "UserService",
      name: "findById",
      parameters: [
        { name: "id", type: "string" },
        { name: "active", type: "boolean" },
      ],
    },
  ];

  const dupFromText = DL.findDuplicateMethodNode(
    "  userservice  ",
    "FINDBYID",
    " id : string ,  active : BOOLEAN ",
  );
  assert.equal(dupFromText?.id, "m_canon");

  const dupFromArray = DL.findDuplicateMethodNode("UserService", "findbyid", [
    { name: " id ", type: " STRING " },
    { name: "active", type: "boolean" },
  ]);
  assert.equal(dupFromArray?.id, "m_canon");
});

test("findDuplicateMethodNode は aliasOf を持つエイリアスノードを重複対象から除外する", () => {
  const DL = loadStateModule();
  DL.docData.nodes = [
    {
      id: "m_alias",
      kind: "method",
      aliasOf: "m_other",
      container: "OrderService",
      name: "createOrder",
      parameters: [{ name: "req", type: "OrderReq" }],
    },
  ];

  const dup = DL.findDuplicateMethodNode(
    "OrderService",
    "createOrder",
    "req: OrderReq",
  );
  assert.equal(dup, undefined);
});

test("findDuplicateMethodNode は excludeId 指定時に自己重複を除外する", () => {
  const DL = loadStateModule();
  DL.docData.nodes = [
    {
      id: "m_1",
      kind: "method",
      container: "AuthService",
      name: "login",
      parameters: [{ name: "user", type: "string" }],
    },
    {
      id: "m_2",
      kind: "method",
      container: "AuthService",
      name: "logout",
      parameters: [],
    },
  ];

  assert.equal(
    DL.findDuplicateMethodNode("AuthService", "login", "user: string", "m_1"),
    undefined,
  );
  assert.equal(
    DL.findDuplicateMethodNode("AuthService", "login", "user: string", "m_2")
      ?.id,
    "m_1",
  );
});

test("findDuplicateMethodNode は property ノードを除外し、引数やクラスの違いを区別する", () => {
  const DL = loadStateModule();
  DL.docData.nodes = [
    {
      id: "p_1",
      kind: "property",
      container: "UserService",
      name: "findById",
      parameters: [{ name: "id", type: "string" }],
    },
    {
      id: "m_1",
      kind: "method",
      container: "UserService",
      name: "findById",
      parameters: [{ name: "id", type: "string" }],
    },
  ];

  // property だけではヒットせず method 側が返る
  assert.equal(
    DL.findDuplicateMethodNode("UserService", "findById", "id: string")?.id,
    "m_1",
  );
  // 引数型が異なる場合は重複なし
  assert.equal(
    DL.findDuplicateMethodNode("UserService", "findById", "id: number"),
    undefined,
  );
  // クラスが異なる場合は重複なし
  assert.equal(
    DL.findDuplicateMethodNode("OtherService", "findById", "id: string"),
    undefined,
  );
});
