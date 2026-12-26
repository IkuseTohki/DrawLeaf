/**
 * メインコントローラ: 自動整列・ズーム・ネットワークイベント・右クリックメニュー・ショートカット・自動保存・起動
 */
(function (DL) {
  "use strict";

  const AUTOSAVE_KEY = "drawleaf_autosave_draft_v1";
  let autosaveTimer = null;

  DL.saveDraftToLocalStorage = function () {
    try {
      DL.syncAllPositions();
      const payload = {
        savedAt: new Date().toISOString(),
        docData: DL.docData,
      };
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
    } catch (e) {
      if (e && e.name === "QuotaExceededError") {
        DL.showToast("自動保存の容量上限を超えました（JSON保存を推奨）", {
          placement: "top",
          duration: 5000,
        });
      }
    }
  };

  DL.scheduleAutosave = function () {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      DL.saveDraftToLocalStorage();
    }, 500);
  };

  DL.clearAutosaveDraft = function () {
    try {
      if (autosaveTimer) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      localStorage.removeItem(AUTOSAVE_KEY);
    } catch (e) {}
  };

  const AUTOSAVE_BACKUP_KEY = "drawleaf_autosave_draft_corrupt_v1";
  let pendingCorruptDraftToast = false;

  function ensureDocDataShape(doc) {
    const safe = doc && typeof doc === "object" ? doc : {};
    safe.layers = Array.isArray(safe.layers) ? safe.layers : [];
    safe.entities = Array.isArray(safe.entities) ? safe.entities : [];
    safe.nodes = Array.isArray(safe.nodes) ? safe.nodes : [];
    safe.callEdges = Array.isArray(safe.callEdges) ? safe.callEdges : [];
    safe.crudEdges = Array.isArray(safe.crudEdges) ? safe.crudEdges : [];
    safe.annotations = Array.isArray(safe.annotations) ? safe.annotations : [];
    safe.layout =
      safe.layout && typeof safe.layout === "object" ? safe.layout : {};
    safe.layout.positions =
      safe.layout.positions && typeof safe.layout.positions === "object"
        ? safe.layout.positions
        : {};
    return safe;
  }

  function backupAndClearCorruptDraft(raw) {
    try {
      if (raw) {
        localStorage.setItem(
          AUTOSAVE_BACKUP_KEY,
          JSON.stringify({ backedUpAt: new Date().toISOString(), raw }),
        );
      }
      localStorage.removeItem(AUTOSAVE_KEY);
    } catch (e) {}
    pendingCorruptDraftToast = true;
  }

  DL.restoreAutosaveDraft = function () {
    let raw = null;
    try {
      raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const doc = parsed && parsed.docData ? parsed.docData : parsed;
      if (!doc || typeof doc !== "object" || !Array.isArray(doc.nodes)) {
        backupAndClearCorruptDraft(raw);
        return null;
      }
      const normalized =
        typeof DL.normalizeLoadedDocData === "function"
          ? DL.normalizeLoadedDocData(doc)
          : doc;
      DL.docData = ensureDocDataShape(normalized);
      return parsed.savedAt || new Date().toISOString();
    } catch (e) {
      backupAndClearCorruptDraft(raw);
      return null;
    }
  };

  if (typeof DL.pushHistory === "function") {
    const origPushHistory = DL.pushHistory;
    DL.pushHistory = function (...args) {
      const res = origPushHistory.apply(this, args);
      DL.scheduleAutosave();
      return res;
    };
  }

  if (typeof DL.markDirty === "function") {
    const origMarkDirty = DL.markDirty;
    DL.markDirty = function (dirty, ...args) {
      const res = origMarkDirty.apply(this, [dirty, ...args]);
      if (dirty) {
        DL.scheduleAutosave();
      }
      return res;
    };
  }

  document.getElementById("btn-undo").addEventListener("click", () => {
    DL.performUndo();
    DL.scheduleAutosave();
  });
  document.getElementById("btn-redo").addEventListener("click", () => {
    DL.performRedo();
    DL.scheduleAutosave();
  });

  const btnFocusMode = document.getElementById("btn-focus-mode");
  if (btnFocusMode) {
    btnFocusMode.addEventListener("click", () => {
      if (DL.currentSearchQuery) return;
      DL.toggleFocusMode();
    });
  }

  window.addEventListener("beforeunload", () => {
    DL.saveDraftToLocalStorage();
  });

  DL.network.on("selectNode", (params) => {
    if (
      typeof DL.isFocusingSearchResult === "function" &&
      DL.isFocusingSearchResult()
    ) {
      return;
    }
    if (
      DL.focusModeActive &&
      DL.focusSubMode === "neighborhood" &&
      params.nodes.length === 1 &&
      typeof DL.refreshFocusModeSelection === "function"
    ) {
      DL.refreshFocusModeSelection();
    }
    if (params.nodes.length > 1) DL.showMultiNodeInspector(params.nodes);
    else if (params.nodes.length === 1) DL.showNodeInspector(params.nodes[0]);
  });

  DL.network.on("selectEdge", (params) => {
    if (params.edges.length > 0 && params.nodes.length === 0)
      DL.showEdgeInspector(params.edges[0]);
  });

  DL.network.on("doubleClick", (params) => {
    if (params.nodes.length === 1 && params.edges.length === 0) {
      const ann = (DL.docData.annotations || []).find(
        (a) => a.id === params.nodes[0] && a.kind === "portal",
      );
      if (ann) {
        const peer =
          typeof DL.findPortalPeer === "function"
            ? DL.findPortalPeer(ann)
            : null;
        const destId = peer ? peer.id : ann.peerId || ann.targetId;
        if (destId) {
          DL.jumpToElement(destId, {
            sourceId: ann.id,
            toastMessage: "ペア側へジャンプしました",
          });
          return;
        }
      }
    }
    if (params.edges.length === 1 && params.nodes.length === 0)
      DL.openCrudEditorById(params.edges[0]);
  });

  DL.network.on("deselectNode", (params) => {
    if (
      DL.focusModeActive &&
      DL.focusSubMode === "neighborhood" &&
      params.nodes.length === 0 &&
      typeof DL.setFocusMode === "function"
    ) {
      DL.setFocusMode(false);
    }
    if (params.nodes.length > 1) DL.showMultiNodeInspector(params.nodes);
    else if (params.nodes.length === 1) DL.showNodeInspector(params.nodes[0]);
    else if (DL.currentSearchQuery) DL.renderSearchResultsCard();
    else if (
      DL.focusModeActive &&
      DL.focusSubMode === "path" &&
      typeof DL.openPathPanel === "function"
    ) {
      DL.openPathPanel();
    } else DL.hideInspector();
  });

  DL.network.on("deselectEdge", () => {
    if (DL.network.getSelectedNodes().length === 0) {
      if (DL.currentSearchQuery) DL.renderSearchResultsCard();
      else if (
        DL.focusModeActive &&
        DL.focusSubMode === "path" &&
        typeof DL.openPathPanel === "function"
      ) {
        DL.openPathPanel();
      } else DL.hideInspector();
    }
  });

  const btnAutoLayout = document.getElementById("btn-auto-layout");
  let isAutoLayoutRunning = false;
  btnAutoLayout.addEventListener("click", () => {
    if (isAutoLayoutRunning) return;
    isAutoLayoutRunning = true;
    DL.pushHistory();

    btnAutoLayout.classList.add("active-toggle");

    DL.network.setOptions({
      layout: {
        hierarchical: {
          enabled: true,
          direction: "UD",
          sortMethod: "directed",
          levelSeparation: 130,
          nodeSpacing: 190,
        },
      },
    });

    setTimeout(() => {
      DL.syncAllPositions();
      const posUpdates = Object.entries(DL.docData.layout.positions)
        .map(([id, pos]) => ({
          id,
          x: pos.x,
          y: pos.y,
        }))
        .filter((p) => DL.visNodes.get(p.id));

      DL.network.setOptions({ layout: { hierarchical: { enabled: false } } });
      DL.network.setOptions({
        physics: { enabled: false },
        edges: { smooth: { type: "cubicBezier", forceDirection: "none" } },
      });
      if (posUpdates.length > 0) DL.visNodes.update(posUpdates);

      btnAutoLayout.classList.remove("active-toggle");
      isAutoLayoutRunning = false;
      DL.scheduleAutosave();
      DL.showToast("階層レイアウトを適用しました（自由配置モード）");
    }, 450);
  });

  document
    .getElementById("btn-zoom-in")
    .addEventListener("click", () =>
      DL.network.moveTo({ scale: DL.network.getScale() * 1.2 }),
    );
  document
    .getElementById("btn-zoom-out")
    .addEventListener("click", () =>
      DL.network.moveTo({ scale: DL.network.getScale() * 0.8 }),
    );
  document
    .getElementById("btn-zoom-fit")
    .addEventListener("click", () => DL.network.fit({ animation: true }));

  let dragStartSnapshot = null;
  DL.network.on("dragStart", (params) => {
    if (params.nodes.length > 0) {
      DL.syncAllPositions();
      dragStartSnapshot = JSON.stringify(DL.docData);
    }
  });
  DL.network.on("dragEnd", (params) => {
    if (params.nodes.length > 0) {
      params.nodes.forEach((id) => {
        const pos = DL.network.getPosition(id);
        if (pos)
          DL.docData.layout.positions[id] = {
            x: Math.round(pos.x),
            y: Math.round(pos.y),
          };
      });
      if (dragStartSnapshot) {
        DL.undoStack.push(dragStartSnapshot);
        if (DL.undoStack.length > DL.MAX_HISTORY) DL.undoStack.shift();
        DL.redoStack = [];
        DL.updateUndoRedoButtons();
        DL.markDirty(true);
        dragStartSnapshot = null;
      }
    }
  });

  DL.syncAllPositions = function () {
    [
      ...DL.docData.nodes,
      ...DL.docData.entities,
      ...(DL.docData.annotations || []),
    ].forEach((item) => {
      try {
        const pos = DL.network.getPosition(item.id);
        if (pos && !isNaN(pos.x)) {
          DL.docData.layout.positions[item.id] = {
            x: Math.round(pos.x),
            y: Math.round(pos.y),
          };
        }
      } catch (e) {}
    });
  };

  function getHiddenReasonForNode(targetId) {
    const node = (DL.docData.nodes || []).find((n) => n.id === targetId);
    const visItem =
      DL.visNodes && typeof DL.visNodes.get === "function"
        ? DL.visNodes.get(targetId)
        : null;
    const hiddenByVis = Boolean(visItem && visItem.hidden);
    if (DL.jumpCore && typeof DL.jumpCore.evaluateHiddenReason === "function") {
      return DL.jumpCore.evaluateHiddenReason({
        item: node || null,
        kind: node ? "node" : null,
        hiddenLayerIds: DL.hiddenLayerIds,
        isVisHidden: hiddenByVis,
      });
    }
    const hiddenByLayer = Boolean(
      node &&
      node.layer &&
      DL.hiddenLayerIds &&
      DL.hiddenLayerIds.has(node.layer),
    );
    if (!hiddenByLayer && !hiddenByVis) return null;
    return { hiddenByLayer, hiddenByVis, layerId: node ? node.layer : null };
  }

  function revealHiddenNodeOnly(targetId, reason) {
    if (reason && reason.hiddenByLayer && reason.layerId && DL.hiddenLayerIds) {
      DL.hiddenLayerIds.delete(reason.layerId);
      if (typeof DL.renderLayerDrawer === "function") {
        DL.renderLayerDrawer();
      }
    }
    if (DL.visNodes && typeof DL.visNodes.update === "function") {
      DL.visNodes.update({ id: targetId, hidden: false });
    }
    if (DL.network && typeof DL.network.redraw === "function") {
      DL.network.redraw();
    }
  }

  function promptRevealAndJump(targetId, reason, options) {
    const label = reason.hiddenByLayer ? "レイヤー非表示" : "非表示状態";
    const msg = `ジャンプ先は${label}です。非表示を解除して移動しますか？`;

    const confirmAndJump = () => {
      DL.pendingRevealJump = null;
      revealHiddenNodeOnly(targetId, reason);
      return DL.jumpToElement(targetId, {
        ...options,
        _skipHiddenPrompt: true,
      });
    };

    const cancelJump = () => {
      DL.pendingRevealJump = null;
    };

    DL.pendingRevealJump = {
      targetId,
      reason,
      options: { ...options, _skipHiddenPrompt: true },
      confirmAndJump,
      cancelJump,
    };

    DL.showActionToast(msg, {
      placement: "top",
      persistent: true,
      actions: [
        {
          id: "toast-reveal-jump-btn",
          label: "解除して移動",
          variant: "primary",
          onClick: confirmAndJump,
        },
        {
          id: "toast-reveal-cancel-btn",
          label: "キャンセル",
          variant: "secondary",
          onClick: cancelJump,
        },
      ],
    });
    return false;
  }

  DL.promptHiddenElementJump = promptRevealAndJump;

  function resolveDefaultJumpMessage(targetId, options) {
    const info =
      DL.jumpCore && typeof DL.jumpCore.classifyTarget === "function"
        ? DL.jumpCore.classifyTarget(targetId, DL.docData)
        : null;
    if (
      DL.jumpCore &&
      typeof DL.jumpCore.resolveDefaultJumpMessage === "function"
    ) {
      return DL.jumpCore.resolveDefaultJumpMessage(info, options);
    }
    if (typeof options.toastMessage === "string") return options.toastMessage;
    if (options.jumpKind === "portal") return "ペア側へジャンプしました";
    if (options.jumpKind === "alias") return "元要素へジャンプしました";
    if (info && info.isEdge) return "エッジへジャンプしました";
    return "要素へジャンプしました";
  }

  DL.jumpToElement = function (targetId, options = {}) {
    if (!targetId) return false;
    const visItem =
      DL.visNodes && typeof DL.visNodes.get === "function"
        ? DL.visNodes.get(targetId)
        : null;
    const plan =
      DL.jumpCore && typeof DL.jumpCore.planJump === "function"
        ? DL.jumpCore.planJump({
            targetId,
            versionId: options.versionId || null,
            currentVersionId: options.currentVersionId || null,
            catalog: DL.docData,
            hiddenLayerIds: DL.hiddenLayerIds,
            isVisHidden: Boolean(visItem && visItem.hidden),
            skipHiddenPrompt: Boolean(options._skipHiddenPrompt),
            resolveCanonicalId: options.resolveCanonical
              ? DL.resolveAliasTargetId
              : null,
          })
        : null;

    const info = plan
      ? { exists: plan.status !== "not_found", isEdge: Boolean(plan.isEdge) }
      : null;
    if (plan ? plan.status === "not_found" : !info) {
      if (!options.silentToast) {
        DL.showToast("ジャンプ先の要素が見つかりません");
      }
      return false;
    }

    if (plan && plan.status === "hidden_prompt") {
      return promptRevealAndJump(plan.targetId, plan.reason, options);
    }

    const resolvedTargetId = plan ? plan.targetId : targetId;
    const isEdge = Boolean(plan && plan.isEdge);

    try {
      const viewPos = DL.network.getViewPosition();
      const scale = DL.network.getScale();
      const selectedNodes = DL.network.getSelectedNodes();
      if (typeof DL.pushJumpHistory === "function") {
        DL.pushJumpHistory({
          x: viewPos.x,
          y: viewPos.y,
          scale,
          selectedNodes,
          sourceId: options.sourceId || null,
        });
      }
    } catch (e) {}

    const shouldOpenInspector = options.openInspector !== false;

    if (isEdge) {
      if (DL.visEdges && DL.visEdges.get(resolvedTargetId)) {
        DL.network.selectEdges([resolvedTargetId]);
      }
      if (shouldOpenInspector && typeof DL.showEdgeInspector === "function") {
        DL.showEdgeInspector(resolvedTargetId);
      }
    } else {
      if (DL.visNodes && DL.visNodes.get(resolvedTargetId)) {
        DL.network.selectNodes([resolvedTargetId]);
        DL.network.focus(resolvedTargetId, {
          scale: Math.max(DL.network.getScale(), 1.0),
          animation: true,
        });
      }
      if (shouldOpenInspector && typeof DL.showNodeInspector === "function") {
        DL.showNodeInspector(resolvedTargetId);
      }
    }

    const placement = options.toastPlacement === "top" ? "top" : "bottom";
    if (options.silentToast) {
      if (typeof DL.hideToast === "function") {
        DL.hideToast(placement);
      }
    } else {
      const msg = resolveDefaultJumpMessage(resolvedTargetId, options);
      if (msg) {
        DL.showToast(msg, { placement });
      }
    }
    return true;
  };

  DL.syncLayerVisibilityState = function (extraHiddenNodeIds = null) {
    if (!DL.visNodes || typeof DL.visNodes.update !== "function") return;
    const hiddenLayers = DL.hiddenLayerIds || new Set();
    const extraHidden = extraHiddenNodeIds || new Set();
    const updates = [];

    (DL.docData.nodes || []).forEach((node) => {
      const shouldHide =
        hiddenLayers.has(node.layer) || extraHidden.has(node.id);
      const cur =
        typeof DL.visNodes.get === "function" ? DL.visNodes.get(node.id) : null;
      if (cur && cur.hidden !== shouldHide) {
        updates.push({ id: node.id, hidden: shouldHide });
      }
    });

    if (updates.length > 0) {
      DL.visNodes.update(updates);
    }
    if (DL.network && typeof DL.network.redraw === "function") {
      DL.network.redraw();
    }
  };

  DL.renderFromData = function (fitView = true) {
    DL.visNodes.clear();
    DL.visEdges.clear();
    DL.hideInspector();
    DL.syncHeaderProjectName();
    DL.renderLayerDrawer();
    DL.updateLayerSelects();

    DL.docData.nodes.forEach((node) =>
      DL.visNodes.add(
        DL.createVisNodeConfig(node, DL.docData.layout?.positions?.[node.id]),
      ),
    );
    DL.docData.entities.forEach((ent) =>
      DL.visNodes.add(
        DL.createVisEntityConfig(ent, DL.docData.layout?.positions?.[ent.id]),
      ),
    );
    (DL.docData.annotations || []).forEach((ann) => {
      DL.visNodes.add(
        DL.createVisAnnotationConfig(
          ann,
          DL.docData.layout?.positions?.[ann.id],
        ),
      );
      if (ann.kind === "callout" && ann.attachedTo)
        DL.visEdges.add(DL.createCalloutLinkEdgeConfig(ann));
    });
    (DL.docData.callEdges || []).forEach((e) =>
      DL.visEdges.add(DL.createVisCallEdgeConfig(e)),
    );
    (DL.docData.crudEdges || []).forEach((e) =>
      DL.visEdges.add(DL.createVisCrudEdgeConfig(e)),
    );

    if (DL.currentSearchQuery && typeof DL.performSearch === "function") {
      DL.performSearch(DL.currentSearchQuery);
    } else if (
      DL.focusModeActive &&
      DL.focusSubMode === "path" &&
      typeof DL.reapplyPathHighlight === "function"
    ) {
      DL.reapplyPathHighlight();
    } else if (
      DL.focusModeActive &&
      typeof DL.updateGraphHighlighting === "function"
    ) {
      DL.updateGraphHighlighting();
    }
    if (DL.currentViewMode === "matrix") DL.renderMatrixTable();
    if (fitView) setTimeout(() => DL.network.fit({ animation: true }), 80);
  };

  const contextMenu = document.getElementById("context-menu");
  DL.graphContainer.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const rect = DL.graphContainer.getBoundingClientRect();
    const domPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const canvasPos = DL.network.DOMtoCanvas(domPos);
    const hitNodeId = DL.network.getNodeAt(domPos);
    const hitEdgeId = hitNodeId ? null : DL.network.getEdgeAt(domPos);

    contextMenu.innerHTML = "";
    if (hitNodeId) {
      DL.network.selectNodes([hitNodeId]);
      DL.showNodeInspector(hitNodeId);

      const hitNode = (DL.docData.nodes || []).find((n) => n.id === hitNodeId);
      const hitEnt = (DL.docData.entities || []).find(
        (e) => e.id === hitNodeId,
      );
      const hitAliasTarget =
        (hitNode && hitNode.aliasOf) || (hitEnt && hitEnt.aliasOf) || null;
      const hitPortal = (DL.docData.annotations || []).find(
        (a) => a.id === hitNodeId && a.kind === "portal",
      );

      if (hitPortal) {
        addCtxItem("🔗 ここから接続", () => DL.toggleEdgeMode(true));
        const peer =
          typeof DL.findPortalPeer === "function"
            ? DL.findPortalPeer(hitPortal)
            : null;
        const destId = peer ? peer.id : hitPortal.peerId || hitPortal.targetId;
        if (destId) {
          addCtxSep();
          addCtxItem("🌀 ペア側へジャンプ", () =>
            DL.jumpToElement(destId, {
              sourceId: hitPortal.id,
              jumpKind: "portal",
            }),
          );
        }
        addCtxSep();
        addCtxItem("🗑 削除 (Del)", () => DL.deleteSelectedElements(), true);
      } else {
        addCtxItem("🔗 ここから接続", () => DL.toggleEdgeMode(true));
        if (!DL.currentSearchQuery && typeof DL.setFocusMode === "function") {
          const isCurrentFocus =
            DL.focusModeActive &&
            DL.focusSubMode === "neighborhood" &&
            DL.focusCenterNodeId === hitNodeId;
          addCtxItem(
            isCurrentFocus
              ? "🎯 フォーカスモード解除"
              : "🎯 このノードにフォーカス",
            () => DL.setFocusMode(!isCurrentFocus, hitNodeId),
          );
        }
        if (typeof DL.setPathEndpoint === "function") {
          addCtxItem("🚩 パスの始点に設定", () =>
            DL.setPathEndpoint("start", hitNodeId),
          );
          addCtxItem("🏁 パスの終点に設定", () =>
            DL.setPathEndpoint("end", hitNodeId),
          );
        }

        if (hitAliasTarget) {
          const canonicalId =
            typeof DL.resolveAliasTargetId === "function"
              ? DL.resolveAliasTargetId(hitNodeId)
              : hitAliasTarget;
          addCtxSep();
          addCtxItem("↗ 元要素へジャンプ", () =>
            DL.jumpToElement(canonicalId, {
              sourceId: hitNodeId,
              jumpKind: "alias",
            }),
          );
        }

        if (!hitAliasTarget) {
          addCtxSep();
          addCtxItem("📋 ノードを複製", () => duplicateNode(hitNodeId));
          if (hitNode || hitEnt) {
            addCtxItem("↪ この要素のエイリアスを作成", () =>
              createAliasNode(hitNodeId),
            );
          }
        }

        addCtxSep();
        addCtxItem("🗑 削除 (Del)", () => DL.deleteSelectedElements(), true);
      }
    } else if (hitEdgeId) {
      DL.network.selectEdges([hitEdgeId]);
      DL.showEdgeInspector(hitEdgeId);
      if (DL.docData.crudEdges.some((c) => c.id === hitEdgeId)) {
        addCtxItem("⚙ CRUD / 操作設定を編集", () =>
          DL.openCrudEditorById(hitEdgeId),
        );
        addCtxSep();
      }
      addCtxItem(
        "🗑 エッジを削除 (Del)",
        () => DL.deleteSelectedElements(),
        true,
      );
    } else {
      addCtxItem("＋ ここにメソッドを追加", () => {
        DL.pendingSpawnPos = {
          x: Math.round(canvasPos.x),
          y: Math.round(canvasPos.y),
        };
        DL.openMethodModal();
      });
      addCtxItem("＋ ここにプロパティを追加", () => {
        DL.pendingSpawnPos = {
          x: Math.round(canvasPos.x),
          y: Math.round(canvasPos.y),
        };
        DL.openPropertyModal();
      });
      addCtxItem("＋ ここにテーブルを追加", () => {
        DL.pendingSpawnPos = {
          x: Math.round(canvasPos.x),
          y: Math.round(canvasPos.y),
        };
        DL.openTableModal();
      });
      addCtxItem("📝 ここにメモを追加", () => {
        DL.pendingSpawnPos = {
          x: Math.round(canvasPos.x),
          y: Math.round(canvasPos.y),
        };
        DL.openAnnotationModal("note");
      });

      addCtxSep();
      addCtxItem("📐 自動階層整列", () => btnAutoLayout.click());
      addCtxItem("⊡ 全体を画面に収める", () =>
        DL.network.fit({ animation: true }),
      );
    }

    contextMenu.style.left = `${Math.min(e.clientX, window.innerWidth - 220)}px`;
    contextMenu.style.top = `${Math.min(e.clientY, window.innerHeight - 220)}px`;
    contextMenu.classList.add("open");
  });

  function addCtxItem(label, onClick, isDanger = false) {
    const btn = document.createElement("button");
    btn.className = "ctx-item" + (isDanger ? " danger" : "");
    btn.textContent = label;
    btn.addEventListener("click", () => {
      contextMenu.classList.remove("open");
      onClick();
    });
    contextMenu.appendChild(btn);
  }
  function addCtxSep() {
    const sep = document.createElement("div");
    sep.className = "ctx-sep";
    contextMenu.appendChild(sep);
  }
  document.addEventListener("click", () =>
    contextMenu.classList.remove("open"),
  );

  function createAliasNode(sourceId) {
    const srcNode = (DL.docData.nodes || []).find((n) => n.id === sourceId);
    const srcEnt = (DL.docData.entities || []).find((e) => e.id === sourceId);
    if (!srcNode && !srcEnt) return;
    const canonicalId =
      typeof DL.resolveAliasTargetId === "function"
        ? DL.resolveAliasTargetId(sourceId)
        : sourceId;
    const srcPos = DL.docData.layout.positions[sourceId] || { x: 0, y: 0 };
    const newPos = { x: srcPos.x + 50, y: srcPos.y + 50 };

    DL.pushHistory();
    if (srcNode) {
      const clone = structuredClone(srcNode);
      clone.id = DL.generateId("node");
      clone.aliasOf = canonicalId;
      DL.docData.nodes.push(clone);
      DL.docData.layout.positions[clone.id] = newPos;
      DL.visNodes.add(DL.createVisNodeConfig(clone, newPos));
    } else if (srcEnt) {
      const clone = structuredClone(srcEnt);
      clone.id = DL.generateId("ent");
      clone.aliasOf = canonicalId;
      DL.docData.entities.push(clone);
      DL.docData.layout.positions[clone.id] = newPos;
      DL.visNodes.add(DL.createVisEntityConfig(clone, newPos));
    }
    if (typeof DL.normalizeAliases === "function") {
      DL.normalizeAliases(DL.docData);
    }
    DL.showToast("エイリアスを作成しました");
  }

  function duplicateNode(sourceId) {
    const srcNode = DL.docData.nodes.find((n) => n.id === sourceId);
    const srcEnt = DL.docData.entities.find((e) => e.id === sourceId);
    const srcAnn = DL.docData.annotations.find((a) => a.id === sourceId);
    if (
      (srcNode && srcNode.aliasOf) ||
      (srcEnt && srcEnt.aliasOf) ||
      (srcAnn && srcAnn.kind === "portal")
    ) {
      return;
    }
    const srcPos = DL.docData.layout.positions[sourceId] || { x: 0, y: 0 };
    const newPos = { x: srcPos.x + 40, y: srcPos.y + 40 };

    DL.pushHistory();
    if (srcNode) {
      const clone = structuredClone(srcNode);
      clone.id = DL.generateId("node");
      clone.name = `${clone.name}_copy`;
      DL.docData.nodes.push(clone);
      DL.docData.layout.positions[clone.id] = newPos;
      DL.visNodes.add(DL.createVisNodeConfig(clone, newPos));
    } else if (srcEnt) {
      const clone = structuredClone(srcEnt);
      clone.id = DL.generateId("ent");
      clone.name = `${clone.name}_copy`;
      DL.docData.entities.push(clone);
      DL.docData.layout.positions[clone.id] = newPos;
      DL.visNodes.add(DL.createVisEntityConfig(clone, newPos));
    } else if (srcAnn) {
      const clone = structuredClone(srcAnn);
      clone.id = DL.generateId(clone.kind);
      DL.docData.annotations.push(clone);
      DL.docData.layout.positions[clone.id] = newPos;
      DL.visNodes.add(DL.createVisAnnotationConfig(clone, newPos));
      if (clone.kind === "callout" && clone.attachedTo)
        DL.visEdges.add(DL.createCalloutLinkEdgeConfig(clone));
    }
    DL.showToast("ノードを複製しました");
  }

  DL.deleteSelectedElements = function () {
    const selectedNodes = [...DL.network.getSelectedNodes()];
    const selectedEdges = [...DL.network.getSelectedEdges()];
    if (selectedNodes.length === 0 && selectedEdges.length === 0) return;

    const portalIdsToConfirm = new Set();
    selectedNodes.forEach((id) => {
      const ann = (DL.docData.annotations || []).find(
        (a) => a.id === id && a.kind === "portal",
      );
      if (ann) {
        portalIdsToConfirm.add(ann.id);
        const peer =
          typeof DL.findPortalPeer === "function"
            ? DL.findPortalPeer(ann)
            : null;
        if (peer) portalIdsToConfirm.add(peer.id);
      }
    });
    if (portalIdsToConfirm.size > 0) {
      const ok = confirm(
        `選択中のポータルとリンクしているペア（計 ${portalIdsToConfirm.size} 件）および関連エッジを両方削除しますか？`,
      );
      if (!ok) return;
      portalIdsToConfirm.forEach((pid) => {
        if (!selectedNodes.includes(pid)) selectedNodes.push(pid);
      });
    }

    const aliasIdsToCascade = new Set();
    if (typeof DL.getAliasesOf === "function") {
      selectedNodes.forEach((id) => {
        DL.getAliasesOf(id).forEach((aliasItem) => {
          if (!selectedNodes.includes(aliasItem.id)) {
            aliasIdsToCascade.add(aliasItem.id);
          }
        });
      });
    }
    if (aliasIdsToCascade.size > 0) {
      const okAlias = confirm(
        `選択中の要素には ${aliasIdsToCascade.size} 件のエイリアスが紐づいています。\nエイリアスおよび関連エッジも一緒に削除（カスケード削除）しますか？`,
      );
      if (!okAlias) return;
      aliasIdsToCascade.forEach((aid) => selectedNodes.push(aid));
    }

    DL.pushHistory();
    const edgeIdsToRemove = new Set();

    selectedNodes.forEach((nodeId) => {
      DL.docData.nodes = DL.docData.nodes.filter((n) => n.id !== nodeId);
      DL.docData.entities = DL.docData.entities.filter((e) => e.id !== nodeId);
      DL.docData.annotations = DL.docData.annotations.filter(
        (a) => a.id !== nodeId,
      );
      delete DL.docData.layout.positions[nodeId];

      DL.docData.annotations.forEach((ann) => {
        if (ann.attachedTo === nodeId) {
          delete ann.attachedTo;
          edgeIdsToRemove.add(`callout_link_${ann.id}`);
        }
      });
      edgeIdsToRemove.add(`callout_link_${nodeId}`);

      DL.docData.callEdges.forEach((c) => {
        if (c.fromNodeId === nodeId || c.toNodeId === nodeId) {
          edgeIdsToRemove.add(c.id);
        }
      });
      DL.docData.callEdges = DL.docData.callEdges.filter(
        (c) => c.fromNodeId !== nodeId && c.toNodeId !== nodeId,
      );

      DL.docData.crudEdges.forEach((c) => {
        if (c.nodeId === nodeId || c.entityId === nodeId) {
          edgeIdsToRemove.add(c.id);
        }
      });
      DL.docData.crudEdges = DL.docData.crudEdges.filter(
        (c) => c.nodeId !== nodeId && c.entityId !== nodeId,
      );

      DL.visNodes.remove(nodeId);
    });

    selectedEdges.forEach((edgeId) => {
      if (String(edgeId).startsWith("callout_link_")) {
        const annId = String(edgeId).replace("callout_link_", "");
        const ann = DL.docData.annotations.find((a) => a.id === annId);
        if (ann) delete ann.attachedTo;
      }
      DL.docData.callEdges = DL.docData.callEdges.filter(
        (c) => c.id !== edgeId,
      );
      DL.docData.crudEdges = DL.docData.crudEdges.filter(
        (c) => c.id !== edgeId,
      );
      edgeIdsToRemove.add(edgeId);
    });

    const existingEdgeIds = Array.from(edgeIdsToRemove).filter((id) =>
      DL.visEdges.get(id),
    );
    if (existingEdgeIds.length > 0) {
      DL.visEdges.remove(existingEdgeIds);
    }

    if (
      DL.focusModeActive &&
      DL.focusSubMode === "neighborhood" &&
      typeof DL.refreshFocusModeSelection === "function"
    ) {
      DL.refreshFocusModeSelection();
    }

    DL.hideInspector();
    DL.renderLayerDrawer();
    DL.showToast("選択要素を削除しました");
  };

  const searchInput = document.getElementById("search-input");
  const btnOptCase = document.getElementById("btn-opt-case");
  const btnOptRegex = document.getElementById("btn-opt-regex");
  const exportDropdown = document.getElementById("export-dropdown");

  window.addEventListener("keydown", (e) => {
    const activeEl = document.activeElement;
    const isInput =
      activeEl &&
      (activeEl.tagName === "INPUT" ||
        activeEl.tagName === "TEXTAREA" ||
        activeEl.tagName === "SELECT");

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      document.getElementById("btn-save-json").click();
      return;
    }
    if (e.altKey && e.key.toLowerCase() === "c") {
      e.preventDefault();
      btnOptCase.click();
      return;
    }
    if (e.altKey && e.key.toLowerCase() === "r") {
      e.preventDefault();
      btnOptRegex.click();
      return;
    }

    if (e.key === "Escape") {
      const hasActiveSearch = Boolean(
        DL.currentSearchQuery || (searchInput && searchInput.value.trim()),
      );
      if (hasActiveSearch && typeof DL.clearSearch === "function") {
        DL.clearSearch();
        if (document.activeElement === searchInput) {
          searchInput.blur();
          return;
        }
      }
      if (typeof DL.closeCrudModals === "function") {
        DL.closeCrudModals(true);
      }
      document
        .querySelectorAll(".modal-backdrop.active")
        .forEach((m) => m.classList.remove("active"));
      DL.pendingSpawnPos = null;
      contextMenu.classList.remove("open");
      exportDropdown.classList.remove("open");
      if (DL.isEdgeMode) DL.toggleEdgeMode(false);
      if (DL.focusModeActive && typeof DL.setFocusMode === "function") {
        DL.setFocusMode(false);
      }
      DL.network.unselectAll();
      DL.hideInspector();
      return;
    }

    if (isInput) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) {
        DL.performRedo();
        DL.scheduleAutosave();
      } else {
        DL.performUndo();
        DL.scheduleAutosave();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      DL.performRedo();
      DL.scheduleAutosave();
      return;
    }

    const key = e.key.toLowerCase();
    if (key === "m") {
      e.preventDefault();
      DL.openMethodModal();
    } else if (key === "p") {
      e.preventDefault();
      DL.openPropertyModal();
    } else if (key === "t") {
      e.preventDefault();
      DL.openTableModal();
    } else if (key === "n") {
      e.preventDefault();
      DL.openAnnotationModal("note");
    } else if (key === "e") {
      e.preventDefault();
      DL.toggleEdgeMode();
    } else if (key === "delete" || key === "backspace") {
      e.preventDefault();
      DL.deleteSelectedElements();
    }
  });

  function refreshAnnotationsAfterFontsReady() {
    if (!DL.docData || !Array.isArray(DL.docData.annotations)) return;
    const updates = DL.docData.annotations
      .filter((ann) => ann.kind !== "branch" && DL.visNodes.get(ann.id))
      .map((ann) =>
        DL.createVisAnnotationConfig(
          ann,
          DL.docData.layout?.positions?.[ann.id],
        ),
      );
    if (updates.length > 0) {
      DL.visNodes.update(updates);
    }
    if (DL.network && typeof DL.network.redraw === "function") {
      DL.network.redraw();
    }
  }

  const restoredAt = DL.restoreAutosaveDraft();
  DL.renderFromData(false);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      refreshAnnotationsAfterFontsReady();
    });
  }

  if (restoredAt) {
    const parsedDate = new Date(restoredAt);
    const timeLabel = Number.isNaN(parsedDate.getTime())
      ? ""
      : parsedDate.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
    DL.showToast(
      timeLabel
        ? `前回の作業内容（${timeLabel} 自動保存）を復元しました`
        : "前回の作業内容を復元しました",
    );
  } else if (pendingCorruptDraftToast) {
    pendingCorruptDraftToast = false;
    DL.showToast(
      "自動保存データの復元に失敗したため退避し、初期状態で開始しました",
      { placement: "top", duration: 5000 },
    );
  }
})((window.DrawLeaf = window.DrawLeaf || {}));
