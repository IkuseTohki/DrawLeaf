(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root && root.DrawLeaf) {
    root.DrawLeaf.focusCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function defaultResolveId(id) {
    return id;
  }

  function defaultGetGroupIds(id) {
    return id ? new Set([id]) : new Set();
  }

  function toIdSet(values) {
    if (!values) return new Set();
    if (values instanceof Set) return new Set(values);
    return new Set(values);
  }

  /**
   * 中心要素の近傍ノード集合・エッジ集合を算出する（DOM / vis 非依存）
   *
   * @param {Object} params
   * @param {string|null} params.centerId
   * @param {Set<string>|Array<string>} params.existingIds
   * @param {Array<{id: string, fromId: string, toId: string}>} params.edges
   * @param {Array<{id: string, ownerId: string, targetId: string}>} [params.attachedLinks]
   * @param {(id: string) => string} [params.resolveCanonicalId]
   * @param {(id: string) => Set<string>|Array<string>} [params.getGroupIds]
   */
  function computeFocusNeighborhood(params) {
    const {
      centerId,
      existingIds,
      edges = [],
      attachedLinks = [],
      resolveCanonicalId = defaultResolveId,
      getGroupIds = defaultGetGroupIds,
    } = params || {};

    const nodeIds = new Set();
    const edgeIds = new Set();
    const validIds = toIdSet(existingIds);

    if (!centerId || !validIds.has(centerId)) {
      return {
        valid: false,
        centerId: null,
        canonicalCenterId: null,
        nodeIds,
        edgeIds,
      };
    }

    const resolveId =
      typeof resolveCanonicalId === "function"
        ? (id) => resolveCanonicalId(id) || id
        : defaultResolveId;

    const expandGroup = (id) => {
      if (!id) return;
      const raw =
        typeof getGroupIds === "function"
          ? getGroupIds(id)
          : defaultGetGroupIds(id);
      toIdSet(raw).forEach((gid) => nodeIds.add(gid));
    };

    const canonicalCenterId = resolveId(centerId);
    expandGroup(canonicalCenterId);

    for (const edge of edges) {
      if (!edge || !edge.fromId || !edge.toId) continue;
      const fromC = resolveId(edge.fromId);
      const toC = resolveId(edge.toId);
      if (fromC === canonicalCenterId || toC === canonicalCenterId) {
        if (edge.id) edgeIds.add(edge.id);
        expandGroup(edge.fromId);
        expandGroup(edge.toId);
      }
    }

    for (const link of attachedLinks) {
      if (!link || !link.ownerId || !link.targetId) continue;
      if (link.ownerId === centerId || link.ownerId === canonicalCenterId) {
        if (link.id) edgeIds.add(link.id);
        expandGroup(link.targetId);
      } else if (
        link.targetId === centerId ||
        link.targetId === canonicalCenterId
      ) {
        if (link.id) edgeIds.add(link.id);
        expandGroup(link.ownerId);
      }
    }

    return {
      valid: true,
      centerId: canonicalCenterId,
      canonicalCenterId,
      nodeIds,
      edgeIds,
    };
  }

  return {
    computeFocusNeighborhood,
  };
});
