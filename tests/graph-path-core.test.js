"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const pathCore = require(
  path.resolve(__dirname, "../app/js/graph-path-core.js"),
);

describe("graph-path-core", () => {
  describe("findShortestDirectedPath", () => {
    test("始点・終点が欠損している場合は null を返す", () => {
      assert.equal(
        pathCore.findShortestDirectedPath({
          startId: null,
          endId: "b",
          edges: [],
        }),
        null,
      );
      assert.equal(
        pathCore.findShortestDirectedPath({
          startId: "a",
          endId: "",
          edges: [],
        }),
        null,
      );
    });

    test("同一代表IDの場合は 0 ホップの経路を返す", () => {
      const res = pathCore.findShortestDirectedPath({
        startId: "n_a_v1",
        endId: "n_a_v2",
        edges: [],
        resolveCanonicalId: (id) =>
          id === "n_a_v1" || id === "n_a_v2" ? "n_a" : id,
      });

      assert.deepEqual(res, { nodeIds: ["n_a"], edgeIds: [] });
    });

    test("有向BFSで最短経路とエッジ列を返す", () => {
      const edges = [
        { id: "e_ab", fromId: "a", toId: "b" },
        { id: "e_bc", fromId: "b", toId: "c" },
        { id: "e_ad", fromId: "a", toId: "d" },
        { id: "e_dc", fromId: "d", toId: "c" },
        { id: "e_de", fromId: "d", toId: "e" },
        { id: "e_ec", fromId: "e", toId: "c" },
      ];

      const res = pathCore.findShortestDirectedPath({
        startId: "a",
        endId: "c",
        edges,
      });

      assert.deepEqual(res, {
        nodeIds: ["a", "b", "c"],
        edgeIds: ["e_ab", "e_bc"],
      });
    });

    test("逆方向のみエッジがある場合は到達不能として null を返す", () => {
      const edges = [{ id: "e_ba", fromId: "b", toId: "a" }];
      const res = pathCore.findShortestDirectedPath({
        startId: "a",
        endId: "b",
        edges,
      });

      assert.equal(res, null);
    });

    test("resolveCanonicalId で版違い・別名ノードを束ねて探索できる", () => {
      const canonicalMap = {
        ctrl_v1: "ctrl",
        svc_v2: "svc",
        repo_v1: "repo",
      };
      const edges = [
        { id: "call_1", fromId: "ctrl_v1", toId: "svc_v2" },
        { id: "crud_1", fromId: "svc_v2", toId: "repo_v1" },
      ];

      const res = pathCore.findShortestDirectedPath({
        startId: "ctrl_v1",
        endId: "repo_v1",
        edges,
        resolveCanonicalId: (id) => canonicalMap[id] || id,
      });

      assert.deepEqual(res, {
        nodeIds: ["ctrl", "svc", "repo"],
        edgeIds: ["call_1", "crud_1"],
      });
    });
  });
});
