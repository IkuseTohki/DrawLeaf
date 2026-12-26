/**
 * 検索・ハイライト（検索中のみ一時表示＆上部トースト通知）・フォーカス巡回・フォーカスモード
 */
(function (DL) {
  "use strict";

  DL.currentSearchQuery = "";
  DL.matchedResults = [];
  DL.matchedNodeIds = [];
  DL.focusModeActive = false;
  DL.focusSubMode = null; // "neighborhood" | "path" | null
  DL.focusCenterNodeId = null;

  let currentMatchIndex = 0;
  let matchCase = false;
  let useRegex = false;
  let isFocusingSearchResult = false;
  let focusedNodeSet = new Set();
  let focusedEdgeSet = new Set();
  let tempRevealedNodeIds = new Set();
  let isTempRevealToastVisible = false;

  DL.isFocusingSearchResult = function () {
    return isFocusingSearchResult;
  };

  const searchInput = document.getElementById("search-input");
  const searchCount = document.getElementById("search-count");
  const searchClearBtn = document.getElementById("search-clear-btn");
  const btnOptCase = document.getElementById("btn-opt-case");
  const btnOptRegex = document.getElementById("btn-opt-regex");

  function syncTempRevealToast() {
    if (tempRevealedNodeIds.size > 0 && DL.currentSearchQuery) {
      if (typeof DL.showToast === "function") {
        DL.showToast(
          "非表示のノードを一時的に表示しています。検索を閉じると元の非表示に戻ります。",
          { placement: "top", persistent: true },
        );
      }
      isTempRevealToastVisible = true;
    } else if (isTempRevealToastVisible) {
      if (typeof DL.hideToast === "function") {
        DL.hideToast("top");
      }
      isTempRevealToastVisible = false;
    }
  }

  function restoreTempRevealedNodes() {
    if (tempRevealedNodeIds.size === 0) {
      syncTempRevealToast();
      return;
    }
    const updates = [];
    tempRevealedNodeIds.forEach((id) => {
      const node = (DL.docData.nodes || []).find((n) => n.id === id);
      if (!node) return;
      if (DL.visNodes && DL.visNodes.get(id)) {
        updates.push({
          id,
          hidden: Boolean(
            DL.hiddenLayerIds && DL.hiddenLayerIds.has(node.layer),
          ),
        });
      }
    });
    tempRevealedNodeIds.clear();
    if (updates.length > 0 && DL.visNodes) {
      DL.visNodes.update(updates);
    }
    syncTempRevealToast();
  }

  function syncFocusModeButton() {
    const btnFocusMode = document.getElementById("btn-focus-mode");
    if (!btnFocusMode) return;
    const isSearchActive = Boolean(DL.currentSearchQuery);
    btnFocusMode.disabled = isSearchActive;
    btnFocusMode.classList.toggle("active-toggle", DL.focusModeActive);
    if (isSearchActive) {
      btnFocusMode.title = "検索中はフォーカスモードを利用できません";
    } else if (DL.focusModeActive && DL.focusSubMode === "path") {
      btnFocusMode.title = "2点間パスフォーカスを解除 (Esc)";
    } else if (DL.focusModeActive) {
      btnFocusMode.title = "フォーカスモードを解除 (Esc)";
    } else {
      btnFocusMode.title = "選択ノードを中心に周辺を強調表示";
    }
  }

  function recomputeFocusNeighborhood() {
    focusedNodeSet = new Set();
    focusedEdgeSet = new Set();

    if (!DL.focusModeActive || DL.focusSubMode !== "neighborhood") return;

    const selected = DL.network.getSelectedNodes();
    const centerId =
      selected && selected.length > 0 ? selected[0] : DL.focusCenterNodeId;
    const existingIds = new Set([
      ...(DL.docData.nodes || []).map((n) => n.id),
      ...(DL.docData.entities || []).map((e) => e.id),
      ...(DL.docData.annotations || []).map((a) => a.id),
    ]);
    const edges = [
      ...(DL.docData.callEdges || []).map((e) => ({
        id: e.id,
        fromId: e.fromNodeId,
        toId: e.toNodeId,
      })),
      ...(DL.docData.crudEdges || []).map((e) => ({
        id: e.id,
        fromId: e.nodeId,
        toId: e.entityId,
      })),
    ];
    const attachedLinks = (DL.docData.annotations || [])
      .filter((ann) => ann.kind === "callout" && ann.attachedTo)
      .map((ann) => ({
        id: `callout_link_${ann.id}`,
        ownerId: ann.id,
        targetId: ann.attachedTo,
      }));

    if (
      DL.focusCore &&
      typeof DL.focusCore.computeFocusNeighborhood === "function"
    ) {
      const result = DL.focusCore.computeFocusNeighborhood({
        centerId,
        existingIds,
        edges,
        attachedLinks,
        resolveCanonicalId:
          typeof DL.resolveAliasTargetId === "function"
            ? DL.resolveAliasTargetId
            : undefined,
        getGroupIds:
          typeof DL.getAliasGroupIds === "function"
            ? DL.getAliasGroupIds
            : undefined,
      });
      if (!result.valid) {
        DL.focusCenterNodeId = null;
        return;
      }
      DL.focusCenterNodeId = result.centerId;
      focusedNodeSet = result.nodeIds;
      focusedEdgeSet = result.edgeIds;
      return;
    }
  }

  DL.setFocusMode = function (enabled, centerNodeId = null) {
    if (enabled && DL.currentSearchQuery) {
      DL.focusModeActive = false;
      DL.focusSubMode = null;
      DL.focusCenterNodeId = null;
      focusedNodeSet.clear();
      focusedEdgeSet.clear();
      syncFocusModeButton();
      DL.updateGraphHighlighting();
      return false;
    }

    if (!enabled) {
      const wasPath = DL.focusSubMode === "path";
      DL.focusModeActive = false;
      DL.focusSubMode = null;
      DL.focusCenterNodeId = null;
      focusedNodeSet.clear();
      focusedEdgeSet.clear();
      if (wasPath && DL.pathState) {
        DL.pathState.active = false;
        DL.pathState.unreachable = false;
        DL.pathState.nodeIds = [];
        DL.pathState.edgeIds = [];
      }
      syncFocusModeButton();
      if (typeof DL.setInspectorSlide === "function") {
        DL.setInspectorSlide("main");
      }
      DL.updateGraphHighlighting();
      return false;
    }

    const selected = DL.network.getSelectedNodes();
    const targetId =
      centerNodeId || (selected && selected.length > 0 ? selected[0] : null);

    if (!targetId) {
      DL.showToast("フォーカスするノードを1つ選択してください");
      syncFocusModeButton();
      return false;
    }

    if (DL.pathState) {
      DL.pathState.active = false;
      DL.pathState.unreachable = false;
      DL.pathState.nodeIds = [];
      DL.pathState.edgeIds = [];
    }

    DL.focusModeActive = true;
    DL.focusSubMode = "neighborhood";
    DL.focusCenterNodeId = targetId;
    recomputeFocusNeighborhood();
    syncFocusModeButton();
    DL.updateGraphHighlighting();
    DL.showToast("フォーカスモードを有効にしました");
    return true;
  };

  DL.activatePathFocusMode = function (pathResult) {
    if (DL.currentSearchQuery && typeof DL.clearSearch === "function") {
      DL.clearSearch();
    }
    focusedNodeSet.clear();
    focusedEdgeSet.clear();
    DL.focusCenterNodeId = null;
    DL.focusModeActive = true;
    DL.focusSubMode = "path";
    syncFocusModeButton();
    DL.updateGraphHighlighting(pathResult);
  };

  DL.toggleFocusMode = function (forceState) {
    const nextState =
      typeof forceState === "boolean" ? forceState : !DL.focusModeActive;
    return DL.setFocusMode(nextState);
  };

  DL.refreshFocusModeSelection = function () {
    if (
      !DL.focusModeActive ||
      DL.focusSubMode !== "neighborhood" ||
      DL.currentSearchQuery
    ) {
      return;
    }
    const selected = DL.network.getSelectedNodes();
    if (selected && selected.length > 0) {
      DL.focusCenterNodeId = selected[0];
    }
    recomputeFocusNeighborhood();
    DL.updateGraphHighlighting();
  };

  btnOptCase.addEventListener("click", () => {
    matchCase = !matchCase;
    btnOptCase.classList.toggle("active", matchCase);
    DL.performSearch(searchInput.value);
  });

  btnOptRegex.addEventListener("click", () => {
    useRegex = !useRegex;
    btnOptRegex.classList.toggle("active", useRegex);
    DL.performSearch(searchInput.value);
  });

  searchInput.addEventListener("input", (e) =>
    DL.performSearch(e.target.value),
  );
  searchClearBtn.addEventListener("click", () => {
    DL.clearSearch();
    searchInput.focus();
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && useRegex && searchInput.value.trim()) {
      const m = buildMatcher(searchInput.value.trim());
      if (m && m.isInvalidRegex) {
        e.preventDefault();
        if (lastRegexToastQuery !== searchInput.value.trim()) {
          lastRegexToastQuery = searchInput.value.trim();
          DL.showToast("正規表現の構文を確認してください");
        }
        return;
      }
    }
    if (e.key === "Enter" && DL.matchedNodeIds.length > 0) {
      e.preventDefault();
      currentMatchIndex = e.shiftKey
        ? (currentMatchIndex - 1 + DL.matchedNodeIds.length) %
          DL.matchedNodeIds.length
        : (currentMatchIndex + 1) % DL.matchedNodeIds.length;
      focusMatchedNode(currentMatchIndex);
    } else if (e.key === "Escape") {
      e.preventDefault();
      DL.clearSearch();
      searchInput.blur();
    }
  });

  DL.clearSearch = function () {
    searchInput.value = "";
    DL.performSearch("");
  };

  let lastRegexToastQuery = "";

  function buildMatcher(query) {
    if (DL.searchCore && typeof DL.searchCore.createMatcher === "function") {
      const matcher = DL.searchCore.createMatcher(query, {
        matchCase,
        useRegex,
      });
      if (matcher && !matcher.isInvalidRegex) {
        lastRegexToastQuery = "";
      }
      return matcher;
    }
    return null;
  }

  DL.performSearch = function (query) {
    const trimmed = query.trim();
    if (trimmed && DL.focusModeActive) {
      DL.focusModeActive = false;
      DL.focusSubMode = null;
      DL.focusCenterNodeId = null;
      focusedNodeSet.clear();
      focusedEdgeSet.clear();
      if (DL.pathState) {
        DL.pathState.active = false;
        DL.pathState.unreachable = false;
        DL.pathState.nodeIds = [];
        DL.pathState.edgeIds = [];
      }
      if (typeof DL.setInspectorSlide === "function") {
        DL.setInspectorSlide("main");
      }
    }

    DL.currentSearchQuery = trimmed;
    DL.matchedResults = [];
    DL.matchedNodeIds = [];
    currentMatchIndex = 0;
    syncFocusModeButton();

    if (!DL.currentSearchQuery) {
      searchCount.style.display = "none";
      searchClearBtn.style.display = "none";
      restoreTempRevealedNodes();
      DL.updateGraphHighlighting();
      if (
        DL.network.getSelectedNodes().length === 0 &&
        DL.network.getSelectedEdges().length === 0
      ) {
        DL.hideInspector();
      }
      if (DL.currentViewMode === "matrix") DL.renderMatrixTable();
      return;
    }

    // 検索条件が変わるたびに一時表示セットを再計算
    tempRevealedNodeIds.clear();

    searchClearBtn.style.display = "inline";
    const matcher = buildMatcher(DL.currentSearchQuery);
    if (!matcher || matcher.isInvalidRegex) {
      searchCount.style.display = "inline";
      searchCount.textContent = "正規表現エラー";
      syncTempRevealToast();
      DL.updateGraphHighlighting();
      if (DL.currentViewMode === "matrix") DL.renderMatrixTable();
      return;
    }

    const layerNameById = new Map(
      (DL.docData.layers || []).map((l) => [l.id, l.name]),
    );
    const searchEntries = [
      ...(DL.docData.nodes || []).map((n) => ({
        id: n.id,
        sourceKind: "node",
        item: n,
        layerName: layerNameById.get(n.layer) || "",
      })),
      ...(DL.docData.entities || []).map((ent) => ({
        id: ent.id,
        sourceKind: "entity",
        item: ent,
      })),
      ...(DL.docData.annotations || []).map((ann) => ({
        id: ann.id,
        sourceKind: "annotation",
        item: ann,
      })),
    ];

    const outcome =
      DL.searchCore && typeof DL.searchCore.searchItems === "function"
        ? DL.searchCore.searchItems(searchEntries, DL.currentSearchQuery, {
            matchCase,
            useRegex,
            matchItem(entry, activeMatcher) {
              if (entry.sourceKind === "node") {
                const n = entry.item;
                const layerName = entry.layerName;
                if (n.kind === "property") {
                  let reason = "";
                  if (activeMatcher.test(n.name))
                    reason = `プロパティ: ${n.name}`;
                  else if (activeMatcher.test(n.container || ""))
                    reason = `クラス: ${n.container}`;
                  else if (n.propertyType && activeMatcher.test(n.propertyType))
                    reason = `型: ${n.propertyType}`;
                  else if (activeMatcher.test(layerName))
                    reason = `レイヤー: ${layerName}`;
                  else if (n.description && activeMatcher.test(n.description))
                    reason = "メモ一致";
                  if (!reason) return null;
                  return {
                    id: n.id,
                    kind: "property",
                    title: `${n.container ? n.container + "." : ""}${n.name}`,
                    sub: `プロパティ | ${layerName}${n.aliasOf ? " | ↪ Alias" : ""}`,
                    reason,
                  };
                }
                const pStr = DL.formatParameters(n.parameters);
                let reason = "";
                if (activeMatcher.test(n.name))
                  reason = `メソッド: ${n.name}()`;
                else if (activeMatcher.test(n.container || ""))
                  reason = `クラス: ${n.container}`;
                else if (pStr && activeMatcher.test(pStr))
                  reason = `引数: (${pStr})`;
                else if (activeMatcher.test(layerName))
                  reason = `レイヤー: ${layerName}`;
                else if (n.description && activeMatcher.test(n.description))
                  reason = "メモ一致";
                if (!reason) return null;
                return {
                  id: n.id,
                  kind: "method",
                  title: `${n.container ? n.container + "." : ""}${n.name}(${pStr})`,
                  sub: `メソッド | ${layerName}${n.aliasOf ? " | ↪ Alias" : ""}`,
                  reason,
                };
              }
              if (entry.sourceKind === "entity") {
                const ent = entry.item;
                const matchedCols = (ent.columns || []).filter((c) =>
                  activeMatcher.test(c.name),
                );
                let reason = "";
                if (activeMatcher.test(ent.name))
                  reason = `テーブル: ${ent.name}`;
                else if (activeMatcher.test(ent.logicalName || ""))
                  reason = `論理名: ${ent.logicalName}`;
                else if (matchedCols.length > 0)
                  reason = `カラム: ${matchedCols.map((c) => c.name).join(", ")}`;
                else if (ent.description && activeMatcher.test(ent.description))
                  reason = "メモ一致";
                if (!reason) return null;
                return {
                  id: ent.id,
                  kind: "table",
                  title: `📊 ${ent.name}`,
                  sub: `${ent.logicalName || "Table"}${ent.aliasOf ? " | ↪ Alias" : ""}`,
                  reason,
                };
              }
              const ann = entry.item;
              if (!activeMatcher.test(ann.text)) return null;
              return {
                id: ann.id,
                kind: ann.kind,
                title: ann.text,
                sub: "付属アイテム",
                reason: `一致: ${ann.text}`,
              };
            },
          })
        : { results: [], matchedIds: [] };

    DL.matchedResults = outcome.results;
    DL.matchedNodeIds = outcome.matchedIds;

    (DL.docData.entities || []).forEach((ent) => {
      const matchedCols = (ent.columns || []).filter((c) =>
        matcher.test(c.name),
      );
      let reason = "";
      if (matcher.test(ent.name)) reason = `テーブル: ${ent.name}`;
      else if (matcher.test(ent.logicalName || ""))
        reason = `論理名: ${ent.logicalName}`;
      else if (matchedCols.length > 0)
        reason = `カラム: ${matchedCols.map((c) => c.name).join(", ")}`;
      else if (ent.description && matcher.test(ent.description))
        reason = `メモ一致`;
      if (reason) {
        DL.matchedResults.push({
          id: ent.id,
          kind: "table",
          title: `📊 ${ent.name}`,
          sub: `${ent.logicalName || "Table"}${ent.aliasOf ? " | ↪ Alias" : ""}`,
          reason,
        });
        DL.matchedNodeIds.push(ent.id);
      }
    });

    (DL.docData.annotations || []).forEach((ann) => {
      if (matcher.test(ann.text)) {
        DL.matchedResults.push({
          id: ann.id,
          kind: ann.kind,
          title: ann.text,
          sub: "付属アイテム",
          reason: `一致: ${ann.text}`,
        });
        DL.matchedNodeIds.push(ann.id);
      }
    });

    // ヒットした非表示ノードを「検索中のみ」一時表示対象として記録
    DL.matchedNodeIds.forEach((id) => {
      const node = (DL.docData.nodes || []).find((n) => n.id === id);
      if (
        node &&
        node.layer &&
        DL.hiddenLayerIds &&
        DL.hiddenLayerIds.has(node.layer)
      ) {
        tempRevealedNodeIds.add(id);
      }
    });

    DL.updateGraphHighlighting();
    syncTempRevealToast();
    searchCount.style.display = "inline";
    if (DL.matchedNodeIds.length > 0) {
      focusMatchedNode(0);
    } else {
      DL.renderSearchResultsCard();
      searchCount.textContent = "0件";
    }
    if (DL.currentViewMode === "matrix") DL.renderMatrixTable();
  };

  DL.renderSearchResultsCard = function () {
    DL.showInspectorContainer(`🔍 検索結果 (${DL.matchedResults.length}件)`);
    const body = DL.getInspectorBody();
    if (DL.matchedResults.length === 0) {
      body.innerHTML = `<div style="color:#94a3b8; font-size:0.8rem;">一致する要素はありません。</div>`;
      return;
    }
    const list = document.createElement("div");
    list.className = "search-results-list";
    const labels = {
      method: "Method",
      property: "Prop",
      table: "Table",
      note: "Note",
      callout: "Callout",
      branch: "Branch",
      portal: "Portal",
    };
    DL.matchedResults.forEach((res, idx) => {
      const item = document.createElement("div");
      item.className =
        "search-result-item" + (idx === currentMatchIndex ? " selected" : "");
      item.innerHTML = `
        <div class="result-header"><span class="result-badge ${DL.escapeHtml(res.kind)}">${DL.escapeHtml(labels[res.kind] || res.kind)}</span><span class="result-name">${DL.escapeHtml(res.title)}</span></div>
        <div class="result-meta">${DL.escapeHtml(res.sub)}</div>
        <div class="result-reason">${DL.escapeHtml(res.reason)}</div>
      `;
      item.addEventListener("click", () => {
        currentMatchIndex = idx;
        focusMatchedNode(idx);
      });
      list.appendChild(item);
    });
    body.innerHTML = "";
    body.appendChild(list);
  };

  function focusMatchedNode(index) {
    if (DL.matchedNodeIds.length === 0) return;
    const targetId = DL.matchedNodeIds[index];
    const node = (DL.docData.nodes || []).find((n) => n.id === targetId);
    if (
      node &&
      node.layer &&
      DL.hiddenLayerIds &&
      DL.hiddenLayerIds.has(node.layer)
    ) {
      tempRevealedNodeIds.add(targetId);
      if (DL.visNodes && DL.visNodes.get(targetId)) {
        DL.visNodes.update({ id: targetId, hidden: false });
      }
      syncTempRevealToast();
    }

    searchCount.textContent = `${index + 1}/${DL.matchedNodeIds.length}`;
    DL.renderSearchResultsCard();

    DL.network.redraw();
    DL.network.focus(targetId, {
      scale: 1.1,
      animation: { duration: 280, easingFunction: "easeInOutQuad" },
    });

    isFocusingSearchResult = true;
    try {
      DL.network.selectNodes([targetId]);
    } finally {
      setTimeout(() => {
        isFocusingSearchResult = false;
      }, 0);
    }
  }

  function applyEdgeFocusStyles(pathResult = null) {
    const edgeUpdates = [];
    const activeNeighborhood =
      DL.focusModeActive &&
      DL.focusSubMode === "neighborhood" &&
      !DL.currentSearchQuery;
    const activePath =
      DL.focusModeActive &&
      DL.focusSubMode === "path" &&
      !DL.currentSearchQuery;
    const pathState = pathResult || DL.pathState || {};
    const pathEdgeSet = new Set(
      activePath && !pathState.unreachable ? pathState.edgeIds || [] : [],
    );

    const edgeFontBase = {
      face: DL.FONT_FAMILIES?.code || "monospace",
      size: 11,
      background: "rgba(255, 255, 255, 0.92)",
    };

    (DL.docData.callEdges || []).forEach((edge) => {
      const baseCfg = DL.createVisCallEdgeConfig(edge);
      if (activeNeighborhood) {
        if (focusedEdgeSet.has(edge.id)) {
          edgeUpdates.push({
            id: edge.id,
            color: baseCfg.color,
            width: Math.max(baseCfg.width || 1.5, 2.5),
            font: { ...edgeFontBase, color: "#0f172a" },
          });
        } else {
          edgeUpdates.push({
            id: edge.id,
            color: { color: "rgba(148, 163, 184, 0.22)" },
            width: 1,
            font: { ...edgeFontBase, color: "rgba(148, 163, 184, 0.25)" },
          });
        }
      } else if (activePath) {
        if (pathEdgeSet.has(edge.id)) {
          edgeUpdates.push({
            id: edge.id,
            color: { color: "#0f766e", highlight: "#0f766e", opacity: 1 },
            width: 3.5,
            font: { ...edgeFontBase, color: "#0f766e" },
          });
        } else {
          edgeUpdates.push({
            id: edge.id,
            color: { color: "rgba(148, 163, 184, 0.2)" },
            width: 1,
            font: { ...edgeFontBase, color: "rgba(148, 163, 184, 0.22)" },
          });
        }
      } else {
        edgeUpdates.push({
          id: edge.id,
          color: baseCfg.color,
          width: baseCfg.width,
          font: { ...edgeFontBase, color: "#334155" },
        });
      }
    });

    (DL.docData.crudEdges || []).forEach((edge) => {
      const baseCfg = DL.createVisCrudEdgeConfig(edge);
      if (activeNeighborhood) {
        if (focusedEdgeSet.has(edge.id)) {
          edgeUpdates.push({
            id: edge.id,
            color: baseCfg.color,
            width: Math.max(baseCfg.width || 2, 2.8),
            font: { ...edgeFontBase, color: "#0f172a" },
          });
        } else {
          edgeUpdates.push({
            id: edge.id,
            color: { color: "rgba(148, 163, 184, 0.22)" },
            width: 1,
            font: { ...edgeFontBase, color: "rgba(148, 163, 184, 0.25)" },
          });
        }
      } else if (activePath) {
        if (pathEdgeSet.has(edge.id)) {
          edgeUpdates.push({
            id: edge.id,
            color: { color: "#0f766e", highlight: "#0f766e", opacity: 1 },
            width: 3.5,
            font: { ...edgeFontBase, color: "#0f766e" },
          });
        } else {
          edgeUpdates.push({
            id: edge.id,
            color: { color: "rgba(148, 163, 184, 0.2)" },
            width: 1,
            font: { ...edgeFontBase, color: "rgba(148, 163, 184, 0.22)" },
          });
        }
      } else {
        edgeUpdates.push({
          id: edge.id,
          color: baseCfg.color,
          width: baseCfg.width,
          font: { ...edgeFontBase, color: "#334155" },
        });
      }
    });

    (DL.docData.annotations || []).forEach((ann) => {
      if (ann.kind === "callout" && ann.attachedTo) {
        const linkId = `callout_link_${ann.id}`;
        const baseCfg = DL.createCalloutLinkEdgeConfig(ann);
        if (activeNeighborhood) {
          if (focusedEdgeSet.has(linkId)) {
            edgeUpdates.push({ id: linkId, color: baseCfg.color, width: 2 });
          } else {
            edgeUpdates.push({
              id: linkId,
              color: { color: "rgba(148, 163, 184, 0.22)" },
              width: 1,
            });
          }
        } else if (activePath) {
          if (pathEdgeSet.has(linkId)) {
            edgeUpdates.push({
              id: linkId,
              color: { color: "#0f766e", opacity: 1 },
              width: 3,
            });
          } else {
            edgeUpdates.push({
              id: linkId,
              color: { color: "rgba(148, 163, 184, 0.2)" },
              width: 1,
            });
          }
        } else {
          edgeUpdates.push({
            id: linkId,
            color: baseCfg.color,
            width: baseCfg.width,
          });
        }
      }
    });

    const existingUpdates = edgeUpdates.filter((u) => DL.visEdges.get(u.id));
    if (existingUpdates.length > 0) {
      DL.visEdges.update(existingUpdates);
    }
  }

  DL.updateGraphHighlighting = function (pathResult = null) {
    const updates = [];
    const isSearching = DL.currentSearchQuery.length > 0;
    const isNeighborhood =
      DL.focusModeActive && DL.focusSubMode === "neighborhood" && !isSearching;
    const isPath =
      DL.focusModeActive && DL.focusSubMode === "path" && !isSearching;

    if (isNeighborhood) {
      recomputeFocusNeighborhood();
    }

    const pathState = pathResult || DL.pathState || {};
    const pathNodeSet = new Set();
    if (isPath && !pathState.unreachable) {
      (pathState.nodeIds || []).forEach((pid) => {
        if (typeof DL.getAliasGroupIds === "function") {
          DL.getAliasGroupIds(pid).forEach((gid) => pathNodeSet.add(gid));
        } else {
          pathNodeSet.add(pid);
        }
      });
    }
    const endpointIds = new Set();
    if (isPath) {
      [pathState.startId, pathState.endId].filter(Boolean).forEach((eid) => {
        if (typeof DL.getAliasGroupIds === "function") {
          DL.getAliasGroupIds(eid).forEach((gid) => endpointIds.add(gid));
        } else {
          endpointIds.add(eid);
        }
      });
    }

    const applyHighlight = (id, baseCfg, defaultHidden) => {
      const baseFont = baseCfg.font || { color: "#0f172a" };

      if (isSearching) {
        const isMatched = DL.matchedNodeIds.includes(id);
        const isTempRevealed = tempRevealedNodeIds.has(id);
        if (isMatched) {
          updates.push({
            id,
            borderWidth: 3,
            color: { background: baseCfg.color.background, border: "#2563eb" },
            font: baseFont,
            opacity: 1.0,
            hidden: isTempRevealed ? false : Boolean(defaultHidden),
          });
        } else {
          updates.push({
            id,
            borderWidth: 1,
            color: { background: "#f8fafc", border: "#e2e8f0" },
            font: { ...baseFont, color: "#cbd5e1" },
            opacity: 0.22,
            hidden: Boolean(defaultHidden),
          });
        }
        return;
      }

      if (isNeighborhood) {
        const isCenter = id === DL.focusCenterNodeId;
        const isNeighbor = focusedNodeSet.has(id);
        if (isCenter) {
          updates.push({
            id,
            borderWidth: 3.5,
            color: { background: baseCfg.color.background, border: "#2563eb" },
            font: baseFont,
            opacity: 1.0,
            hidden: Boolean(defaultHidden),
          });
        } else if (isNeighbor) {
          updates.push({
            id,
            borderWidth: 2,
            color: baseCfg.color,
            font: baseFont,
            opacity: 1.0,
            hidden: Boolean(defaultHidden),
          });
        } else {
          updates.push({
            id,
            borderWidth: 1,
            color: { background: "#f8fafc", border: "#e2e8f0" },
            font: { ...baseFont, color: "#cbd5e1" },
            opacity: 0.18,
            hidden: Boolean(defaultHidden),
          });
        }
        return;
      }

      if (isPath) {
        if (pathState.unreachable) {
          const isEndpoint = endpointIds.has(id);
          updates.push({
            id,
            borderWidth: isEndpoint ? 3.5 : 1,
            color: isEndpoint
              ? { background: baseCfg.color.background, border: "#d97706" }
              : { background: "#f8fafc", border: "#e2e8f0" },
            font: isEndpoint ? baseFont : { ...baseFont, color: "#cbd5e1" },
            opacity: isEndpoint ? 1.0 : 0.25,
            hidden: Boolean(defaultHidden),
          });
          return;
        }
        const isEndpoint = endpointIds.has(id);
        const onPath = pathNodeSet.has(id);
        if (isEndpoint) {
          updates.push({
            id,
            borderWidth: 3.5,
            color: { background: baseCfg.color.background, border: "#0f766e" },
            font: baseFont,
            opacity: 1.0,
            hidden: false,
          });
        } else if (onPath) {
          updates.push({
            id,
            borderWidth: 2.5,
            color: { background: baseCfg.color.background, border: "#0d9488" },
            font: baseFont,
            opacity: 1.0,
            hidden: false,
          });
        } else {
          updates.push({
            id,
            borderWidth: 1,
            color: { background: "#f8fafc", border: "#e2e8f0" },
            font: { ...baseFont, color: "#cbd5e1" },
            opacity: 0.18,
            hidden: Boolean(defaultHidden),
          });
        }
        return;
      }

      updates.push({
        id,
        borderWidth: baseCfg.borderWidth,
        color: baseCfg.color,
        font: baseFont,
        opacity: 1.0,
        hidden: Boolean(defaultHidden),
      });
    };

    (DL.docData.nodes || []).forEach((n) =>
      applyHighlight(
        n.id,
        DL.createVisNodeConfig(n),
        DL.hiddenLayerIds.has(n.layer),
      ),
    );
    (DL.docData.entities || []).forEach((e) =>
      applyHighlight(e.id, DL.createVisEntityConfig(e), false),
    );
    (DL.docData.annotations || []).forEach((a) =>
      applyHighlight(a.id, DL.createVisAnnotationConfig(a), false),
    );

    if (updates.length > 0) {
      DL.visNodes.update(updates);
    }
    applyEdgeFocusStyles(pathResult);
    if (updates.length > 0 || DL.focusModeActive) {
      DL.network.redraw();
    }
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
