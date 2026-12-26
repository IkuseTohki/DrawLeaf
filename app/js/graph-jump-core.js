(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root && root.DrawLeaf) {
    root.DrawLeaf.jumpCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createJumpHistory(maxSize = 15) {
    const parsed = maxSize === undefined ? 15 : Number(maxSize);
    const limit =
      Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
    const items = [];
    return {
      push(snapshot) {
        if (!snapshot) return items;
        items.push(snapshot);
        if (items.length > limit) items.shift();
        return items;
      },
      list() {
        return items.slice();
      },
      clear() {
        items.length = 0;
      },
    };
  }

  function classifyTarget(targetId, catalog) {
    if (!targetId) {
      return { exists: false, kind: null, isEdge: false, item: null };
    }
    const {
      nodes = [],
      entities = [],
      annotations = [],
      callEdges = [],
      crudEdges = [],
      extraEdges = [],
    } = catalog || {};

    const node = nodes.find((x) => x.id === targetId);
    if (node) return { exists: true, kind: "node", isEdge: false, item: node };

    const entity = entities.find((x) => x.id === targetId);
    if (entity) {
      return { exists: true, kind: "entity", isEdge: false, item: entity };
    }

    const ann = annotations.find((x) => x.id === targetId);
    if (ann) {
      return { exists: true, kind: "annotation", isEdge: false, item: ann };
    }

    const isEdge =
      callEdges.some((x) => x.id === targetId) ||
      crudEdges.some((x) => x.id === targetId) ||
      extraEdges.some((x) => x.id === targetId);
    if (isEdge) {
      return {
        exists: true,
        kind: "edge",
        isEdge: true,
        item: { id: targetId },
      };
    }

    return { exists: false, kind: null, isEdge: false, item: null };
  }

  function evaluateHiddenReason({ item, kind, hiddenLayerIds, isVisHidden }) {
    const layerId = kind === "node" && item && item.layer ? item.layer : null;
    const hiddenByLayer = Boolean(
      layerId && hiddenLayerIds && hiddenLayerIds.has(layerId),
    );
    const hiddenByVis = Boolean(isVisHidden);
    if (!hiddenByLayer && !hiddenByVis) return null;
    return { hiddenByLayer, hiddenByVis, layerId };
  }

  function planJump({
    targetId,
    versionId = null,
    currentVersionId = null,
    catalog,
    hiddenLayerIds,
    isVisHidden = false,
    skipHiddenPrompt = false,
    resolveCanonicalId = null,
  }) {
    const resolvedId =
      typeof resolveCanonicalId === "function" && targetId
        ? resolveCanonicalId(targetId) || targetId
        : targetId;

    const info = classifyTarget(resolvedId, catalog);
    if (!info.exists) {
      return {
        status: "not_found",
        targetId: resolvedId,
        requestedId: targetId,
      };
    }

    if (!info.isEdge && !skipHiddenPrompt) {
      const hiddenReason = evaluateHiddenReason({
        item: info.item,
        kind: info.kind,
        hiddenLayerIds,
        isVisHidden,
      });
      if (hiddenReason) {
        return {
          status: "hidden_prompt",
          targetId: resolvedId,
          requestedId: targetId,
          kind: info.kind,
          reason: hiddenReason,
        };
      }
    }

    const switchVersionOnly = Boolean(
      !info.isEdge &&
      versionId &&
      currentVersionId &&
      versionId !== currentVersionId &&
      resolvedId === targetId,
    );

    return {
      status: switchVersionOnly ? "switch_version_only" : "ready",
      targetId: resolvedId,
      requestedId: targetId,
      kind: info.kind,
      isEdge: info.isEdge,
      versionId,
    };
  }

  function resolveDefaultJumpMessage(plan, options = {}) {
    if (typeof options.toastMessage === "string") return options.toastMessage;
    if (options.jumpKind === "portal") return "ペア側へジャンプしました";
    if (options.jumpKind === "alias") return "元要素へジャンプしました";
    if (options.jumpKind === "version")
      return "対象バージョンへジャンプしました";
    if (plan && plan.isEdge) return "エッジへジャンプしました";
    return "要素へジャンプしました";
  }

  return {
    createJumpHistory,
    classifyTarget,
    evaluateHiddenReason,
    planJump,
    resolveDefaultJumpMessage,
  };
});
