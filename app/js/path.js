/**
 * 2点間パス探索 (有向BFS) & フォーカスモード統合・スライドパネル制御
 */
(function (DL) {
  "use strict";

  DL.pathState = {
    active: false,
    unreachable: false,
    startId: null,
    endId: null,
    nodeIds: [],
    edgeIds: [],
  };

  function getAllSelectableElements() {
    const items = [];
    (DL.docData.nodes || []).forEach((n) => {
      const prefix = n.kind === "property" ? "[Prop]" : "[Method]";
      const container = n.container ? `${n.container}.` : "";
      items.push({ id: n.id, label: `${prefix} ${container}${n.name}` });
    });
    (DL.docData.entities || []).forEach((e) => {
      items.push({ id: e.id, label: `[Table] ${e.name}` });
    });
    (DL.docData.annotations || []).forEach((a) => {
      const tag =
        a.kind === "portal"
          ? "[Portal]"
          : a.kind === "branch"
            ? "[Branch]"
            : a.kind === "callout"
              ? "[Callout]"
              : "[Note]";
      items.push({ id: a.id, label: `${tag} ${a.text || a.id}` });
    });
    return items;
  }

  function buildAdjacency() {
    const adj = new Map();
    const canon = (id) =>
      typeof DL.resolveAliasTargetId === "function"
        ? DL.resolveAliasTargetId(id)
        : id;
    const addEdge = (from, to, edgeId) => {
      const f = canon(from);
      const t = canon(to);
      if (!f || !t) return;
      if (!adj.has(f)) adj.set(f, []);
      adj.get(f).push({ to: t, edgeId });
    };

    (DL.docData.callEdges || []).forEach((e) =>
      addEdge(e.fromNodeId, e.toNodeId, e.id),
    );
    (DL.docData.crudEdges || []).forEach((e) =>
      addEdge(e.nodeId, e.entityId, e.id),
    );
    (DL.docData.annotations || []).forEach((a) => {
      if (a.kind === "callout" && a.attachedTo) {
        addEdge(a.id, a.attachedTo, `callout_link_${a.id}`);
      }
    });
    return adj;
  }

  DL.findShortestDirectedPath = function (startId, endId) {
    if (!startId || !endId) return null;
    const cStart =
      typeof DL.resolveAliasTargetId === "function"
        ? DL.resolveAliasTargetId(startId)
        : startId;
    const cEnd =
      typeof DL.resolveAliasTargetId === "function"
        ? DL.resolveAliasTargetId(endId)
        : endId;
    if (cStart === cEnd) {
      return { nodeIds: [cStart], edgeIds: [] };
    }
    startId = cStart;
    endId = cEnd;

    const adj = buildAdjacency();
    const queue = [startId];
    const visited = new Set([startId]);
    const prev = new Map();

    while (queue.length > 0) {
      const cur = queue.shift();
      const neighbors = adj.get(cur) || [];
      for (const { to, edgeId } of neighbors) {
        if (visited.has(to)) continue;
        visited.add(to);
        prev.set(to, { fromNodeId: cur, edgeId });
        if (to === endId) {
          const nodeIds = [endId];
          const edgeIds = [];
          let trace = endId;
          while (trace !== startId) {
            const step = prev.get(trace);
            if (!step) break;
            if (step.edgeId) edgeIds.push(step.edgeId);
            nodeIds.push(step.fromNodeId);
            trace = step.fromNodeId;
          }
          nodeIds.reverse();
          edgeIds.reverse();
          return { nodeIds, edgeIds };
        }
        queue.push(to);
      }
    }
    return null;
  };

  function getLabelMap() {
    return new Map(getAllSelectableElements().map((i) => [i.id, i.label]));
  }

  DL.renderPathPanel = function () {
    const body = document.getElementById("path-panel-body");
    if (!body) return;

    const items = getAllSelectableElements();
    const labelMap = getLabelMap();
    const optionsHtml =
      `<option value="">選択してください</option>` +
      items
        .map(
          (i) =>
            `<option value="${DL.escapeHtml(i.id)}">${DL.escapeHtml(i.label)}</option>`,
        )
        .join("");

    let statusHtml = "";
    if (!DL.pathState.startId || !DL.pathState.endId) {
      statusHtml = `<div class="path-status-box">始点と終点が揃うと有向BFSで最短経路を探索し、パスフォーカスモードに入ります。</div>`;
    } else if (DL.pathState.unreachable) {
      statusHtml = `<div class="path-status-box warn">有向経路が見つかりませんでした。始点・終点を変更して再試行できます。</div>`;
    } else if (DL.pathState.active) {
      const hops = DL.pathState.edgeIds.length;
      statusHtml = `<div class="path-status-box ok">最短 ${hops} ホップ（${DL.pathState.nodeIds.length} 要素）</div>`;
    } else {
      statusHtml = `<div class="path-status-box">「探索」を押してパスフォーカスモードを開始してください。</div>`;
    }

    let stepsHtml = "";
    if (
      DL.pathState.active &&
      !DL.pathState.unreachable &&
      Array.isArray(DL.pathState.nodeIds) &&
      DL.pathState.nodeIds.length > 0
    ) {
      stepsHtml = `
        <div class="info-group">
          <span class="info-label">経路ステップ（クリックで詳細へ）</span>
          <div class="path-steps-list">
            ${DL.pathState.nodeIds
              .map((id, idx) => {
                const label = labelMap.get(id) || id;
                const badge =
                  idx === 0
                    ? "START"
                    : idx === DL.pathState.nodeIds.length - 1
                      ? "END"
                      : `${idx}`;
                return `<button class="path-step-item" data-node-id="${DL.escapeHtml(id)}"><span class="path-step-idx">${DL.escapeHtml(badge)}</span><span>${DL.escapeHtml(label)}</span></button>`;
              })
              .join("")}
          </div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="info-group">
        <span class="info-label">始点 → 終点</span>
        <div class="path-row-2col">
          <select class="insp-select" id="path-start-select" aria-label="始点">${optionsHtml}</select>
          <button class="path-swap-btn" id="btn-path-swap" title="始点と終点を入れ替え">⇄</button>
          <select class="insp-select" id="path-end-select" aria-label="終点">${optionsHtml}</select>
        </div>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button class="btn btn-primary" id="btn-path-run" style="flex:1; justify-content:center;">探索</button>
        <button class="btn" id="btn-path-clear">解除</button>
        <button class="btn" id="btn-path-reset-endpoints" title="始点・終点と経路をクリア">クリア</button>
      </div>
      ${statusHtml}
      ${stepsHtml}
    `;

    const startSel = body.querySelector("#path-start-select");
    const endSel = body.querySelector("#path-end-select");
    if (startSel && DL.pathState.startId) startSel.value = DL.pathState.startId;
    if (endSel && DL.pathState.endId) endSel.value = DL.pathState.endId;

    if (startSel) {
      startSel.addEventListener("change", () => {
        DL.pathState.startId = startSel.value || null;
        if (DL.pathState.startId && DL.pathState.endId) {
          DL.runPathSearch({ fit: false });
        } else {
          DL.renderPathPanel();
        }
      });
    }
    if (endSel) {
      endSel.addEventListener("change", () => {
        DL.pathState.endId = endSel.value || null;
        if (DL.pathState.startId && DL.pathState.endId) {
          DL.runPathSearch({ fit: false });
        } else {
          DL.renderPathPanel();
        }
      });
    }

    const swapBtn = body.querySelector("#btn-path-swap");
    if (swapBtn) {
      swapBtn.addEventListener("click", () => {
        const tmp = DL.pathState.startId;
        DL.pathState.startId = DL.pathState.endId;
        DL.pathState.endId = tmp;
        if (DL.pathState.startId && DL.pathState.endId) {
          DL.runPathSearch({ fit: false });
        } else {
          DL.renderPathPanel();
        }
      });
    }

    const runBtn = body.querySelector("#btn-path-run");
    if (runBtn) {
      runBtn.addEventListener("click", () => DL.runPathSearch({ fit: true }));
    }

    const clearBtn = body.querySelector("#btn-path-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => DL.clearPathFocusMode());
    }

    const resetEndpointsBtn = body.querySelector("#btn-path-reset-endpoints");
    if (resetEndpointsBtn) {
      resetEndpointsBtn.addEventListener("click", () => {
        DL.resetPathEndpointsAndState();
        if (typeof DL.setFocusMode === "function") {
          DL.setFocusMode(false);
        }
        DL.renderPathPanel();
        if (typeof DL.syncInspectorButtons === "function") {
          DL.syncInspectorButtons();
        }
        DL.showToast("始点・終点をクリアしました");
      });
    }

    body.querySelectorAll(".path-step-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nodeId = btn.getAttribute("data-node-id");
        if (!nodeId) return;
        if (DL.visNodes.get(nodeId)) {
          DL.network.selectNodes([nodeId]);
          DL.network.focus(nodeId, {
            scale: Math.max(DL.network.getScale(), 1.0),
            animation: true,
          });
        }
        if (typeof DL.showNodeInspector === "function") {
          DL.showNodeInspector(nodeId);
        }
        if (typeof DL.setInspectorSlide === "function") {
          DL.setInspectorSlide("main");
        }
      });
    });

    if (typeof DL.syncInspectorCarouselHeight === "function") {
      DL.syncInspectorCarouselHeight();
    }
  };

  DL.openPathPanel = function () {
    DL.renderPathPanel();
    if (typeof DL.showInspectorContainer === "function") {
      DL.showInspectorContainer("🧭 2点間パス探索");
    }
    if (typeof DL.setInspectorSlide === "function") {
      DL.setInspectorSlide("path");
    }
  };

  DL.setPathEndpoint = function (role, id) {
    if (role === "start") DL.pathState.startId = id;
    if (role === "end") DL.pathState.endId = id;

    DL.openPathPanel();

    if (DL.pathState.startId && DL.pathState.endId) {
      DL.runPathSearch({ fit: true });
    } else {
      DL.showToast(
        role === "start"
          ? "始点を設定しました。終点を選択してください"
          : "終点を設定しました。始点を選択してください",
      );
    }
  };

  DL.runPathSearch = function (options = {}) {
    const startSel = document.getElementById("path-start-select");
    const endSel = document.getElementById("path-end-select");
    const startId = startSel ? startSel.value : DL.pathState.startId;
    const endId = endSel ? endSel.value : DL.pathState.endId;

    if (!startId || !endId) {
      DL.showToast("始点と終点の両方を選択してください");
      return false;
    }

    DL.pathState.startId = startId;
    DL.pathState.endId = endId;

    const result = DL.findShortestDirectedPath(startId, endId);
    if (!result) {
      DL.pathState.active = true;
      DL.pathState.unreachable = true;
      DL.pathState.nodeIds = [];
      DL.pathState.edgeIds = [];
      if (typeof DL.activatePathFocusMode === "function") {
        DL.activatePathFocusMode(DL.pathState);
      }
      DL.openPathPanel();
      DL.showToast("有向経路が見つかりませんでした（パスフォーカス維持）");
      return false;
    }

    DL.pathState.active = true;
    DL.pathState.unreachable = false;
    DL.pathState.nodeIds = result.nodeIds;
    DL.pathState.edgeIds = result.edgeIds;

    if (typeof DL.activatePathFocusMode === "function") {
      DL.activatePathFocusMode(DL.pathState);
    }
    if (options.fit !== false && DL.network && result.nodeIds.length > 0) {
      DL.network.fit({ nodes: result.nodeIds, animation: true });
    }
    DL.openPathPanel();
    DL.showToast(`最短経路を検出しました（${result.edgeIds.length} ホップ）`);
    return true;
  };

  DL.resetPathEndpointsAndState = function () {
    DL.pathState.active = false;
    DL.pathState.unreachable = false;
    DL.pathState.startId = null;
    DL.pathState.endId = null;
    DL.pathState.nodeIds = [];
    DL.pathState.edgeIds = [];
  };

  DL.clearPathFocusMode = function () {
    DL.resetPathEndpointsAndState();
    if (typeof DL.setFocusMode === "function") {
      DL.setFocusMode(false);
    }
    DL.hideInspector();
  };

  DL.reapplyPathHighlight = function () {
    if (
      !DL.focusModeActive ||
      DL.focusSubMode !== "path" ||
      !DL.pathState.startId ||
      !DL.pathState.endId
    ) {
      return false;
    }
    const result = DL.findShortestDirectedPath(
      DL.pathState.startId,
      DL.pathState.endId,
    );
    if (!result) {
      DL.pathState.active = true;
      DL.pathState.unreachable = true;
      DL.pathState.nodeIds = [];
      DL.pathState.edgeIds = [];
    } else {
      DL.pathState.active = true;
      DL.pathState.unreachable = false;
      DL.pathState.nodeIds = result.nodeIds;
      DL.pathState.edgeIds = result.edgeIds;
    }
    if (typeof DL.updateGraphHighlighting === "function") {
      DL.updateGraphHighlighting(DL.pathState);
    }
    DL.renderPathPanel();
    return true;
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
