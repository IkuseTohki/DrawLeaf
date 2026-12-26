/**
 * 状態管理・定数・履歴 (Undo/Redo)・共通ユーティリティ・トースト通知基盤
 */
(function (DL) {
  "use strict";

  DL.generateId = function (prefix) {
    const rand = Math.random().toString(36).slice(2, 6);
    return `${prefix}_${Date.now()}_${rand}`;
  };

  DL.escapeHtml = function (str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  DL.PRESET_COLORS = [
    {
      id: "blue",
      name: "ブルー",
      bg: "#dbeafe",
      border: "#2563eb",
      text: "#1e3a8a",
    },
    {
      id: "green",
      name: "グリーン",
      bg: "#dcfce7",
      border: "#16a34a",
      text: "#14532d",
    },
    {
      id: "yellow",
      name: "イエロー",
      bg: "#fef9c3",
      border: "#ca8a04",
      text: "#713f12",
    },
    {
      id: "orange",
      name: "オレンジ",
      bg: "#ffedd5",
      border: "#ea580c",
      text: "#9a3412",
    },
    {
      id: "purple",
      name: "パープル",
      bg: "#f3e8ff",
      border: "#9333ea",
      text: "#581c87",
    },
    {
      id: "red",
      name: "レッド",
      bg: "#fee2e2",
      border: "#ef4444",
      text: "#991b1b",
    },
    {
      id: "pink",
      name: "ピンク",
      bg: "#fce7f3",
      border: "#ec4899",
      text: "#9d174d",
    },
    {
      id: "teal",
      name: "ティール",
      bg: "#ccfbf1",
      border: "#0d9488",
      text: "#134e4a",
    },
    {
      id: "slate",
      name: "グレー",
      bg: "#f1f5f9",
      border: "#64748b",
      text: "#334155",
    },
  ];

  DL.DEFAULT_ENTITY_COLOR = {
    background: "#fff7ed",
    border: "#ea580c",
    text: "#9a3412",
  };
  DL.DEFAULT_ANNOTATION_COLORS = {
    note: { background: "#fef9c3", border: "#eab308", text: "#713f12" },
    callout: { background: "#e0f2fe", border: "#0284c9", text: "#0c4a6e" },
    branch: { background: "#fef3c7", border: "#d97706", text: "#78350f" },
    portal: { background: "#ede9fe", border: "#7c3aed", text: "#4c1d95" },
  };

  DL.docData = {
    version: "1.0",
    meta: {
      projectName: "DrawLeafDemo",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      description: "",
    },
    layers: [
      {
        id: "layer_ctrl",
        name: "Controller",
        order: 1,
        color: { background: "#dbeafe", border: "#2563eb", text: "#1e3a8a" },
      },
      {
        id: "layer_svc",
        name: "Service",
        order: 2,
        color: { background: "#dcfce7", border: "#16a34a", text: "#14532d" },
      },
      {
        id: "layer_repo",
        name: "Repository",
        order: 3,
        color: { background: "#fef9c3", border: "#ca8a04", text: "#713f12" },
      },
    ],
    entities: [],
    nodes: [],
    callEdges: [],
    crudEdges: [],
    annotations: [],
    layout: { positions: {} },
  };

  DL.hiddenLayerIds = new Set();
  DL.isDirty = false;
  DL.pendingSpawnPos = null;
  DL.currentViewMode = "graph";
  DL.matrixFilter = "all";

  DL.MAX_HISTORY = 40;
  DL.undoStack = [];
  DL.redoStack = [];

  DL.MAX_JUMP_HISTORY = 15;
  const jumpHistoryStore =
    DL.jumpCore && typeof DL.jumpCore.createJumpHistory === "function"
      ? DL.jumpCore.createJumpHistory(DL.MAX_JUMP_HISTORY)
      : null;
  DL.jumpHistory = jumpHistoryStore ? jumpHistoryStore.list() : [];
  DL.pushJumpHistory = function (snapshot) {
    if (!snapshot) return;
    if (jumpHistoryStore) {
      jumpHistoryStore.push(snapshot);
      DL.jumpHistory = jumpHistoryStore.list();
      return;
    }
    DL.jumpHistory.push(snapshot);
    if (DL.jumpHistory.length > DL.MAX_JUMP_HISTORY) DL.jumpHistory.shift();
  };
  DL.findPortalPeer = function (portal) {
    if (!portal || portal.kind !== "portal") return null;
    const list = DL.docData.annotations || [];
    if (portal.peerId) {
      const byPeer = list.find((a) => a.id === portal.peerId);
      if (byPeer) return byPeer;
    }
    if (portal.pairId) {
      const byPair = list.find(
        (a) => a.id !== portal.id && a.pairId === portal.pairId,
      );
      if (byPair) return byPair;
    }
    return null;
  };

  /**
   * エイリアス関連ヘルパー
   * 対象: docData.nodes / docData.entities のみ
   */
  DL.getAliasCollectionById = function (id, doc) {
    const target = doc || DL.docData;
    if (!id || !target) return null;
    if ((target.nodes || []).some((n) => n.id === id)) return "nodes";
    if ((target.entities || []).some((e) => e.id === id)) return "entities";
    return null;
  };

  DL.findElementById = function (id, doc) {
    const target = doc || DL.docData;
    if (!id || !target) return null;
    const n = (target.nodes || []).find((x) => x.id === id);
    if (n) return n;
    const e = (target.entities || []).find((x) => x.id === id);
    if (e) return e;
    return null;
  };

  DL.resolveAliasTargetId = function (id, doc) {
    const target = doc || DL.docData;
    if (!id || !target) return id;
    const visited = new Set();
    let curId = id;
    while (curId) {
      if (visited.has(curId)) {
        // 循環参照を検出した場合は最初の要素IDを返す
        return id;
      }
      visited.add(curId);
      const item = DL.findElementById(curId, target);
      if (!item || !item.aliasOf) return curId;
      const next = DL.findElementById(item.aliasOf, target);
      if (!next) return curId;
      curId = item.aliasOf;
    }
    return id;
  };

  DL.getAliasesOf = function (canonicalId, doc) {
    const target = doc || DL.docData;
    if (!canonicalId || !target) return [];
    const results = [];
    (target.nodes || []).forEach((n) => {
      if (n.aliasOf === canonicalId) results.push(n);
    });
    (target.entities || []).forEach((e) => {
      if (e.aliasOf === canonicalId) results.push(e);
    });
    return results;
  };

  DL.getAliasGroupIds = function (id, doc) {
    const target = doc || DL.docData;
    if (!id || !target) return new Set();
    const canonicalId = DL.resolveAliasTargetId(id, target);
    const group = new Set([canonicalId]);
    DL.getAliasesOf(canonicalId, target).forEach((a) => group.add(a.id));
    return group;
  };

  DL.normalizeAliases = function (doc) {
    const target = doc || DL.docData;
    if (!target) return target;
    const allItems = [
      ...(Array.isArray(target.nodes) ? target.nodes : []),
      ...(Array.isArray(target.entities) ? target.entities : []),
    ];
    const byId = new Map(allItems.map((item) => [item.id, item]));

    // 途中で aliasOf を削除すると後続要素の循環検出が崩れるため、先に全要素の正規化結果を計算してから反映する
    const resolvedAliasMap = new Map();
    allItems.forEach((item) => {
      if (!item.aliasOf) {
        resolvedAliasMap.set(item.id, null);
        return;
      }
      // 自己参照の除去
      if (item.aliasOf === item.id) {
        resolvedAliasMap.set(item.id, null);
        return;
      }
      // 存在しない参照先の除去
      if (!byId.has(item.aliasOf)) {
        resolvedAliasMap.set(item.id, null);
        return;
      }
      // 異種コレクション間の参照は禁止 (nodes <-> entities)
      const selfIsNode = (target.nodes || []).some((n) => n.id === item.id);
      const tgtIsNode = (target.nodes || []).some((n) => n.id === item.aliasOf);
      if (selfIsNode !== tgtIsNode) {
        resolvedAliasMap.set(item.id, null);
        return;
      }
      // 多段チェーンのフラット化 & 循環検出
      const visited = new Set([item.id]);
      let cur = item.aliasOf;
      let cycle = false;
      while (cur) {
        if (visited.has(cur)) {
          cycle = true;
          break;
        }
        visited.add(cur);
        const nextItem = byId.get(cur);
        if (!nextItem || !nextItem.aliasOf || !byId.has(nextItem.aliasOf)) {
          break;
        }
        cur = nextItem.aliasOf;
      }
      if (cycle || !cur || cur === item.id) {
        resolvedAliasMap.set(item.id, null);
      } else {
        resolvedAliasMap.set(item.id, cur);
      }
    });

    allItems.forEach((item) => {
      const resolved = resolvedAliasMap.get(item.id);
      if (resolved) {
        item.aliasOf = resolved;
      } else {
        delete item.aliasOf;
      }
    });
    return target;
  };

  DL.getEffectiveNodeData = function (node, doc) {
    if (!node) return null;
    const target = doc || DL.docData;
    if (!node.aliasOf) return node;
    const canonicalId = DL.resolveAliasTargetId(node.id, target);
    if (!canonicalId || canonicalId === node.id) return node;
    const canon = DL.findElementById(canonicalId, target);
    if (!canon || (canon.kind === "property") !== (node.kind === "property")) {
      return node;
    }
    return {
      ...node,
      container: canon.container,
      name: canon.name,
      parameters: Array.isArray(canon.parameters)
        ? [...canon.parameters]
        : undefined,
      propertyType: canon.propertyType,
      visibility: canon.visibility,
      description: canon.description,
    };
  };

  DL.getEffectiveEntityData = function (entity, doc) {
    if (!entity) return null;
    const target = doc || DL.docData;
    if (!entity.aliasOf) return entity;
    const canonicalId = DL.resolveAliasTargetId(entity.id, target);
    if (!canonicalId || canonicalId === entity.id) return entity;
    const canon = DL.findElementById(canonicalId, target);
    if (!canon) return entity;
    return {
      ...entity,
      name: canon.name,
      logicalName: canon.logicalName,
      columns: Array.isArray(canon.columns) ? [...canon.columns] : [],
      description: canon.description,
    };
  };

  function normalizeDupToken(value) {
    return String(value || "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  }

  function normalizeParamsSignature(paramsOrText) {
    const rawList = Array.isArray(paramsOrText)
      ? paramsOrText.map((p) =>
          typeof p === "string" ? p : `${p.name || ""}:${p.type || ""}`,
        )
      : String(paramsOrText || "").split(",");
    return rawList
      .map((s) => normalizeDupToken(s.replace(/\s*:\s*/g, ":")))
      .filter(Boolean)
      .join(",");
  }

  DL.findDuplicateMethodNode = function (
    container,
    name,
    paramsOrText,
    excludeId = null,
  ) {
    const targetContainer = normalizeDupToken(container);
    const targetName = normalizeDupToken(name);
    const targetParams = normalizeParamsSignature(paramsOrText);
    return (DL.docData.nodes || []).find((n) => {
      if (!n || n.kind === "property") return false;
      if (n.aliasOf) return false;
      if (excludeId && n.id === excludeId) return false;
      return (
        normalizeDupToken(n.container) === targetContainer &&
        normalizeDupToken(n.name) === targetName &&
        normalizeParamsSignature(n.parameters) === targetParams
      );
    });
  };

  DL.normalizeLoadedDocData = function (raw) {
    const safeRaw = raw && typeof raw === "object" ? raw : {};
    const defaultLayers = [
      {
        id: "layer_ctrl",
        name: "Controller",
        order: 1,
        color: { background: "#dbeafe", border: "#2563eb", text: "#1e3a8a" },
      },
    ];
    const layers =
      Array.isArray(safeRaw.layers) && safeRaw.layers.length > 0
        ? safeRaw.layers
        : defaultLayers;
    const validLayerIds = new Set(layers.map((l) => l.id));
    const fallbackLayerId = layers[0].id;

    const nodes = (Array.isArray(safeRaw.nodes) ? safeRaw.nodes : []).map(
      (n) => ({
        ...n,
        layer: validLayerIds.has(n.layer) ? n.layer : fallbackLayerId,
      }),
    );

    const rawLayout =
      safeRaw.layout && typeof safeRaw.layout === "object"
        ? safeRaw.layout
        : {};

    // 未知フィールドを失わないよう元オブジェクトを展開した上で主要配列・メタ情報のみ正規化する
    const normalized = {
      ...safeRaw,
      version: safeRaw.version || "1.0",
      meta: {
        ...(safeRaw.meta && typeof safeRaw.meta === "object"
          ? safeRaw.meta
          : {}),
        projectName: safeRaw.meta?.projectName || "Untitled",
        createdAt: safeRaw.meta?.createdAt || new Date().toISOString(),
        updatedAt: safeRaw.meta?.updatedAt || new Date().toISOString(),
        description: safeRaw.meta?.description || "",
      },
      layers,
      entities: Array.isArray(safeRaw.entities) ? safeRaw.entities : [],
      nodes,
      callEdges: Array.isArray(safeRaw.callEdges) ? safeRaw.callEdges : [],
      crudEdges: Array.isArray(safeRaw.crudEdges) ? safeRaw.crudEdges : [],
      annotations: Array.isArray(safeRaw.annotations)
        ? safeRaw.annotations
        : [],
      layout: {
        ...rawLayout,
        positions:
          rawLayout.positions && typeof rawLayout.positions === "object"
            ? rawLayout.positions
            : {},
      },
    };

    return DL.normalizeAliases(normalized);
  };

  DL.markDirty = function (dirty = true) {
    DL.isDirty = dirty;
    const dot = document.getElementById("dirty-dot");
    if (dot) dot.classList.toggle("visible", DL.isDirty);
  };

  DL.pushHistory = function () {
    if (typeof DL.syncAllPositions === "function") DL.syncAllPositions();
    DL.undoStack.push(JSON.stringify(DL.docData));
    if (DL.undoStack.length > DL.MAX_HISTORY) DL.undoStack.shift();
    DL.redoStack = [];
    DL.updateUndoRedoButtons();
    DL.markDirty(true);
  };

  DL.updateUndoRedoButtons = function () {
    const btnUndo = document.getElementById("btn-undo");
    const btnRedo = document.getElementById("btn-redo");
    if (btnUndo) btnUndo.disabled = DL.undoStack.length === 0;
    if (btnRedo) btnRedo.disabled = DL.redoStack.length === 0;
  };

  DL.performUndo = function () {
    if (DL.undoStack.length === 0) return;
    if (typeof DL.syncAllPositions === "function") DL.syncAllPositions();
    DL.redoStack.push(JSON.stringify(DL.docData));
    DL.docData = DL.normalizeAliases(JSON.parse(DL.undoStack.pop()));
    if (typeof DL.renderFromData === "function") DL.renderFromData(false);
    DL.updateUndoRedoButtons();
    DL.markDirty(true);
    DL.showToast("操作を元に戻しました");
  };

  DL.performRedo = function () {
    if (DL.redoStack.length === 0) return;
    if (typeof DL.syncAllPositions === "function") DL.syncAllPositions();
    DL.undoStack.push(JSON.stringify(DL.docData));
    DL.docData = DL.normalizeAliases(JSON.parse(DL.redoStack.pop()));
    if (typeof DL.renderFromData === "function") DL.renderFromData(false);
    DL.updateUndoRedoButtons();
    DL.markDirty(true);
    DL.showToast("操作をやり直しました");
  };

  /**
   * 統一トースト通知基盤
   * - 上部 (#toast-top): ユーザー操作を伴う通知・重要な通知
   * - 下部 (#toast-msg): 軽微な通知
   */
  const toastTimers = {
    top: null,
    bottom: null,
  };

  function ensureToastElement(placement) {
    const id = placement === "top" ? "toast-top" : "toast-msg";
    let el = document.getElementById(id);
    if (!el && placement === "top" && document.body) {
      el = document.createElement("div");
      el.id = "toast-top";
      el.className = "toast-msg toast-top";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      el.setAttribute("aria-hidden", "true");
      el.style.position = "fixed";
      el.style.top = "64px";
      el.style.left = "50%";
      el.style.transform = "translateX(-50%)";
      el.style.zIndex = "1200";
      el.style.display = "none";
      el.style.alignItems = "center";
      el.style.gap = "10px";
      el.style.padding = "10px 16px";
      el.style.borderRadius = "10px";
      el.style.background = "#0f172a";
      el.style.color = "#f8fafc";
      el.style.fontSize = "0.85rem";
      el.style.boxShadow = "0 10px 25px rgba(15, 23, 42, 0.25)";
      document.body.appendChild(el);
    }
    return el;
  }

  function setToastVisible(el, placement, visible) {
    if (!el) return;
    if (visible) {
      el.classList.add("show");
      el.setAttribute("aria-hidden", "false");
      if (placement === "top") {
        el.style.display = "flex";
      } else if (el.style.display === "none") {
        el.style.display = "";
      }
    } else {
      el.classList.remove("show");
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = "";
      if (placement === "top") {
        el.style.display = "none";
      }
    }
  }

  DL.hideToast = function (placement = "bottom") {
    const target = placement === "top" ? "top" : "bottom";
    clearTimeout(toastTimers[target]);
    toastTimers[target] = null;
    const el = document.getElementById(
      target === "top" ? "toast-top" : "toast-msg",
    );
    setToastVisible(el, target, false);
  };

  DL.showActionToast = function (msg, options = {}) {
    const placement = options.placement === "bottom" ? "bottom" : "top";
    const el = ensureToastElement(placement);
    if (!el) return null;

    clearTimeout(toastTimers[placement]);
    toastTimers[placement] = null;

    el.innerHTML = "";
    const textSpan = document.createElement("span");
    textSpan.className = "toast-text";
    textSpan.textContent = msg;
    el.appendChild(textSpan);

    const actions = Array.isArray(options.actions) ? options.actions : [];
    actions.forEach((act) => {
      const btn = document.createElement("button");
      btn.type = "button";
      if (act.id) btn.id = act.id;
      btn.className =
        "toast-action-btn" +
        (act.variant === "primary" ? " primary" : " secondary");
      btn.textContent = act.label;
      btn.style.background =
        act.variant === "primary" ? "#2563eb" : "rgba(255,255,255,0.14)";
      btn.style.color = "#ffffff";
      btn.style.border = "none";
      btn.style.borderRadius = "6px";
      btn.style.padding = "4px 10px";
      btn.style.fontSize = "0.8rem";
      btn.style.fontWeight = "600";
      btn.style.cursor = "pointer";
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (act.closeOnClick !== false) {
          DL.hideToast(placement);
        }
        if (typeof act.onClick === "function") {
          act.onClick(ev);
        }
      });
      el.appendChild(btn);
    });

    setToastVisible(el, placement, true);

    const persistent =
      typeof options.persistent === "boolean"
        ? options.persistent
        : actions.length > 0;
    if (!persistent) {
      const duration =
        typeof options.duration === "number" ? options.duration : 2400;
      toastTimers[placement] = setTimeout(() => {
        DL.hideToast(placement);
      }, duration);
    }
    return el;
  };

  DL.showToast = function (msg, options = {}) {
    const placement = options.placement === "top" ? "top" : "bottom";
    if (Array.isArray(options.actions) && options.actions.length > 0) {
      return DL.showActionToast(msg, { ...options, placement });
    }
    const el = ensureToastElement(placement);
    if (!el) return;
    clearTimeout(toastTimers[placement]);
    toastTimers[placement] = null;
    el.innerHTML = "";
    el.textContent = msg;
    setToastVisible(el, placement, true);
    if (!options.persistent) {
      const duration =
        typeof options.duration === "number" ? options.duration : 2400;
      toastTimers[placement] = setTimeout(() => {
        DL.hideToast(placement);
      }, duration);
    }
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
