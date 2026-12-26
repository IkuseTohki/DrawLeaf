"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const jumpCore = require(
  path.resolve(__dirname, "../app/js/graph-jump-core.js"),
);

function createCatalog() {
  return {
    nodes: [
      { id: "n_svc", layer: "layer_svc", name: "UserService" },
      { id: "n_repo", layer: "layer_repo", name: "UserRepository" },
    ],
    entities: [{ id: "e_users", name: "Users" }],
    annotations: [{ id: "a_portal", kind: "portal", text: "Portal" }],
    callEdges: [{ id: "call_1", fromNodeId: "n_svc", toNodeId: "n_repo" }],
    crudEdges: [{ id: "crud_1", nodeId: "n_repo", entityId: "e_users" }],
    extraEdges: [{ id: "ref_1", fromId: "n_svc", toId: "e_users" }],
  };
}

describe("graph-jump-core", () => {
  describe("createJumpHistory", () => {
    test("上限を超えたときに古いスナップショットから破棄し、list()はコピーを返す", () => {
      const history = jumpCore.createJumpHistory(2);
      history.push(null);
      history.push({ id: "snap_1" });
      history.push({ id: "snap_2" });
      history.push({ id: "snap_3" });

      const list = history.list();
      assert.deepEqual(list, [{ id: "snap_2" }, { id: "snap_3" }]);

      // 返却配列を変更しても内部状態が壊れないこと
      list.pop();
      assert.deepEqual(history.list(), [{ id: "snap_2" }, { id: "snap_3" }]);

      history.clear();
      assert.deepEqual(history.list(), []);
    });

    test("不正なmaxSizeは1以上にフォールバックする", () => {
      const history = jumpCore.createJumpHistory(0);
      history.push({ id: "a" });
      history.push({ id: "b" });
      assert.deepEqual(history.list(), [{ id: "b" }]);
    });
  });

  describe("classifyTarget", () => {
    test("node / entity / annotation / callEdge / crudEdge / extraEdge を識別する", () => {
      const catalog = createCatalog();

      assert.equal(jumpCore.classifyTarget("n_svc", catalog).kind, "node");
      assert.equal(jumpCore.classifyTarget("n_svc", catalog).isEdge, false);

      assert.equal(jumpCore.classifyTarget("e_users", catalog).kind, "entity");
      assert.equal(
        jumpCore.classifyTarget("a_portal", catalog).kind,
        "annotation",
      );

      assert.equal(jumpCore.classifyTarget("call_1", catalog).isEdge, true);
      assert.equal(jumpCore.classifyTarget("crud_1", catalog).isEdge, true);
      assert.equal(jumpCore.classifyTarget("ref_1", catalog).isEdge, true);
    });

    test("未存在IDや空文字は exists: false を返す", () => {
      const catalog = createCatalog();
      assert.equal(jumpCore.classifyTarget("", catalog).exists, false);
      assert.equal(jumpCore.classifyTarget("missing", catalog).exists, false);
    });
  });

  describe("evaluateHiddenReason", () => {
    test("レイヤー非表示のみ・vis非表示のみ・両方・非表示なしを判定する", () => {
      const node = { id: "n_svc", layer: "layer_svc" };
      const hiddenLayers = new Set(["layer_svc"]);

      assert.deepEqual(
        jumpCore.evaluateHiddenReason({
          item: node,
          kind: "node",
          hiddenLayerIds: hiddenLayers,
          isVisHidden: false,
        }),
        { hiddenByLayer: true, hiddenByVis: false, layerId: "layer_svc" },
      );

      assert.deepEqual(
        jumpCore.evaluateHiddenReason({
          item: node,
          kind: "node",
          hiddenLayerIds: new Set(),
          isVisHidden: true,
        }),
        { hiddenByLayer: false, hiddenByVis: true, layerId: "layer_svc" },
      );

      assert.equal(
        jumpCore.evaluateHiddenReason({
          item: node,
          kind: "node",
          hiddenLayerIds: new Set(),
          isVisHidden: false,
        }),
        null,
      );

      // node以外はレイヤー非表示判定の対象外
      assert.equal(
        jumpCore.evaluateHiddenReason({
          item: { id: "e_users", layer: "layer_svc" },
          kind: "entity",
          hiddenLayerIds: hiddenLayers,
          isVisHidden: false,
        }),
        null,
      );
    });
  });

  describe("planJump", () => {
    test("未存在IDは not_found を返す", () => {
      const plan = jumpCore.planJump({
        targetId: "unknown_id",
        catalog: createCatalog(),
      });
      assert.equal(plan.status, "not_found");
      assert.equal(plan.requestedId, "unknown_id");
    });

    test("非表示ノードは hidden_prompt を返し、skipHiddenPrompt で ready になる", () => {
      const catalog = createCatalog();
      const hiddenLayerIds = new Set(["layer_svc"]);

      const promptPlan = jumpCore.planJump({
        targetId: "n_svc",
        catalog,
        hiddenLayerIds,
      });
      assert.equal(promptPlan.status, "hidden_prompt");
      assert.deepEqual(promptPlan.reason, {
        hiddenByLayer: true,
        hiddenByVis: false,
        layerId: "layer_svc",
      });

      const skippedPlan = jumpCore.planJump({
        targetId: "n_svc",
        catalog,
        hiddenLayerIds,
        skipHiddenPrompt: true,
      });
      assert.equal(skippedPlan.status, "ready");
      assert.equal(skippedPlan.targetId, "n_svc");
    });

    test("エッジは hiddenLayerIds があっても hidden_prompt にならない", () => {
      const plan = jumpCore.planJump({
        targetId: "call_1",
        catalog: createCatalog(),
        hiddenLayerIds: new Set(["layer_svc"]),
        isVisHidden: true,
      });
      assert.equal(plan.status, "ready");
      assert.equal(plan.isEdge, true);
    });

    test("resolveCanonicalId で別名/代表IDへ解決できる", () => {
      const plan = jumpCore.planJump({
        targetId: "n_alias",
        catalog: createCatalog(),
        resolveCanonicalId: (id) => (id === "n_alias" ? "n_svc" : id),
      });
      assert.equal(plan.status, "ready");
      assert.equal(plan.requestedId, "n_alias");
      assert.equal(plan.targetId, "n_svc");
    });

    test("同一ノードで versionId が現在版と異なる場合は switch_version_only を返す", () => {
      const plan = jumpCore.planJump({
        targetId: "n_svc",
        versionId: "v2",
        currentVersionId: "v1",
        catalog: createCatalog(),
      });
      assert.equal(plan.status, "switch_version_only");
      assert.equal(plan.versionId, "v2");
    });

    test("別IDへ解決された場合は版違いでも switch_version_only にしない", () => {
      const plan = jumpCore.planJump({
        targetId: "n_alias",
        versionId: "v2",
        currentVersionId: "v1",
        catalog: createCatalog(),
        resolveCanonicalId: () => "n_svc",
      });
      assert.equal(plan.status, "ready");
    });
  });

  describe("resolveDefaultJumpMessage", () => {
    test("明示メッセージ優先、jumpKind、edge、既定文言を解決する", () => {
      assert.equal(
        jumpCore.resolveDefaultJumpMessage(
          { isEdge: true },
          { toastMessage: "カスタム通知", jumpKind: "portal" },
        ),
        "カスタム通知",
      );
      assert.equal(
        jumpCore.resolveDefaultJumpMessage({}, { jumpKind: "portal" }),
        "ペア側へジャンプしました",
      );
      assert.equal(
        jumpCore.resolveDefaultJumpMessage({}, { jumpKind: "alias" }),
        "元要素へジャンプしました",
      );
      assert.equal(
        jumpCore.resolveDefaultJumpMessage({}, { jumpKind: "version" }),
        "対象バージョンへジャンプしました",
      );
      assert.equal(
        jumpCore.resolveDefaultJumpMessage({ isEdge: true }, {}),
        "エッジへジャンプしました",
      );
      assert.equal(
        jumpCore.resolveDefaultJumpMessage({ isEdge: false }, {}),
        "要素へジャンプしました",
      );
    });
  });
});
