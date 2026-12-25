/**
 * CRUDマトリクス表 & JSON保存・読込 & 動的エクスポート (PNG / CSV / TSV)
 */
(function (DL) {
  "use strict";

  const btnViewGraph = document.getElementById("btn-view-graph");
  const btnViewMatrix = document.getElementById("btn-view-matrix");
  const matrixView = document.getElementById("matrix-view");
  const exportDropdown = document.getElementById("export-dropdown");
  const visibilityDrawer = document.getElementById("matrix-visibility-drawer");
  const btnToggleVisibility = document.getElementById(
    "btn-toggle-matrix-visibility",
  );
  const btnCloseVisibility = document.getElementById(
    "btn-close-matrix-visibility",
  );

  const CRUD_ORDER = ["CREATE", "READ", "UPDATE", "DELETE"];
  const collator = new Intl.Collator("ja", { sensitivity: "base" });

  DL.matrixOpFilters = DL.matrixOpFilters || new Set(CRUD_ORDER);
  DL.matrixHiddenRowIds = DL.matrixHiddenRowIds || new Set();
  DL.matrixHiddenColIds = DL.matrixHiddenColIds || new Set();

  function syncVisibilityDrawerState(isOpen) {
    if (visibilityDrawer && visibilityDrawer.classList) {
      visibilityDrawer.classList.toggle("open", Boolean(isOpen));
    }
    if (btnToggleVisibility && btnToggleVisibility.classList) {
      btnToggleVisibility.classList.toggle("active-toggle", Boolean(isOpen));
    }
  }

  DL.openMatrixVisibilityDrawer = function () {
    syncVisibilityDrawerState(true);
  };
  DL.closeMatrixVisibilityDrawer = function () {
    syncVisibilityDrawerState(false);
  };
  DL.toggleMatrixVisibilityDrawer = function () {
    const next = !(
      visibilityDrawer &&
      visibilityDrawer.classList &&
      visibilityDrawer.classList.contains("open")
    );
    syncVisibilityDrawerState(next);
  };

  DL.switchViewMode = function (mode) {
    DL.currentViewMode = mode;
    const isGraph = mode === "graph";
    btnViewGraph.classList.toggle("active", isGraph);
    btnViewMatrix.classList.toggle("active", !isGraph);
    DL.graphContainer.style.display = isGraph ? "block" : "none";
    matrixView.style.display = isGraph ? "none" : "flex";
    document.getElementById("floating-dock").style.display = isGraph
      ? "flex"
      : "none";
    document.getElementById("zoom-pill").style.display = isGraph
      ? "flex"
      : "none";
    if (isGraph) {
      DL.network.redraw();
    } else {
      DL.closeLayerDrawer();
      if (typeof DL.hideInspector === "function") {
        DL.hideInspector();
      }
      DL.renderMatrixTable();
    }
    if (isGraph) {
      DL.closeMatrixVisibilityDrawer();
    }
    exportDropdown.classList.remove("open");
  };

  btnViewGraph.addEventListener("click", () => DL.switchViewMode("graph"));
  btnViewMatrix.addEventListener("click", () => DL.switchViewMode("matrix"));

  ["all", "tables", "props"].forEach((f) => {
    document
      .getElementById(`btn-matrix-filter-${f}`)
      .addEventListener("click", () => {
        DL.matrixFilter = f;
        ["all", "tables", "props"].forEach((k) =>
          document
            .getElementById(`btn-matrix-filter-${k}`)
            .classList.toggle("active", k === f),
        );
        DL.renderMatrixTable();
      });
  });

  // 操作種別（C / R / U / D）フィルタボタン（存在する場合のみバインド）
  [
    ["c", "CREATE"],
    ["r", "READ"],
    ["u", "UPDATE"],
    ["d", "DELETE"],
  ].forEach(([key, op]) => {
    const btn = document.getElementById(`btn-matrix-op-${key}`);
    if (!btn) return;
    btn.classList.toggle("active", DL.matrixOpFilters.has(op));
    btn.addEventListener("click", () => {
      if (DL.matrixOpFilters.has(op)) {
        if (DL.matrixOpFilters.size > 1) DL.matrixOpFilters.delete(op);
      } else {
        DL.matrixOpFilters.add(op);
      }
      btn.classList.toggle("active", DL.matrixOpFilters.has(op));
      DL.renderMatrixTable();
    });
  });

  const btnResetMatrixVisibility = document.getElementById(
    "btn-matrix-visibility-reset",
  );
  if (btnResetMatrixVisibility) {
    btnResetMatrixVisibility.addEventListener("click", () => {
      DL.matrixHiddenRowIds.clear();
      DL.matrixHiddenColIds.clear();
      DL.renderMatrixTable();
    });
  }

  if (btnToggleVisibility) {
    btnToggleVisibility.addEventListener("click", () => {
      DL.toggleMatrixVisibilityDrawer();
    });
  }
  if (btnCloseVisibility) {
    btnCloseVisibility.addEventListener("click", () => {
      DL.closeMatrixVisibilityDrawer();
    });
  }

  function getMethodSortLabel(m) {
    return `${m.container ? m.container + "." : ""}${m.name || ""}`;
  }
  function getColSortLabel(item) {
    return `${item.container ? item.container + "." : ""}${item.name || ""}`;
  }

  // エイリアスIDをオリジナル（カノニカル）IDへ解決するヘルパー
  function resolveCanonicalId(id, itemMap) {
    const visited = new Set();
    let curId = id;
    while (curId && !visited.has(curId)) {
      visited.add(curId);
      const item = itemMap.get(curId);
      if (item && item.aliasOf && itemMap.has(item.aliasOf)) {
        curId = item.aliasOf;
      } else {
        break;
      }
    }
    return curId;
  }

  function getMatrixData() {
    const hasQuery = Boolean(DL.currentSearchQuery);
    const nodeMap = new Map(DL.docData.nodes.map((n) => [n.id, n]));
    const entityMap = new Map(DL.docData.entities.map((e) => [e.id, e]));

    // 検索時はヒットしたノード／エンティティのオリジナルIDも含める
    const matchedNodeCanonicalIds = new Set();
    const matchedEntityCanonicalIds = new Set();
    if (hasQuery) {
      DL.matchedNodeIds.forEach((id) => {
        if (nodeMap.has(id)) {
          matchedNodeCanonicalIds.add(resolveCanonicalId(id, nodeMap));
        }
        if (entityMap.has(id)) {
          matchedEntityCanonicalIds.add(resolveCanonicalId(id, entityMap));
        }
      });
    }

    // オリジナル（非エイリアス）のみを列・行の代表として抽出
    const displayNodes = DL.docData.nodes.filter((n) => {
      if (n.aliasOf && nodeMap.has(n.aliasOf)) return false;
      return !hasQuery || matchedNodeCanonicalIds.has(n.id);
    });
    const displayEntities = DL.docData.entities.filter((e) => {
      if (e.aliasOf && entityMap.has(e.aliasOf)) return false;
      return !hasQuery || matchedEntityCanonicalIds.has(e.id);
    });

    const methods = displayNodes
      .filter((n) => n.kind !== "property")
      .filter((n) => !DL.matrixHiddenRowIds.has(n.id))
      .sort((a, b) =>
        collator.compare(getMethodSortLabel(a), getMethodSortLabel(b)),
      );
    const entities = (DL.matrixFilter === "props" ? [] : displayEntities)
      .filter((e) => !DL.matrixHiddenColIds.has(e.id))
      .sort((a, b) => collator.compare(getColSortLabel(a), getColSortLabel(b)));
    const props = (
      DL.matrixFilter === "tables"
        ? []
        : displayNodes.filter((n) => n.kind === "property")
    )
      .filter((p) => !DL.matrixHiddenColIds.has(p.id))
      .sort((a, b) => collator.compare(getColSortLabel(a), getColSortLabel(b)));

    const activeOps =
      DL.matrixOpFilters && DL.matrixOpFilters.size > 0
        ? DL.matrixOpFilters
        : new Set(CRUD_ORDER);

    // nodeId / entityId をオリジナルIDへ統合して CRUD 操作を集約
    const aggregatedOps = new Map();
    DL.docData.crudEdges.forEach((c) => {
      const mId = resolveCanonicalId(c.nodeId, nodeMap);
      const tId = entityMap.has(c.entityId)
        ? resolveCanonicalId(c.entityId, entityMap)
        : resolveCanonicalId(c.entityId, nodeMap);
      const key = `${mId}::${tId}`;
      let opSet = aggregatedOps.get(key);
      if (!opSet) {
        opSet = new Set();
        aggregatedOps.set(key, opSet);
      }
      if (Array.isArray(c.actions)) {
        c.actions.forEach((a) => {
          if (a && a.type && activeOps.has(a.type)) opSet.add(a.type);
        });
      }
    });

    // 操作フィルタに一致する CRUD が1件もない行は除外
    const filteredMethods = methods.filter((m) =>
      [...entities, ...props].some((col) => {
        const ops = aggregatedOps.get(`${m.id}::${col.id}`);
        return ops && ops.size > 0;
      }),
    );

    return { methods: filteredMethods, entities, props, aggregatedOps };
  }

  function jumpToGraphTarget({ nodeId, entityId }) {
    const targetIds = [nodeId, entityId].filter(Boolean);
    const matchedEdgeIds = (DL.docData.crudEdges || [])
      .filter(
        (e) =>
          (!nodeId || e.nodeId === nodeId) &&
          (!entityId || e.entityId === entityId),
      )
      .map((e) => e.id)
      .filter(Boolean);

    DL.highlightedEdgeIds = new Set(matchedEdgeIds);
    DL.switchViewMode("graph");

    if (typeof DL.highlightEdges === "function") {
      DL.highlightEdges(matchedEdgeIds);
    }
    if (targetIds.length > 0) {
      if (typeof DL.focusNode === "function") {
        DL.focusNode(targetIds[0]);
      } else if (DL.network && typeof DL.network.selectNodes === "function") {
        DL.network.selectNodes(targetIds);
        if (typeof DL.network.focus === "function") {
          DL.network.focus(targetIds[0], { animation: true });
        }
      }
    }
  }

  function renderVisibilityPanel(allMethods, allCols) {
    const panel = document.getElementById("matrix-visibility-panel");
    if (!panel) return;
    const renderChecks = (items, hiddenSet, kind) =>
      items
        .map((it) => {
          const checked = !hiddenSet.has(it.id) ? "checked" : "";
          const label = DL.escapeHtml(
            kind === "row" ? getMethodSortLabel(it) : getColSortLabel(it),
          );
          return `<label class="matrix-vis-item"><input type="checkbox" data-vis-kind="${kind}" data-vis-id="${DL.escapeHtml(it.id)}" ${checked}> ${label}</label>`;
        })
        .join("");
    panel.innerHTML =
      `<div class="matrix-vis-group"><strong>行（メソッド）</strong>${renderChecks(allMethods, DL.matrixHiddenRowIds, "row")}</div>` +
      `<div class="matrix-vis-group"><strong>列（テーブル/プロパティ）</strong>${renderChecks(allCols, DL.matrixHiddenColIds, "col")}</div>`;
  }

  DL.renderMatrixTable = function () {
    const table = document.getElementById("matrix-table-dom");
    table.innerHTML = "";
    const { methods, entities, props, aggregatedOps } = getMatrixData();

    const nodeMap = new Map((DL.docData.nodes || []).map((n) => [n.id, n]));
    const allMethods = (DL.docData.nodes || [])
      .filter(
        (n) => n.kind !== "property" && !(n.aliasOf && nodeMap.has(n.aliasOf)),
      )
      .sort((a, b) =>
        collator.compare(getMethodSortLabel(a), getMethodSortLabel(b)),
      );
    const allCols = [
      ...(DL.docData.entities || []).filter((e) => !e.aliasOf),
      ...(DL.docData.nodes || []).filter(
        (n) => n.kind === "property" && !n.aliasOf,
      ),
    ].sort((a, b) => collator.compare(getColSortLabel(a), getColSortLabel(b)));
    renderVisibilityPanel(allMethods, allCols);

    if (methods.length === 0 || (entities.length === 0 && props.length === 0)) {
      table.innerHTML = `<tr><td style="padding:28px; text-align:center; color:#94a3b8;">表示するメソッドまたは対象（テーブル/プロパティ）がありません</td></tr>`;
      return;
    }

    let thead = `<thead><tr><th>メソッド / レイヤー</th>`;
    entities.forEach((ent) => {
      thead += `<th class="table-header matrix-jump-col" data-entity-id="${DL.escapeHtml(ent.id)}">📊 ${DL.escapeHtml(ent.name)}<br><span style="font-size:0.7rem; font-weight:normal; color:#64748b;">${DL.escapeHtml(ent.logicalName || "Table")}</span></th>`;
    });
    props.forEach((prop) => {
      const propMeta = `${prop.container || "Prop"}${prop.propertyType ? ": " + prop.propertyType : ""}`;
      thead += `<th class="prop-header matrix-jump-col" data-node-id="${DL.escapeHtml(prop.id)}">🏷️ ${DL.escapeHtml(prop.name)}<br><span style="font-size:0.7rem; font-weight:normal; color:#7c3aed;">${DL.escapeHtml(propMeta)}</span></th>`;
    });
    thead += `</tr></thead>`;

    let tbody = `<tbody>`;
    methods.forEach((m, rowIdx) => {
      const layer = DL.docData.layers.find((l) => l.id === m.layer);
      const sig = `${m.container ? m.container + "." : ""}${m.name}(${DL.formatParameters(m.parameters)})`;
      const layerBg = DL.escapeHtml(layer?.color.background || "#f1f5f9");
      const layerText = DL.escapeHtml(layer?.color.text || "#475569");
      tbody += `<tr data-row-idx="${rowIdx}"><td class="matrix-jump-row" data-node-id="${DL.escapeHtml(m.id)}"><strong>${DL.escapeHtml(sig)}</strong> <span style="font-size:0.7rem; background:${layerBg}; color:${layerText}; padding:2px 6px; border-radius:4px; margin-left:4px;">${DL.escapeHtml(layer?.name || "")}</span></td>`;

      entities.forEach((ent, pIdx) => {
        const colIdx = entities.length + pIdx;
        const ops = aggregatedOps.get(`${m.id}::${ent.id}`);
        if (ops && ops.size > 0) {
          let b = "";
          if (ops.has("CREATE"))
            b += `<span class="crud-badge badge-c">C</span>`;
          if (ops.has("READ")) b += `<span class="crud-badge badge-r">R</span>`;
          if (ops.has("UPDATE"))
            b += `<span class="crud-badge badge-u">U</span>`;
          if (ops.has("DELETE"))
            b += `<span class="crud-badge badge-d">D</span>`;
          tbody += `<td class="matrix-jump-cell" data-row-idx="${rowIdx}" data-col-idx="${colIdx}" data-node-id="${DL.escapeHtml(m.id)}" data-entity-id="${DL.escapeHtml(ent.id)}">${b}</td>`;
        } else {
          tbody += `<td data-row-idx="${rowIdx}" data-col-idx="${colIdx}" style="color:#cbd5e1; text-align:center;">-</td>`;
        }
      });

      props.forEach((prop, pIdx) => {
        const colIdx = entities.length + pIdx;
        const ops = aggregatedOps.get(`${m.id}::${prop.id}`);
        if (ops && ops.size > 0) {
          let b = "";
          if (ops.has("READ"))
            b += `<span class="crud-badge badge-r" style="background:#e0e7ff; color:#3730a3;">R</span>`;
          if (ops.has("UPDATE"))
            b += `<span class="crud-badge badge-u" style="background:#fef3c7; color:#92400e;">U</span>`;
          tbody += `<td class="matrix-jump-cell" data-row-idx="${rowIdx}" data-col-idx="${colIdx}" data-node-id="${DL.escapeHtml(m.id)}" data-node-target-id="${DL.escapeHtml(prop.id)}">${b}</td>`;
        } else {
          tbody += `<td data-row-idx="${rowIdx}" data-col-idx="${colIdx}" style="color:#cbd5e1; text-align:center;">-</td>`;
        }
      });
      tbody += `</tr>`;
    });
    tbody += `</tbody>`;
    table.innerHTML = thead + tbody;

    // クリックでグラフへジャンプ（イベント委譲）
    table.onclick = (e) => {
      const cell = e.target.closest(".matrix-jump-cell");
      if (cell) {
        jumpToGraphTarget({
          nodeId: cell.dataset.nodeId,
          entityId: cell.dataset.entityId || cell.dataset.nodeTargetId || "",
        });
        return;
      }
      const rowHdr = e.target.closest(".matrix-jump-row");
      if (rowHdr) {
        jumpToGraphTarget({ nodeId: rowHdr.dataset.nodeId });
        return;
      }
      const colHdr = e.target.closest(".matrix-jump-col");
      if (colHdr) {
        jumpToGraphTarget({
          entityId: colHdr.dataset.entityId || colHdr.dataset.nodeId || "",
        });
      }
    };

    // 十字ホバーハイライト
    const clearHover = () => {
      table
        .querySelectorAll(
          ".matrix-hover-row, .matrix-hover-col, .matrix-hover-cell",
        )
        .forEach((el) =>
          el.classList.remove(
            "matrix-hover-row",
            "matrix-hover-col",
            "matrix-hover-cell",
          ),
        );
    };
    table.onmouseover = (e) => {
      const td = e.target.closest("td[data-col-idx]");
      const tr = e.target.closest("tr[data-row-idx]");
      clearHover();
      if (tr) tr.classList.add("matrix-hover-row");
      if (td) {
        const cIdx = td.dataset.colIdx;
        td.classList.add("matrix-hover-cell");
        table
          .querySelectorAll(
            `td[data-col-idx="${cIdx}"], thead th:nth-child(${Number(cIdx) + 2})`,
          )
          .forEach((el) => el.classList.add("matrix-hover-col"));
      }
    };
    table.onmouseleave = clearHover;
  };

  // 列/行の表示切替チェックボックス委譲
  document.addEventListener("change", (e) => {
    const cb =
      e.target.closest && e.target.closest("input[data-vis-kind][data-vis-id]");
    if (!cb) return;
    const set =
      cb.dataset.visKind === "row"
        ? DL.matrixHiddenRowIds
        : DL.matrixHiddenColIds;
    if (cb.checked) set.delete(cb.dataset.visId);
    else set.add(cb.dataset.visId);
    DL.renderMatrixTable();
  });

  function getTimestampStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }

  function getSafeProjectName() {
    return (DL.docData.meta.projectName || "DrawLeaf").replace(
      /[\\/:*?"<>|\s]+/g,
      "_",
    );
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // JSON保存（明示保存後は自動保存ドラフトをクリア）
  document.getElementById("btn-save-json").addEventListener("click", () => {
    DL.syncAllPositions();
    DL.docData.meta.updatedAt = new Date().toISOString();
    const filename = `${getSafeProjectName()}_${getTimestampStr()}.json`;
    downloadBlob(
      new Blob([JSON.stringify(DL.docData, null, 2)], {
        type: "application/json",
      }),
      filename,
    );
    DL.markDirty(false);
    if (typeof DL.clearAutosaveDraft === "function") {
      DL.clearAutosaveDraft();
    }
    DL.showToast(`JSONを保存しました (${filename})`);
  });

  // JSON読込
  const fileInput = document.getElementById("file-input");
  document
    .getElementById("btn-load-trigger")
    .addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const loaded = JSON.parse(ev.target.result);
        if (
          !loaded ||
          typeof loaded !== "object" ||
          !Array.isArray(loaded.nodes)
        ) {
          return alert("有効なDrawLeaf JSONではありません");
        }
        DL.docData = DL.normalizeLoadedDocData(loaded);
        DL.undoStack = [];
        DL.redoStack = [];
        DL.updateUndoRedoButtons();
        DL.hiddenLayerIds.clear();
        DL.renderFromData(true);
        DL.markDirty(false);
        if (typeof DL.clearAutosaveDraft === "function") {
          DL.clearAutosaveDraft();
        }
        DL.showToast(`「${DL.docData.meta.projectName}」を読み込みました`);
      } catch (err) {
        alert("読込エラー: " + err.message);
      }
    };
    reader.readAsText(file);
    fileInput.value = "";
  });

  // 動的エクスポートメニュー
  document.getElementById("btn-export-menu").addEventListener("click", (e) => {
    e.stopPropagation();
    exportDropdown.innerHTML = "";
    if (DL.currentViewMode === "graph") {
      const btnPng = document.createElement("button");
      btnPng.className = "dropdown-item";
      btnPng.textContent = "🖼️ PNG画像として保存";
      btnPng.addEventListener("click", exportGraphAsPng);
      exportDropdown.appendChild(btnPng);
    } else {
      const btnCsv = document.createElement("button");
      btnCsv.className = "dropdown-item";
      btnCsv.textContent = "📄 CSVダウンロード";
      btnCsv.addEventListener("click", exportMatrixAsCsv);

      const btnCopy = document.createElement("button");
      btnCopy.className = "dropdown-item";
      btnCopy.textContent = "📋 表をクリップボードにコピー";
      btnCopy.addEventListener("click", copyMatrixToClipboard);

      exportDropdown.appendChild(btnCsv);
      exportDropdown.appendChild(btnCopy);
    }
    exportDropdown.classList.toggle("open");
  });

  document.addEventListener("click", () =>
    exportDropdown.classList.remove("open"),
  );

  function exportGraphAsPng() {
    exportDropdown.classList.remove("open");
    const srcCanvas = DL.graphContainer.querySelector("canvas");
    if (!srcCanvas) return alert("キャンバスが見つかりません");
    const outCanvas = document.createElement("canvas");
    outCanvas.width = srcCanvas.width;
    outCanvas.height = srcCanvas.height;
    const ctx = outCanvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    ctx.drawImage(srcCanvas, 0, 0);
    outCanvas.toBlob((blob) => {
      if (!blob) return;
      const filename = `${getSafeProjectName()}_${getTimestampStr()}.png`;
      downloadBlob(blob, filename);
      DL.showToast(`PNG画像を保存しました (${filename})`);
    }, "image/png");
  }

  function formatAggregatedOpsForExport(ops) {
    if (!ops || ops.size === 0) return "";
    const order = ["CREATE", "READ", "UPDATE", "DELETE"];
    const result = [];
    order.forEach((type) => {
      if (ops.has(type)) result.push(type[0]);
    });
    ops.forEach((type) => {
      if (!order.includes(type) && type) result.push(type[0]);
    });
    return result.join(",");
  }

  function buildMatrixRowsArray() {
    const { methods, entities, props, aggregatedOps } = getMatrixData();
    const header = [
      "メソッド",
      "レイヤー",
      ...entities.map((e) => `${e.name} (${e.logicalName || "Table"})`),
      ...props.map((p) => `${p.container ? p.container + "." : ""}${p.name}`),
    ];
    const rows = [header];
    methods.forEach((m) => {
      const layer = DL.docData.layers.find((l) => l.id === m.layer);
      const row = [
        `${m.container ? m.container + "." : ""}${m.name}(${DL.formatParameters(m.parameters)})`,
        layer ? layer.name : "",
      ];
      entities.forEach((ent) => {
        row.push(
          formatAggregatedOpsForExport(aggregatedOps.get(`${m.id}::${ent.id}`)),
        );
      });
      props.forEach((prop) => {
        row.push(
          formatAggregatedOpsForExport(
            aggregatedOps.get(`${m.id}::${prop.id}`),
          ),
        );
      });
      rows.push(row);
    });
    return rows;
  }

  function sanitizeCsvCell(val) {
    const str = String(val);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function exportMatrixAsCsv() {
    exportDropdown.classList.remove("open");
    const rows = buildMatrixRowsArray();
    const csv = rows.map((r) => r.map(sanitizeCsvCell).join(",")).join("\r\n");
    const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
    const filename = `${getSafeProjectName()}_CRUD_${getTimestampStr()}.csv`;
    downloadBlob(
      new Blob([bom, csv], { type: "text/csv;charset=utf-8" }),
      filename,
    );
    DL.showToast(`CSVを保存しました (${filename})`);
  }

  function copyMatrixToClipboard() {
    exportDropdown.classList.remove("open");
    const rows = buildMatrixRowsArray();
    const tsv = rows
      .map((r) => r.map((c) => String(c).replace(/\t|\r|\n/g, " ")).join("\t"))
      .join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(tsv)
        .then(() =>
          DL.showToast("CRUDマトリクスをクリップボードにコピーしました"),
        );
    } else {
      const ta = document.createElement("textarea");
      ta.value = tsv;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      DL.showToast("CRUDマトリクスをクリップボードにコピーしました");
    }
  }
})((window.DrawLeaf = window.DrawLeaf || {}));
