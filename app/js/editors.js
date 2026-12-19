/**
 * ノード / テーブル / 付属アイテム作成 & エッジ接続 & CRUDモーダル編集
 */
(function (DL) {
  "use strict";

  DL.getNextPosition = function () {
    if (DL.pendingSpawnPos) {
      const p = DL.pendingSpawnPos;
      DL.pendingSpawnPos = null;
      return p;
    }
    try {
      const center = DL.network.getViewPosition();
      if (center && !isNaN(center.x)) {
        return {
          x: Math.round(center.x + (Math.random() * 80 - 40)),
          y: Math.round(center.y + (Math.random() * 80 - 40)),
        };
      }
    } catch (e) {}
    return { x: 0, y: 0 };
  };

  function notifyValidationError(message, focusEl) {
    DL.showToast(message);
    if (focusEl && typeof focusEl.focus === "function") {
      setTimeout(() => focusEl.focus(), 20);
    }
    return false;
  }

  function normalizeParamItems(rawParams) {
    if (!rawParams) return [];
    const list = Array.isArray(rawParams)
      ? rawParams.map((p) =>
          typeof p === "string"
            ? p
            : [p.name, p.type].filter(Boolean).join(": "),
        )
      : String(rawParams).split(",");
    return list
      .map((s) => String(s).trim().replace(/\s+/g, " "))
      .filter(Boolean);
  }

  function buildMethodSignature(containerName, methodName, rawParams) {
    const c = String(containerName || "").trim();
    const m = String(methodName || "").trim();
    const params = normalizeParamItems(rawParams).join(",");
    return `${c}::${m}::(${params})`;
  }

  function findDuplicateMethodNode(
    containerName,
    methodName,
    rawParams,
    excludeNodeId = null,
  ) {
    const targetSig = buildMethodSignature(
      containerName,
      methodName,
      rawParams,
    );
    return (DL.docData.nodes || []).find((n) => {
      if (n.kind === "property") return false;
      if (excludeNodeId && n.id === excludeNodeId) return false;
      const existingSig = buildMethodSignature(
        n.container,
        n.name,
        n.parameters,
      );
      return existingSig === targetSig;
    });
  }

  function focusExistingNodeWithToast(existingNode, labelText) {
    modalMethod.classList.remove("active");
    DL.pendingSpawnPos = null;
    if (DL.visNodes.get(existingNode.id)) {
      DL.visNodes.update({ id: existingNode.id, hidden: false });
      DL.network.selectNodes([existingNode.id]);
      DL.network.focus(existingNode.id, { scale: 1.0, animation: true });
    }
    if (typeof DL.showNodeInspector === "function") {
      DL.showNodeInspector(existingNode.id);
    }
    DL.showToast(`同じ${labelText}がすでに存在するため選択しました`);
  }

  function openModalWithFocus(modalEl, focusElId) {
    if (typeof DL.updateLayerSelects === "function") {
      DL.updateLayerSelects();
    }
    modalEl.classList.add("active");
    if (focusElId) {
      setTimeout(() => {
        const el = document.getElementById(focusElId);
        if (el) el.focus();
      }, 40);
    }
  }

  function closeSpawnModal(modalEl) {
    DL.pendingSpawnPos = null;
    modalEl.classList.remove("active");
  }

  // メソッド作成
  const modalMethod = document.getElementById("modal-method");
  DL.openMethodModal = function () {
    openModalWithFocus(modalMethod, "method-name");
  };
  document
    .getElementById("btn-dock-method")
    .addEventListener("click", DL.openMethodModal);
  document
    .getElementById("btn-cancel-method")
    .addEventListener("click", () => closeSpawnModal(modalMethod));
  document.getElementById("btn-submit-method").addEventListener("click", () => {
    const containerEl = document.getElementById("method-container");
    const methodNameEl = document.getElementById("method-name");
    const paramsEl = document.getElementById("method-params");
    const containerName = containerEl.value.trim();
    const methodName = methodNameEl.value.trim();
    const rawParams = paramsEl.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .join(", ");
    const layerId = document.getElementById("method-layer").value;

    containerEl.value = containerName;
    methodNameEl.value = methodName;
    paramsEl.value = rawParams;

    if (!containerName) {
      return notifyValidationError("クラス名を入力してください", containerEl);
    }
    if (!methodName) {
      return notifyValidationError(
        "メソッド名を入力してください",
        methodNameEl,
      );
    }

    const duplicate = findDuplicateMethodNode(
      containerName,
      methodName,
      rawParams,
    );
    if (duplicate) {
      focusExistingNodeWithToast(duplicate, "メソッド");
      return;
    }

    DL.pushHistory();

    const nodeId = DL.generateId("node");
    const parameters = DL.parseParametersInput(rawParams);
    const newNode = {
      id: nodeId,
      name: methodName,
      container: containerName,
      layer: layerId,
      kind: "method",
    };
    if (parameters.length > 0) newNode.parameters = parameters;

    DL.docData.nodes.push(newNode);
    const pos = DL.getNextPosition();
    DL.docData.layout.positions[nodeId] = pos;
    DL.visNodes.add(DL.createVisNodeConfig(newNode, pos));

    modalMethod.classList.remove("active");
    document.getElementById("method-params").value = "";
    DL.renderLayerDrawer();
    DL.network.focus(nodeId, { scale: 1.0, animation: true });
    DL.showToast(`メソッド「${methodName}」を追加しました`);
  });

  // プロパティ作成
  const modalProperty = document.getElementById("modal-property");
  DL.openPropertyModal = function () {
    openModalWithFocus(modalProperty, "property-name");
  };
  document
    .getElementById("btn-dock-property")
    .addEventListener("click", DL.openPropertyModal);
  document
    .getElementById("btn-cancel-property")
    .addEventListener("click", () => closeSpawnModal(modalProperty));
  document
    .getElementById("btn-submit-property")
    .addEventListener("click", () => {
      const containerEl = document.getElementById("property-container");
      const propertyNameEl = document.getElementById("property-name");
      const propertyTypeEl = document.getElementById("property-type");
      const containerName = containerEl.value.trim();
      const propertyName = propertyNameEl.value.trim();
      const propertyType = propertyTypeEl.value.trim();
      const visibility = document.getElementById("property-visibility").value;
      const layerId = document.getElementById("property-layer").value;

      containerEl.value = containerName;
      propertyNameEl.value = propertyName;
      propertyTypeEl.value = propertyType;

      if (!containerName) {
        return notifyValidationError("クラス名を入力してください", containerEl);
      }
      if (!propertyName) {
        return notifyValidationError(
          "フィールド名を入力してください",
          propertyNameEl,
        );
      }
      DL.pushHistory();

      const nodeId = DL.generateId("node");
      const newNode = {
        id: nodeId,
        name: propertyName,
        container: containerName,
        layer: layerId,
        kind: "property",
        propertyType,
        visibility,
      };
      DL.docData.nodes.push(newNode);
      const pos = DL.getNextPosition();
      DL.docData.layout.positions[nodeId] = pos;
      DL.visNodes.add(DL.createVisNodeConfig(newNode, pos));

      modalProperty.classList.remove("active");
      DL.renderLayerDrawer();
      DL.network.focus(nodeId, { scale: 1.0, animation: true });
      DL.showToast(`プロパティ「${propertyName}」を追加しました`);
    });

  // テーブル作成
  const modalTable = document.getElementById("modal-table");
  DL.openTableModal = function () {
    openModalWithFocus(modalTable, "table-name");
  };
  document
    .getElementById("btn-dock-table")
    .addEventListener("click", DL.openTableModal);
  document
    .getElementById("btn-cancel-table")
    .addEventListener("click", () => closeSpawnModal(modalTable));
  document.getElementById("btn-submit-table").addEventListener("click", () => {
    const name = document.getElementById("table-name").value.trim();
    const logical = document.getElementById("table-logical").value.trim();
    const rawCols = document
      .getElementById("table-columns")
      .value.trim()
      .split("\n");

    if (!name)
      return notifyValidationError(
        "テーブル名を入力してください",
        document.getElementById("table-name"),
      );
    DL.pushHistory();

    const entityId = DL.generateId("ent");
    const columns = rawCols
      .map((c) => c.trim())
      .filter(Boolean)
      .map((colName) => ({
        id: colName,
        name: colName,
        logicalName: colName,
      }));
    const newEntity = { id: entityId, name, logicalName: logical, columns };
    DL.docData.entities.push(newEntity);

    const pos = DL.getNextPosition();
    DL.docData.layout.positions[entityId] = pos;
    DL.visNodes.add(DL.createVisEntityConfig(newEntity, pos));

    modalTable.classList.remove("active");
    DL.network.focus(entityId, { scale: 1.0, animation: true });
    DL.showToast(`テーブル「${name}」を追加しました`);
  });

  // 付属アイテム作成
  const modalAnnotation = document.getElementById("modal-annotation");
  DL.openAnnotationModal = function (kind) {
    document.getElementById("annotation-kind").value = kind;
    const titleEl = document.getElementById("annotation-modal-title");
    const labelEl = document.getElementById("annotation-text-label");
    const textEl = document.getElementById("annotation-text");
    const targetGroup = document.getElementById("annotation-target-group");
    const targetSelect = document.getElementById("annotation-target");

    textEl.value = "";
    if (kind === "portal") {
      titleEl.textContent = "🌀 双方向ポータルペアの追加 (2つ作成)";
      labelEl.textContent = "ペア名称 / ラベル (任意)";
      textEl.placeholder = "例: 決済フロー連携";
      targetGroup.style.display = "none";
    } else if (kind === "callout") {
      titleEl.textContent = "💬 吹き出し (Callout) の追加";
      labelEl.textContent = "吹き出しコメント";
      textEl.placeholder = "例: トランザクション境界に注意";
      targetGroup.style.display = "flex";
      targetSelect.innerHTML = `<option value="">(なし - 単独配置)</option>`;
      DL.docData.nodes.forEach((n) => {
        const opt = document.createElement("option");
        opt.value = n.id;
        opt.textContent = `[${n.kind === "property" ? "Prop" : "Method"}] ${n.container ? n.container + "." : ""}${n.name}`;
        targetSelect.appendChild(opt);
      });
      DL.docData.entities.forEach((e) => {
        const opt = document.createElement("option");
        opt.value = e.id;
        opt.textContent = `[Table] ${e.name}`;
        targetSelect.appendChild(opt);
      });
      const selected = DL.network.getSelectedNodes();
      if (
        selected.length > 0 &&
        targetSelect.querySelector(`option[value="${CSS.escape(selected[0])}"]`)
      ) {
        targetSelect.value = selected[0];
      }
    } else if (kind === "branch") {
      titleEl.textContent = "◇ 分岐記号 (Condition) の追加";
      labelEl.textContent = "分岐条件式";
      textEl.placeholder = "例: user.isActive == true";
      targetGroup.style.display = "none";
    } else {
      titleEl.textContent = "📝 メモ (Note) の追加";
      labelEl.textContent = "メモ内容";
      textEl.placeholder = "設計メモやTODOを入力...";
      targetGroup.style.display = "none";
    }
    modalAnnotation.classList.add("active");
    setTimeout(() => textEl.focus(), 40);
  };

  document
    .getElementById("btn-dock-note")
    .addEventListener("click", () => DL.openAnnotationModal("note"));
  document
    .getElementById("btn-dock-callout")
    .addEventListener("click", () => DL.openAnnotationModal("callout"));
  document
    .getElementById("btn-dock-branch")
    .addEventListener("click", () => DL.openAnnotationModal("branch"));
  document
    .getElementById("btn-dock-portal")
    .addEventListener("click", () => DL.openAnnotationModal("portal"));
  document
    .getElementById("btn-cancel-annotation")
    .addEventListener("click", () => closeSpawnModal(modalAnnotation));

  document
    .getElementById("btn-submit-annotation")
    .addEventListener("click", () => {
      const kind = document.getElementById("annotation-kind").value;
      const text = document.getElementById("annotation-text").value.trim();
      const attachedTo =
        kind === "callout"
          ? document.getElementById("annotation-target").value
          : "";

      if (kind !== "portal" && !text)
        return notifyValidationError(
          "内容を入力してください",
          document.getElementById("annotation-text"),
        );
      DL.pushHistory();
      if (kind === "portal") {
        const pairId = DL.generateId("pair");
        const idA = DL.generateId("portal");
        const idB = DL.generateId("portal");
        const base = text || "Portal";
        const portalA = {
          id: idA,
          kind: "portal",
          text: `${base} (A)`,
          pairId,
          peerId: idB,
          targetId: idB,
        };
        const portalB = {
          id: idB,
          kind: "portal",
          text: `${base} (B)`,
          pairId,
          peerId: idA,
          targetId: idA,
        };
        DL.docData.annotations.push(portalA, portalB);
        const posA = DL.getNextPosition();
        const posB = { x: posA.x + 260, y: posA.y };
        DL.docData.layout.positions[idA] = posA;
        DL.docData.layout.positions[idB] = posB;
        DL.visNodes.add(DL.createVisAnnotationConfig(portalA, posA));
        DL.visNodes.add(DL.createVisAnnotationConfig(portalB, posB));
        modalAnnotation.classList.remove("active");
        DL.network.selectNodes([idA, idB]);
        DL.network.focus(idA, { scale: 1.0, animation: true });
        DL.showToast("双方向ポータルペア（2つ）を作成しました");
        return;
      }

      const annId = DL.generateId(kind);
      const newAnn = { id: annId, kind, text };
      if (attachedTo) newAnn.attachedTo = attachedTo;

      DL.docData.annotations.push(newAnn);
      let pos = DL.getNextPosition();
      if (attachedTo && DL.docData.layout.positions[attachedTo]) {
        const tp = DL.docData.layout.positions[attachedTo];
        pos = { x: tp.x + 170, y: tp.y - 70 };
      }
      DL.docData.layout.positions[annId] = pos;
      DL.visNodes.add(DL.createVisAnnotationConfig(newAnn, pos));
      if (attachedTo) DL.visEdges.add(DL.createCalloutLinkEdgeConfig(newAnn));

      modalAnnotation.classList.remove("active");
      DL.network.focus(annId, { scale: 1.0, animation: true });
      DL.showToast("付属アイテムを追加しました");
    });

  // ========================================================
  // エッジ接続モード (連続接続) & CRUDモーダル
  // ========================================================
  DL.isEdgeMode = false;
  const btnEdgeMode = document.getElementById("btn-edge-mode");

  DL.toggleEdgeMode = function (forceState) {
    DL.isEdgeMode =
      typeof forceState === "boolean" ? forceState : !DL.isEdgeMode;
    btnEdgeMode.classList.toggle("edge-active", DL.isEdgeMode);
    if (DL.isEdgeMode) {
      btnEdgeMode.textContent = "🛑 接続終了";
      DL.network.addEdgeMode();
      DL.showToast("接続元ノードから接続先ノードへドラッグしてください");
    } else {
      btnEdgeMode.textContent = "🔗 接続";
      DL.network.disableEditMode();
    }
  };
  btnEdgeMode.addEventListener("click", () => DL.toggleEdgeMode());

  let pendingEdgeCallback = null;
  let pendingEdgeData = null;
  let editingCrudEdge = null;

  function continueEdgeModeIfActive() {
    if (DL.isEdgeMode) {
      setTimeout(() => {
        if (DL.isEdgeMode) DL.network.addEdgeMode();
      }, 0);
    }
  }

  function cancelPendingEdgeIfNeeded() {
    if (pendingEdgeCallback) {
      const cb = pendingEdgeCallback;
      pendingEdgeCallback = null;
      pendingEdgeData = null;
      cb(null);
      continueEdgeModeIfActive();
    }
    editingCrudEdge = null;
  }

  DL.closeCrudModals = function (shouldCancelPending = true) {
    const wasOpen =
      modalCrud.classList.contains("active") ||
      modalPropCrud.classList.contains("active");
    modalCrud.classList.remove("active");
    modalPropCrud.classList.remove("active");
    if (shouldCancelPending && wasOpen) {
      cancelPendingEdgeIfNeeded();
    } else {
      editingCrudEdge = null;
      pendingEdgeCallback = null;
      pendingEdgeData = null;
    }
  };

  function persistCrudEdge({
    targetType,
    actions,
    toastMessage,
    visConfigBuilder,
    openInspector = false,
  }) {
    DL.pushHistory();
    if (editingCrudEdge) {
      editingCrudEdge.actions = actions;
      DL.visEdges.update(visConfigBuilder(editingCrudEdge));
      if (openInspector && typeof DL.showEdgeInspector === "function") {
        DL.showEdgeInspector(editingCrudEdge.id);
      }
      DL.showToast(toastMessage);
      DL.closeCrudModals(false);
      return;
    }

    const newEdge = {
      id: DL.generateId("crud"),
      nodeId: pendingEdgeData.from.id,
      entityId: pendingEdgeData.to.id,
      targetType,
      actions,
    };
    DL.docData.crudEdges.push(newEdge);
    const cb = pendingEdgeCallback;
    DL.closeCrudModals(false);
    if (cb) {
      cb(visConfigBuilder(newEdge));
      continueEdgeModeIfActive();
    }
    DL.showToast(toastMessage);
  }

  function formatMemberName(member) {
    return `${member.container ? member.container + "." : ""}${member.name}`;
  }

  DL.handleEdgeConnection = function (edgeData, callback) {
    const fromNode = DL.docData.nodes.find((n) => n.id === edgeData.from);
    const fromBranch = DL.docData.annotations.find(
      (a) => a.id === edgeData.from && a.kind === "branch",
    );
    const fromPortal = DL.docData.annotations.find(
      (a) => a.id === edgeData.from && a.kind === "portal",
    );
    const toNode = DL.docData.nodes.find((n) => n.id === edgeData.to);
    const toBranch = DL.docData.annotations.find(
      (a) => a.id === edgeData.to && a.kind === "branch",
    );
    const toPortal = DL.docData.annotations.find(
      (a) => a.id === edgeData.to && a.kind === "portal",
    );
    const toEntity = DL.docData.entities.find((e) => e.id === edgeData.to);

    if (!fromNode && !fromBranch && !fromPortal) {
      DL.showToast("エッジの始点はメソッドまたは分岐記号にしてください");
      callback(null);
      continueEdgeModeIfActive();
      return;
    }

    if (fromNode && toNode && toNode.kind === "property") {
      editingCrudEdge = null;
      pendingEdgeData = { from: fromNode, to: toNode };
      pendingEdgeCallback = callback;
      openPropCrudModal(fromNode, toNode, null);
      return;
    }

    if ((toNode && toNode.kind !== "property") || toBranch || toPortal) {
      DL.pushHistory();
      const fromId = (fromNode || fromBranch || fromPortal).id;
      const toId = (toNode || toBranch || toPortal).id;
      const newEdge = {
        id: DL.generateId("call"),
        fromNodeId: fromId,
        toNodeId: toId,
        callType: "sync",
      };
      DL.docData.callEdges.push(newEdge);
      callback(DL.createVisCallEdgeConfig(newEdge));
      continueEdgeModeIfActive();
      DL.showToast("呼び出しエッジを接続しました");
      return;
    }

    if (fromNode && toEntity) {
      editingCrudEdge = null;
      pendingEdgeData = { from: fromNode, to: toEntity };
      pendingEdgeCallback = callback;
      openCrudModal(fromNode, toEntity, null);
      return;
    }

    DL.showToast("不正な接続先です");
    callback(null);
    continueEdgeModeIfActive();
  };

  const modalPropCrud = document.getElementById("modal-prop-crud");
  function openPropCrudModal(fromMethod, toProp, existingEdge) {
    editingCrudEdge = existingEdge;
    document.getElementById("prop-crud-modal-title").textContent = existingEdge
      ? "プロパティアクセスの編集"
      : "プロパティアクセスの設定";
    document.getElementById("prop-crud-modal-method").textContent =
      formatMemberName(fromMethod);
    document.getElementById("prop-crud-modal-property").textContent =
      formatMemberName(toProp);

    if (existingEdge) {
      const ops = new Set(existingEdge.actions.map((a) => a.type));
      document.getElementById("prop-op-r").checked = ops.has("READ");
      document.getElementById("prop-op-u").checked = ops.has("UPDATE");
    } else {
      document.getElementById("prop-op-r").checked = true;
      document.getElementById("prop-op-u").checked = false;
    }
    modalPropCrud.classList.add("active");
  }

  document
    .getElementById("btn-cancel-prop-crud")
    .addEventListener("click", () => DL.closeCrudModals(true));

  document
    .getElementById("btn-submit-prop-crud")
    .addEventListener("click", () => {
      const ops = [];
      if (document.getElementById("prop-op-r").checked) ops.push("READ");
      if (document.getElementById("prop-op-u").checked) ops.push("UPDATE");
      if (ops.length === 0) {
        return notifyValidationError(
          "参照または更新を1つ以上選択してください",
          document.getElementById("prop-op-r"),
        );
      }

      persistCrudEdge({
        targetType: "property",
        actions: ops.map((op) => ({ type: op })),
        toastMessage: editingCrudEdge
          ? "プロパティアクセスを更新しました"
          : "プロパティアクセスを設定しました",
        visConfigBuilder: DL.createVisCrudEdgeConfig,
        openInspector: Boolean(editingCrudEdge),
      });
    });

  const modalCrud = document.getElementById("modal-crud");
  function openCrudModal(methodNode, entity, existingEdge) {
    editingCrudEdge = existingEdge;
    document.getElementById("crud-modal-title").textContent = existingEdge
      ? "CRUD関連付けの編集"
      : "CRUD関連付けの設定";
    document.getElementById("crud-modal-method").textContent =
      formatMemberName(methodNode);
    document.getElementById("crud-modal-table").textContent = entity.name;

    const colsContainer = document.getElementById("crud-columns-list");
    colsContainer.innerHTML = "";

    const existingOps = existingEdge
      ? new Set(existingEdge.actions.map((a) => a.type))
      : new Set(["READ", "UPDATE"]);
    const existingCols = existingEdge
      ? new Set(existingEdge.actions.flatMap((a) => a.columns || []))
      : null;
    const existingCond = existingEdge
      ? existingEdge.actions.map((a) => a.condition).find(Boolean) || ""
      : "";

    document.getElementById("crud-op-c").checked = existingOps.has("CREATE");
    document.getElementById("crud-op-r").checked = existingOps.has("READ");
    document.getElementById("crud-op-u").checked = existingOps.has("UPDATE");
    document.getElementById("crud-op-d").checked = existingOps.has("DELETE");
    document.getElementById("crud-condition").value = existingCond;

    (entity.columns || []).forEach((col) => {
      const label = document.createElement("label");
      label.className = "checkbox-item";
      const checked = existingCols ? existingCols.has(col.id) : true;
      label.innerHTML = `<input type="checkbox" value="${DL.escapeHtml(col.id)}" ${checked ? "checked" : ""}> ${DL.escapeHtml(col.name)}`;
      colsContainer.appendChild(label);
    });

    modalCrud.classList.add("active");
  }

  document
    .getElementById("btn-cancel-crud")
    .addEventListener("click", () => DL.closeCrudModals(true));

  document.getElementById("btn-submit-crud").addEventListener("click", () => {
    const ops = [];
    if (document.getElementById("crud-op-c").checked) ops.push("CREATE");
    if (document.getElementById("crud-op-r").checked) ops.push("READ");
    if (document.getElementById("crud-op-u").checked) ops.push("UPDATE");
    if (document.getElementById("crud-op-d").checked) ops.push("DELETE");
    if (ops.length === 0) {
      return notifyValidationError(
        "CRUD操作（C/R/U/D）を1つ以上選択してください",
        document.getElementById("crud-op-c"),
      );
    }

    const selectedCols = Array.from(
      document.querySelectorAll("#crud-columns-list input:checked"),
    ).map((cb) => cb.value);
    const condition = document.getElementById("crud-condition").value.trim();
    const actions = ops.map((op) => ({
      type: op,
      columns: selectedCols,
      condition,
    }));

    persistCrudEdge({
      targetType: "entity",
      actions,
      toastMessage: editingCrudEdge
        ? "CRUD設定を更新しました"
        : "CRUD関連付けを保存しました",
      visConfigBuilder: DL.createVisCrudEdgeConfig,
      openInspector: Boolean(editingCrudEdge),
    });
  });

  DL.openCrudEditorById = function (edgeId) {
    const crudEdge = DL.docData.crudEdges.find((c) => c.id === edgeId);
    if (!crudEdge) return;
    const fromMethod = DL.docData.nodes.find((n) => n.id === crudEdge.nodeId);
    if (!fromMethod) return;
    const propNode = DL.docData.nodes.find(
      (n) => n.id === crudEdge.entityId && n.kind === "property",
    );
    if (propNode) {
      openPropCrudModal(fromMethod, propNode, crudEdge);
      return;
    }
    const ent = DL.docData.entities.find((e) => e.id === crudEdge.entityId);
    if (ent) {
      openCrudModal(fromMethod, ent, crudEdge);
    }
  };
  DL.findDuplicateMethodNode = findDuplicateMethodNode;
  DL.buildMethodSignature = buildMethodSignature;
})((window.DrawLeaf = window.DrawLeaf || {}));
