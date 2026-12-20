/**
 * CRUDマトリクス表 & JSON保存・読込 & 動的エクスポート (PNG / CSV / TSV)
 */
(function (DL) {
  "use strict";

  const btnViewGraph = document.getElementById("btn-view-graph");
  const btnViewMatrix = document.getElementById("btn-view-matrix");
  const matrixView = document.getElementById("matrix-view");
  const exportDropdown = document.getElementById("export-dropdown");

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
      DL.renderMatrixTable();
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

    const methods = displayNodes.filter((n) => n.kind !== "property");
    const entities = DL.matrixFilter === "props" ? [] : displayEntities;
    const props =
      DL.matrixFilter === "tables"
        ? []
        : displayNodes.filter((n) => n.kind === "property");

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
          if (a && a.type) opSet.add(a.type);
        });
      }
    });

    return { methods, entities, props, aggregatedOps };
  }

  DL.renderMatrixTable = function () {
    const table = document.getElementById("matrix-table-dom");
    table.innerHTML = "";
    const { methods, entities, props, aggregatedOps } = getMatrixData();

    if (methods.length === 0 || (entities.length === 0 && props.length === 0)) {
      table.innerHTML = `<tr><td style="padding:28px; text-align:center; color:#94a3b8;">表示するメソッドまたは対象（テーブル/プロパティ）がありません</td></tr>`;
      return;
    }

    let thead = `<thead><tr><th>メソッド / レイヤー</th>`;
    entities.forEach((ent) => {
      thead += `<th class="table-header">📊 ${DL.escapeHtml(ent.name)}<br><span style="font-size:0.7rem; font-weight:normal; color:#64748b;">${DL.escapeHtml(ent.logicalName || "Table")}</span></th>`;
    });
    props.forEach((prop) => {
      const propMeta = `${prop.container || "Prop"}${prop.propertyType ? ": " + prop.propertyType : ""}`;
      thead += `<th class="prop-header">🏷️ ${DL.escapeHtml(prop.name)}<br><span style="font-size:0.7rem; font-weight:normal; color:#7c3aed;">${DL.escapeHtml(propMeta)}</span></th>`;
    });
    thead += `</tr></thead>`;

    let tbody = `<tbody>`;
    methods.forEach((m) => {
      const layer = DL.docData.layers.find((l) => l.id === m.layer);
      const sig = `${m.container ? m.container + "." : ""}${m.name}(${DL.formatParameters(m.parameters)})`;
      const layerBg = DL.escapeHtml(layer?.color.background || "#f1f5f9");
      const layerText = DL.escapeHtml(layer?.color.text || "#475569");
      tbody += `<tr><td><strong>${DL.escapeHtml(sig)}</strong> <span style="font-size:0.7rem; background:${layerBg}; color:${layerText}; padding:2px 6px; border-radius:4px; margin-left:4px;">${DL.escapeHtml(layer?.name || "")}</span></td>`;

      entities.forEach((ent) => {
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
          tbody += `<td>${b}</td>`;
        } else {
          tbody += `<td style="color:#cbd5e1; text-align:center;">-</td>`;
        }
      });

      props.forEach((prop) => {
        const ops = aggregatedOps.get(`${m.id}::${prop.id}`);
        if (ops && ops.size > 0) {
          let b = "";
          if (ops.has("READ"))
            b += `<span class="crud-badge badge-r" style="background:#e0e7ff; color:#3730a3;">R</span>`;
          if (ops.has("UPDATE"))
            b += `<span class="crud-badge badge-u" style="background:#fef3c7; color:#92400e;">U</span>`;
          tbody += `<td>${b}</td>`;
        } else {
          tbody += `<td style="color:#cbd5e1; text-align:center;">-</td>`;
        }
      });
      tbody += `</tr>`;
    });
    tbody += `</tbody>`;
    table.innerHTML = thead + tbody;
  };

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

  DL.normalizeLoadedDocData = function (raw) {
    const defaultLayers = [
      {
        id: "layer_ctrl",
        name: "Controller",
        order: 1,
        color: { background: "#dbeafe", border: "#2563eb", text: "#1e3a8a" },
      },
    ];
    const layers =
      Array.isArray(raw.layers) && raw.layers.length > 0
        ? raw.layers
        : defaultLayers;
    const validLayerIds = new Set(layers.map((l) => l.id));
    const fallbackLayerId = layers[0].id;

    const nodes = (Array.isArray(raw.nodes) ? raw.nodes : []).map((n) => ({
      ...n,
      layer: validLayerIds.has(n.layer) ? n.layer : fallbackLayerId,
    }));

    return {
      version: raw.version || "1.0",
      meta: {
        projectName: raw.meta?.projectName || "Untitled",
        createdAt: raw.meta?.createdAt || new Date().toISOString(),
        updatedAt: raw.meta?.updatedAt || new Date().toISOString(),
        description: raw.meta?.description || "",
      },
      layers,
      entities: Array.isArray(raw.entities) ? raw.entities : [],
      nodes,
      callEdges: Array.isArray(raw.callEdges) ? raw.callEdges : [],
      crudEdges: Array.isArray(raw.crudEdges) ? raw.crudEdges : [],
      annotations: Array.isArray(raw.annotations) ? raw.annotations : [],
      layout: {
        positions:
          raw.layout && typeof raw.layout.positions === "object"
            ? raw.layout.positions
            : {},
      },
    };
  };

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
