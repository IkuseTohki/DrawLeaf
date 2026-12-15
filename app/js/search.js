/**
 * 検索・ハイライト（非表示レイヤーノードの一時表示対応）・フォーカス巡回
 */
(function (DL) {
  "use strict";

  DL.currentSearchQuery = "";
  DL.matchedResults = [];
  DL.matchedNodeIds = [];
  let currentMatchIndex = 0;
  let matchCase = false;
  let useRegex = false;
  let isFocusingSearchResult = false;

  DL.isFocusingSearchResult = function () {
    return isFocusingSearchResult;
  };

  const searchInput = document.getElementById("search-input");
  const searchCount = document.getElementById("search-count");
  const searchClearBtn = document.getElementById("search-clear-btn");
  const btnOptCase = document.getElementById("btn-opt-case");
  const btnOptRegex = document.getElementById("btn-opt-regex");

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

  function buildMatcher(query) {
    if (!query) return null;
    const flags = matchCase ? "" : "i";
    try {
      if (useRegex) return new RegExp(query, flags);
      if (query.includes("*") || query.includes("?")) {
        const esc = query
          .replace(/[.+^${}()|[\]\\]/g, "\\$&")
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
      return null;
    }
  }

  DL.performSearch = function (query) {
    DL.currentSearchQuery = query.trim();
    DL.matchedResults = [];
    DL.matchedNodeIds = [];
    currentMatchIndex = 0;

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
    if (!matcher) {
      searchCount.style.display = "inline";
      searchCount.textContent = "エラー";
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

  DL.updateGraphHighlighting = function () {
    const updates = [];
    const isSearching = DL.currentSearchQuery.length > 0;
    const applyHighlight = (id, isMatched, baseCfg, defaultHidden) => {
      const baseFont = baseCfg.font || { color: "#0f172a" };
      if (!isSearching) {
        updates.push({
          id,
          borderWidth: baseCfg.borderWidth,
          color: baseCfg.color,
          font: baseFont,
          opacity: 1.0,
          hidden: Boolean(defaultHidden),
        });
      } else if (isMatched) {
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
    };
    DL.docData.nodes.forEach((n) =>
      applyHighlight(
        n.id,
        DL.matchedNodeIds.includes(n.id),
        DL.createVisNodeConfig(n),
        DL.hiddenLayerIds.has(n.layer),
      ),
    );
    DL.docData.entities.forEach((e) =>
      applyHighlight(
        e.id,
        DL.matchedNodeIds.includes(e.id),
        DL.createVisEntityConfig(e),
        false,
      ),
    );
    DL.docData.annotations.forEach((a) =>
      applyHighlight(
        a.id,
        DL.matchedNodeIds.includes(a.id),
        DL.createVisAnnotationConfig(a),
        false,
      ),
    );
    if (updates.length > 0) {
      DL.visNodes.update(updates);
      DL.network.redraw();
    }
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
