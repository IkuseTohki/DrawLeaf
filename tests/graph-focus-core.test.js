"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const focusCore = require(
  path.resolve(__dirname, "../app/js/graph-focus-core.js"),
);

function createGraphFixture() {
  return {
    existingIds: new Set([
      "n_ctrl",
      "n_svc",
      "n_svc_alias",
      "n_repo",
      "e_users",
      "n_isolated",
      "a_callout",
    ]),
    edges: [
      { id: "call_1", fromId: "n_ctrl", toId: "n_svc" },
      { id: "call_2", fromId: "n_svc_alias", toId: "n_repo" },
      { id: "crud_1", fromId: "n_repo", toId: "e_users" },
      { id: "broken_edge", fromId: "n_ctrl", toId: null },
    ],
    attachedLinks: [
      { id: "callout_link_a_callout", ownerId: "a_callout", targetId: "n_svc" },
    ],
  };
}

describe("graph-focus-core", () => {
  describe("computeFocusNeighborhood", () => {
    test("存在しない中心IDや空文字は valid: false を返し、集合は空になる", () => {
      const fixture = createGraphFixture();

      for (const centerId of [null, "", "missing_id"]) {
        const result = focusCore.computeFocusNeighborhood({
          centerId,
          existingIds: fixture.existingIds,
          edges: fixture.edges,
        });
        assert.equal(result.valid, false);
        assert.equal(result.centerId, null);
        assert.equal(result.canonicalCenterId, null);
        assert.deepEqual([...result.nodeIds], []);
        assert.deepEqual([...result.edgeIds], []);
      }
    });

    test("孤立ノードは自分自身のみが nodeIds に入り、edgeIds は空になる", () => {
      const fixture = createGraphFixture();
      const result = focusCore.computeFocusNeighborhood({
        centerId: "n_isolated",
        existingIds: fixture.existingIds,
        edges: fixture.edges,
        attachedLinks: fixture.attachedLinks,
      });

      assert.equal(result.valid, true);
      assert.equal(result.centerId, "n_isolated");
      assert.deepEqual([...result.nodeIds], ["n_isolated"]);
      assert.deepEqual([...result.edgeIds], []);
    });

    test("fromId / toId どちらに一致しても隣接ノードとエッジを抽出する", () => {
      const fixture = createGraphFixture();
      const result = focusCore.computeFocusNeighborhood({
        centerId: "n_repo",
        existingIds: fixture.existingIds,
        edges: fixture.edges,
      });

      assert.equal(result.valid, true);
      assert.equal(result.centerId, "n_repo");
      assert.deepEqual([...result.nodeIds].sort(), [
        "e_users",
        "n_repo",
        "n_svc_alias",
      ]);
      assert.deepEqual([...result.edgeIds].sort(), ["call_2", "crud_1"]);
    });

    test("resolveCanonicalId と getGroupIds を渡すと代表ID・別名/版違いIDをまとめて展開する", () => {
      const fixture = createGraphFixture();
      const canonicalMap = {
        n_svc_alias: "n_svc",
      };
      const groupMap = {
        n_svc: ["n_svc", "n_svc_alias"],
        n_svc_alias: ["n_svc", "n_svc_alias"],
      };

      const result = focusCore.computeFocusNeighborhood({
        centerId: "n_svc_alias",
        existingIds: fixture.existingIds,
        edges: fixture.edges,
        resolveCanonicalId: (id) => canonicalMap[id] || id,
        getGroupIds: (id) => groupMap[id] || [id],
      });

      assert.equal(result.valid, true);
      assert.equal(result.centerId, "n_svc");
      assert.equal(result.canonicalCenterId, "n_svc");
      assert.deepEqual([...result.nodeIds].sort(), [
        "n_ctrl",
        "n_repo",
        "n_svc",
        "n_svc_alias",
      ]);
      assert.deepEqual([...result.edgeIds].sort(), ["call_1", "call_2"]);
    });

    test("attachedLinks は ownerId 側・targetId 側どちらが中心でも抽出する", () => {
      const fixture = createGraphFixture();

      const fromTarget = focusCore.computeFocusNeighborhood({
        centerId: "n_svc",
        existingIds: fixture.existingIds,
        edges: [],
        attachedLinks: fixture.attachedLinks,
      });
      assert.deepEqual([...fromTarget.nodeIds].sort(), ["a_callout", "n_svc"]);
      assert.deepEqual([...fromTarget.edgeIds], ["callout_link_a_callout"]);

      const fromOwner = focusCore.computeFocusNeighborhood({
        centerId: "a_callout",
        existingIds: fixture.existingIds,
        edges: [],
        attachedLinks: fixture.attachedLinks,
      });
      assert.deepEqual([...fromOwner.nodeIds].sort(), ["a_callout", "n_svc"]);
      assert.deepEqual([...fromOwner.edgeIds], ["callout_link_a_callout"]);
    });

    test("existingIds は Array でも Set と同じように動作する", () => {
      const fixture = createGraphFixture();
      const result = focusCore.computeFocusNeighborhood({
        centerId: "n_ctrl",
        existingIds: [...fixture.existingIds],
        edges: fixture.edges,
      });

      assert.equal(result.valid, true);
      assert.deepEqual([...result.nodeIds].sort(), ["n_ctrl", "n_svc"]);
      assert.deepEqual([...result.edgeIds], ["call_1"]);
    });
  });
});
