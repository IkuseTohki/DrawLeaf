/**
 * 状態管理・定数・履歴 (Undo/Redo)・共通ユーティリティ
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

  DL.jumpHistory = [];
  DL.MAX_JUMP_HISTORY = 15;
  DL.pushJumpHistory = function (snapshot) {
    if (!snapshot) return;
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
    DL.docData = JSON.parse(DL.undoStack.pop());
    if (typeof DL.renderFromData === "function") DL.renderFromData(false);
    DL.updateUndoRedoButtons();
    DL.markDirty(true);
    DL.showToast("操作を元に戻しました");
  };

  DL.performRedo = function () {
    if (DL.redoStack.length === 0) return;
    if (typeof DL.syncAllPositions === "function") DL.syncAllPositions();
    DL.undoStack.push(JSON.stringify(DL.docData));
    DL.docData = JSON.parse(DL.redoStack.pop());
    if (typeof DL.renderFromData === "function") DL.renderFromData(false);
    DL.updateUndoRedoButtons();
    DL.markDirty(true);
    DL.showToast("操作をやり直しました");
  };

  let toastTimer = null;
  DL.showToast = function (msg) {
    const el = document.getElementById("toast-msg");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
