(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root && root.DrawLeaf) {
    root.DrawLeaf.pathCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function defaultResolveId(id) {
    return id;
  }

  /**
   * 汎用エッジ配列から有向隣接リストを構築する
   *
   * @param {Array<{id?: string, fromId: string, toId: string}>} edges
   * @param {(id: string) => string} [resolveCanonicalId]
   */
  function buildAdjacency(edges = [], resolveCanonicalId = defaultResolveId) {
    const adj = new Map();
    const resolveId =
      typeof resolveCanonicalId === "function"
        ? (id) => resolveCanonicalId(id) || id
        : defaultResolveId;

    for (const edge of edges || []) {
      if (!edge || !edge.fromId || !edge.toId) continue;
      const from = resolveId(edge.fromId);
      const to = resolveId(edge.toId);
      if (!from || !to) continue;
      if (!adj.has(from)) adj.set(from, []);
      adj.get(from).push({ to, edgeId: edge.id || null });
    }

    return adj;
  }

  /**
   * 2点間の最短有向経路を BFS で探索する（DOM / vis 非依存）
   *
   * @param {Object} params
   * @param {string|null} params.startId
   * @param {string|null} params.endId
   * @param {Array<{id?: string, fromId: string, toId: string}>} params.edges
   * @param {(id: string) => string} [params.resolveCanonicalId]
   * @returns {{ nodeIds: string[], edgeIds: (string|null)[] } | null}
   */
  function findShortestDirectedPath(params) {
    const {
      startId,
      endId,
      edges = [],
      resolveCanonicalId = defaultResolveId,
    } = params || {};

    if (!startId || !endId) return null;

    const resolveId =
      typeof resolveCanonicalId === "function"
        ? (id) => resolveCanonicalId(id) || id
        : defaultResolveId;

    const cStart = resolveId(startId);
    const cEnd = resolveId(endId);
    if (!cStart || !cEnd) return null;

    if (cStart === cEnd) {
      return { nodeIds: [cStart], edgeIds: [] };
    }

    const adj = buildAdjacency(edges, resolveId);
    const queue = [cStart];
    let head = 0;
    const visited = new Set([cStart]);
    const prev = new Map();

    while (head < queue.length) {
      const cur = queue[head++];
      const neighbors = adj.get(cur) || [];

      for (const { to, edgeId } of neighbors) {
        if (visited.has(to)) continue;
        visited.add(to);
        prev.set(to, { fromId: cur, edgeId });

        if (to === cEnd) {
          const nodeIds = [cEnd];
          const edgeIds = [];
          let trace = cEnd;
          while (trace !== cStart) {
            const step = prev.get(trace);
            if (!step) break;
            if (step.edgeId) edgeIds.push(step.edgeId);
            nodeIds.push(step.fromId);
            trace = step.fromId;
          }
          nodeIds.reverse();
          edgeIds.reverse();
          return { nodeIds, edgeIds };
        }

        queue.push(to);
      }
    }

    return null;
  }

  return {
    buildAdjacency,
    findShortestDirectedPath,
  };
});
