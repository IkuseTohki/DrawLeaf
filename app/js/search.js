/**
 * 検索・ハイライト（非表示レイヤーノードの一時表示対応）・フォーカス巡回・フォーカスモード
 */
(function (DL) {
  "use strict";

  DL.currentSearchQuery = "";
  DL.matchedResults = [];
  DL.matchedNodeIds = [];
  DL.focusModeActive = false;
  DL.focusCenterNodeId = null;

  let currentMatchIndex = 0;
  let matchCase = false;
  let useRegex = false;
  let isFocusingSearchResult = false;
  let focusedNodeSet = new Set();
  let focusedEdgeSet = new Set();

  DL.isFocusingSearchResult = function () {
    return isFocusingSearchResult;
  };

  const searchInput = document.getElementById("search-input");
  const searchCount = document.getElementById("search-count");
  const searchClearBtn = document.getElementById("search-clear-btn");
  const btnOptCase = document.getElementById("btn-opt-case");
  const btnOptRegex = document.getElementById("btn-opt-regex");

  function syncFocusModeButton() {
    const btnFocusMode = document.getElementById("btn-focus-mode");
    if (!btnFocusMode) return;
    const isSearchActive = Boolean(DL.currentSearchQuery);
    btnFocusMode.disabled = isSearchActive;
    btnFocusMode.classList.toggle("active-toggle", DL.focusModeActive);
    btnFocusMode.title = isSearchActive
      ? "検索中はフォーカスモードを利用できません"
      : DL.focusModeActive
        ? "フォーカスモードを解除 (Esc)"
        : "選択ノードを中心に周辺を強調表示";
  }

  function recomputeFocusNeighborhood() {
    focusedNodeSet = new Set();
    focusedEdgeSet = new Set();

    if (!DL.focusModeActive) return;

    const selected = DL.network.getSelectedNodes();
    const centerId =
      selected && selected.length > 0 ? selected[0] : DL.focusCenterNodeId;

    const exists =
      centerId &&
      (DL.docData.nodes.some((n) => n.id === centerId) ||
        DL.docData.entities.some((e) => e.id === centerId) ||
        (DL.docData.annotations || []).some((a) => a.id === centerId));

    if (!exists) {
      DL.focusCenterNodeId = null;
      return;
    }

    DL.focusCenterNodeId = centerId;
    focusedNodeSet.add(centerId);

    (DL.docData.callEdges || []).forEach((edge) => {
      if (edge.fromNodeId === centerId || edge.toNodeId === centerId) {
        focusedEdgeSet.add(edge.id);
        focusedNodeSet.add(edge.fromNodeId);
        focusedNodeSet.add(edge.toNodeId);
      }
    });

    (DL.docData.crudEdges || []).forEach((edge) => {
      if (edge.nodeId === centerId || edge.entityId === centerId) {
        focusedEdgeSet.add(edge.id);
        focusedNodeSet.add(edge.nodeId);
        focusedNodeSet.add(edge.entityId);
      }
    });

    (DL.docData.annotations || []).forEach((ann) => {
      const linkId = `callout_link_${ann.id}`;
      if (ann.id === centerId && ann.attachedTo) {
        focusedEdgeSet.add(linkId);
        focusedNodeSet.add(ann.attachedTo);
      } else if (ann.attachedTo === centerId) {
        focusedEdgeSet.add(linkId);
        focusedNodeSet.add(ann.id);
      }
    });
  }

  DL.setFocusMode = function (enabled, centerNodeId = null) {
    if (enabled && DL.currentSearchQuery) {
      DL.focusModeActive = false;
      DL.focusCenterNodeId = null;
      focusedNodeSet.clear();
      focusedEdgeSet.clear();
      syncFocusModeButton();
      DL.updateGraphHighlighting();
      return false;
    }

    if (!enabled) {
      DL.focusModeActive = false;
      DL.focusCenterNodeId = null;
      focusedNodeSet.clear();
      focusedEdgeSet.clear();
      syncFocusModeButton();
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

    DL.focusModeActive = true;
    DL.focusCenterNodeId = targetId;
    recomputeFocusNeighborhood();
    syncFocusModeButton();
    DL.updateGraphHighlighting();
    DL.showToast("フォーカスモードを有効にしました");
    return true;
  };

  DL.toggleFocusMode = function (forceState) {
    const nextState =
      typeof forceState === "boolean" ? forceState : !DL.focusModeActive;
    return DL.setFocusMode(nextState);
  };

  DL.refreshFocusModeSelection = function () {
    if (!DL.focusModeActive || DL.currentSearchQuery) return;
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
    if (!query) return null;
    const flags = matchCase ? "" : "i";
    try {
      if (useRegex) {
        lastRegexToastQuery = "";
        return new RegExp(query, flags);
      }
      if (query.includes("*") || query.includes("?")) {
        const esc = query
          .replace(/[.+^${}()|[\]\]/g, "\$&")
          .replace(/\*/g, ".*")
          .replace(/\?/g, ".");
        return new RegExp(esc, flags);
      }
      return {
        test: (t) => {
          if (t === undefined || t === null) return false;
          const src = matchCase ? String(t) : String(t).toLowerCase();
          const q = matchCase ? query : query.toLowerCase();
          return src.includes(q);
        },
      };
    } catch (e) {
      return { isInvalidRegex: true };
    }
  }

  DL.performSearch = function (query) {
    const trimmed = query.trim();
    if (trimmed && DL.focusModeActive) {
      DL.focusModeActive = false;
      DL.focusCenterNodeId = null;
      focusedNodeSet.clear();
      focusedEdgeSet.clear();
    }

    DL.currentSearchQuery = trimmed;
    DL.matchedResults = [];
    DL.matchedNodeIds = [];
    currentMatchIndex = 0;
    syncFocusModeButton();

    if (!DL.currentSearchQuery) {
      searchCount.style.display = "none";
      searchClearBtn.style.display = "none";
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

    searchClearBtn.style.display = "inline";
    const matcher = buildMatcher(DL.currentSearchQuery);
    if (!matcher || matcher.isInvalidRegex) {
      searchCount.style.display = "inline";
      searchCount.textContent = "正規表現エラー";
      DL.updateGraphHighlighting();
      if (DL.currentViewMode === "matrix") DL.renderMatrixTable();
      return;
    }

    DL.docData.nodes.forEach((n) => {
      const layer = DL.docData.layers.find((l) => l.id === n.layer);
      const layerName = layer ? layer.name : "";
      let reason = "";
      if (n.kind === "property") {
        if (matcher.test(n.name)) reason = `プロパティ: ${n.name}`;
        else if (matcher.test(n.container || ""))
          reason = `クラス: ${n.container}`;
        else if (n.propertyType && matcher.test(n.propertyType))
          reason = `型: ${n.propertyType}`;
        else if (matcher.test(layerName)) reason = `レイヤー: ${layerName}`;
        else if (n.description && matcher.test(n.description))
          reason = `メモ一致`;
        if (reason) {
          DL.matchedResults.push({
            id: n.id,
            kind: "property",
            title: `${n.container ? n.container + "." : ""}${n.name}`,
            sub: `プロパティ | ${layerName}`,
            reason,
          });
          DL.matchedNodeIds.push(n.id);
        }
      } else {
        const pStr = DL.formatParameters(n.parameters);
        if (matcher.test(n.name)) reason = `メソッド: ${n.name}()`;
        else if (matcher.test(n.container || ""))
          reason = `クラス: ${n.container}`;
        else if (pStr && matcher.test(pStr)) reason = `引数: (${pStr})`;
        else if (matcher.test(layerName)) reason = `レイヤー: ${layerName}`;
        else if (n.description && matcher.test(n.description))
          reason = `メモ一致`;
        if (reason) {
          DL.matchedResults.push({
            id: n.id,
            kind: "method",
            title: `${n.container ? n.container + "." : ""}${n.name}(${pStr})`,
            sub: `メソッド | ${layerName}`,
            reason,
          });
          DL.matchedNodeIds.push(n.id);
        }
      }
    });

    DL.docData.entities.forEach((ent) => {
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
          sub: ent.logicalName || "Table",
          reason,
        });
        DL.matchedNodeIds.push(ent.id);
      }
    });

    DL.docData.annotations.forEach((ann) => {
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

    DL.updateGraphHighlighting();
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
    DL.visNodes.update({ id: targetId, hidden: false });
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

    searchCount.textContent = `${index + 1}/${DL.matchedNodeIds.length}`;
    DL.renderSearchResultsCard();
  }

  function applyEdgeFocusStyles() {
    const edgeUpdates = [];
    const activeFocus = DL.focusModeActive && !DL.currentSearchQuery;
    const edgeFontBase = {
      face: DL.FONT_FAMILIES?.code || "monospace",
      size: 11,
      background: "rgba(255, 255, 255, 0.92)",
    };

    (DL.docData.callEdges || []).forEach((edge) => {
      const baseCfg = DL.createVisCallEdgeConfig(edge);
      if (!activeFocus) {
        edgeUpdates.push({
          id: edge.id,
          color: baseCfg.color,
          width: baseCfg.width,
          font: { ...edgeFontBase, color: "#334155" },
        });
      } else if (focusedEdgeSet.has(edge.id)) {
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
    });

    (DL.docData.crudEdges || []).forEach((edge) => {
      const baseCfg = DL.createVisCrudEdgeConfig(edge);
      if (!activeFocus) {
        edgeUpdates.push({
          id: edge.id,
          color: baseCfg.color,
          width: baseCfg.width,
          font: { ...edgeFontBase, color: "#334155" },
        });
      } else if (focusedEdgeSet.has(edge.id)) {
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
    });

    (DL.docData.annotations || []).forEach((ann) => {
      if (ann.kind === "callout" && ann.attachedTo) {
        const linkId = `callout_link_${ann.id}`;
        const baseCfg = DL.createCalloutLinkEdgeConfig(ann);
        if (!activeFocus) {
          edgeUpdates.push({
            id: linkId,
            color: baseCfg.color,
            width: baseCfg.width,
          });
        } else if (focusedEdgeSet.has(linkId)) {
          edgeUpdates.push({
            id: linkId,
            color: baseCfg.color,
            width: 2,
          });
        } else {
          edgeUpdates.push({
            id: linkId,
            color: { color: "rgba(148, 163, 184, 0.22)" },
            width: 1,
          });
        }
      }
    });

    const existingUpdates = edgeUpdates.filter((u) => DL.visEdges.get(u.id));
    if (existingUpdates.length > 0) {
      DL.visEdges.update(existingUpdates);
    }
  }

  DL.updateGraphHighlighting = function () {
    const updates = [];
    const isSearching = DL.currentSearchQuery.length > 0;
    const isFocusActive = DL.focusModeActive && !isSearching;

    if (isFocusActive) {
      recomputeFocusNeighborhood();
    }

    const applyHighlight = (id, baseCfg, defaultHidden) => {
      const baseFont = baseCfg.font || { color: "#0f172a" };

      if (isSearching) {
        const isMatched = DL.matchedNodeIds.includes(id);
        if (isMatched) {
          updates.push({
            id,
            borderWidth: 3,
            color: { background: baseCfg.color.background, border: "#2563eb" },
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
            opacity: 0.22,
            hidden: Boolean(defaultHidden),
          });
        }
        return;
      }

      if (isFocusActive) {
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

      updates.push({
        id,
        borderWidth: baseCfg.borderWidth,
        color: baseCfg.color,
        font: baseFont,
        opacity: 1.0,
        hidden: Boolean(defaultHidden),
      });
    };

    DL.docData.nodes.forEach((n) =>
      applyHighlight(
        n.id,
        DL.createVisNodeConfig(n),
        DL.hiddenLayerIds.has(n.layer),
      ),
    );
    DL.docData.entities.forEach((e) =>
      applyHighlight(e.id, DL.createVisEntityConfig(e), false),
    );
    DL.docData.annotations.forEach((a) =>
      applyHighlight(a.id, DL.createVisAnnotationConfig(a), false),
    );

    if (updates.length > 0) {
      DL.visNodes.update(updates);
    }
    applyEdgeFocusStyles();
    if (updates.length > 0 || isFocusActive) {
      DL.network.redraw();
    }
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
