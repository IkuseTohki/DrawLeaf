/**
 * プロジェクト設定 & レイヤー管理 (表示フィルタドロワー / 定義管理モーダル)
 */
(function (DL) {
  "use strict";

  DL.syncHeaderProjectName = function () {
    document.getElementById("header-project-name").textContent =
      DL.docData.meta.projectName || "Untitled";
  };

  const modalProject = document.getElementById("modal-project");
  document
    .getElementById("btn-project-settings")
    .addEventListener("click", () => {
      document.getElementById("proj-name-input").value =
        DL.docData.meta.projectName || "";
      document.getElementById("proj-desc-input").value =
        DL.docData.meta.description || "";
      modalProject.classList.add("active");
    });
  document
    .getElementById("btn-cancel-project")
    .addEventListener("click", () => modalProject.classList.remove("active"));
  document.getElementById("btn-save-project").addEventListener("click", () => {
    const name = document.getElementById("proj-name-input").value.trim();
    if (!name) return alert("プロジェクト名を入力してください");
    DL.pushHistory();
    DL.docData.meta.projectName = name;
    DL.docData.meta.description = document
      .getElementById("proj-desc-input")
      .value.trim();
    DL.syncHeaderProjectName();
    modalProject.classList.remove("active");
    DL.showToast("プロジェクト設定を更新しました");
  });

  document.getElementById("btn-reset-canvas").addEventListener("click", () => {
    if (confirm("キャンバスを初期化しますか？（元に戻すことも可能です）")) {
      DL.pushHistory();
      DL.docData.nodes = [];
      DL.docData.entities = [];
      DL.docData.callEdges = [];
      DL.docData.crudEdges = [];
      DL.docData.annotations = [];
      DL.docData.layout.positions = {};
      DL.renderFromData(false);
      modalProject.classList.remove("active");
      DL.showToast("キャンバスを初期化しました");
    }
  });

  // 左ドロワー開閉
  const layerDrawer = document.getElementById("layer-drawer");
  const btnToggleLayerDrawer = document.getElementById(
    "btn-toggle-layer-drawer",
  );
  DL.closeLayerDrawer = function () {
    layerDrawer.classList.remove("open");
    btnToggleLayerDrawer.classList.remove("active-toggle");
  };

  btnToggleLayerDrawer.addEventListener("click", () => {
    const open = layerDrawer.classList.toggle("open");
    btnToggleLayerDrawer.classList.toggle("active-toggle", open);
  });
  document
    .getElementById("btn-close-layer-drawer")
    .addEventListener("click", DL.closeLayerDrawer);

  document
    .getElementById("btn-layers-show-all")
    .addEventListener("click", () => {
      DL.hiddenLayerIds.clear();
      DL.applyLayerVisibility();
      DL.renderLayerDrawer();
    });
  document
    .getElementById("btn-layers-hide-all")
    .addEventListener("click", () => {
      DL.docData.layers.forEach((l) => DL.hiddenLayerIds.add(l.id));
      DL.applyLayerVisibility();
      DL.renderLayerDrawer();
    });

  DL.applyLayerVisibility = function () {
    const updates = DL.docData.nodes.map((n) => ({
      id: n.id,
      hidden: DL.hiddenLayerIds.has(n.layer),
    }));
    if (updates.length > 0) DL.visNodes.update(updates);
  };

  DL.renderLayerDrawer = function () {
    const container = document.getElementById("layer-filter-list");
    container.innerHTML = "";
    const sorted = [...DL.docData.layers].sort(
      (a, b) => (a.order || 0) - (b.order || 0),
    );

    sorted.forEach((l) => {
      const isHidden = DL.hiddenLayerIds.has(l.id);
      const count = DL.docData.nodes.filter((n) => n.layer === l.id).length;
      const row = document.createElement("div");
      row.className = "layer-filter-row" + (isHidden ? " hidden-layer" : "");
      row.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="width:12px; height:12px; border-radius:3px; background:${DL.escapeHtml(l.color.background)}; border:1px solid ${DL.escapeHtml(l.color.border)}; display:inline-block;"></span>
          <span style="font-weight:600;">${DL.escapeHtml(l.name)}</span>
          <span style="font-size:0.7rem; color:#94a3b8;">(${count})</span>
        </div>
        <button class="layer-eye-btn" title="${isHidden ? "表示する" : "隠す"}">${isHidden ? "🙈" : "👁️"}</button>
      `;
      row.querySelector(".layer-eye-btn").addEventListener("click", () => {
        if (DL.hiddenLayerIds.has(l.id)) DL.hiddenLayerIds.delete(l.id);
        else DL.hiddenLayerIds.add(l.id);
        DL.applyLayerVisibility();
        DL.renderLayerDrawer();
      });
      container.appendChild(row);
    });
  };

  DL.updateLayerSelects = function () {
    const sorted = [...DL.docData.layers].sort(
      (a, b) => (a.order || 0) - (b.order || 0),
    );
    ["method-layer", "property-layer"].forEach((id) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = "";
      sorted.forEach((l) => {
        const opt = document.createElement("option");
        opt.value = l.id;
        opt.textContent = l.name;
        sel.appendChild(opt);
      });
      if (prev && sorted.some((l) => l.id === prev)) sel.value = prev;
    });
  };

  // レイヤー設定モーダル
  const modalLayers = document.getElementById("modal-layers");
  function openLayerSettingsModal() {
    modalProject.classList.remove("active");
    DL.renderLayerMgmtModal();
    modalLayers.classList.add("active");
  }
  document
    .getElementById("btn-open-layer-settings-from-drawer")
    .addEventListener("click", openLayerSettingsModal);
  document
    .getElementById("btn-open-layer-settings-from-proj")
    .addEventListener("click", openLayerSettingsModal);
  document
    .getElementById("btn-close-layer-modal")
    .addEventListener("click", () => modalLayers.classList.remove("active"));

  const newLayerPresetSel = document.getElementById("new-layer-preset");
  DL.PRESET_COLORS.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.name;
    newLayerPresetSel.appendChild(opt);
  });

  document.getElementById("btn-add-layer").addEventListener("click", () => {
    const name = document.getElementById("new-layer-name").value.trim();
    if (!name) return alert("レイヤー名を入力してください");
    const preset =
      DL.PRESET_COLORS.find((c) => c.id === newLayerPresetSel.value) ||
      DL.PRESET_COLORS[0];
    DL.pushHistory();
    const maxOrder = DL.docData.layers.reduce(
      (m, l) => Math.max(m, l.order || 0),
      0,
    );
    DL.docData.layers.push({
      id: DL.generateId("layer"),
      name,
      order: maxOrder + 1,
      color: {
        background: preset.bg,
        border: preset.border,
        text: preset.text,
      },
    });
    document.getElementById("new-layer-name").value = "";
    DL.renderLayerMgmtModal();
    DL.renderLayerDrawer();
    DL.updateLayerSelects();
    DL.showToast(`レイヤー「${name}」を追加しました`);
  });

  DL.renderLayerMgmtModal = function () {
    const list = document.getElementById("layer-mgmt-list");
    list.innerHTML = "";
    const sorted = [...DL.docData.layers].sort(
      (a, b) => (a.order || 0) - (b.order || 0),
    );

    sorted.forEach((l, idx) => {
      const nodeCount = DL.docData.nodes.filter((n) => n.layer === l.id).length;
      const row = document.createElement("div");
      row.className = "layer-mgmt-row";
      row.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:2px;">
          <button class="btn btn-up" style="padding:1px 6px; font-size:0.65rem;" ${idx === 0 ? "disabled" : ""}>▲</button>
          <button class="btn btn-down" style="padding:1px 6px; font-size:0.65rem;" ${idx === sorted.length - 1 ? "disabled" : ""}>▼</button>
        </div>
        <input type="text" class="layer-name-input" value="${DL.escapeHtml(l.name)}" style="flex:1; padding:5px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.82rem;">
        <select class="layer-preset-sel" style="padding:5px 6px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.78rem;">
          <option value="">カスタム</option>
          ${DL.PRESET_COLORS.map((c) => `<option value="${c.id}" ${l.color.background === c.bg ? "selected" : ""}>${c.name}</option>`).join("")}
        </select>
        <input type="color" class="cp-bg" value="${DL.escapeHtml(l.color.background)}" title="背景色" style="width:26px; height:26px; border:none; cursor:pointer;">
        <input type="color" class="cp-border" value="${DL.escapeHtml(l.color.border || "#64748b")}" title="枠線色" style="width:26px; height:26px; border:none; cursor:pointer;">
        <input type="color" class="cp-text" value="${DL.escapeHtml(l.color.text || "#0f172a")}" title="文字色" style="width:26px; height:26px; border:none; cursor:pointer;">
        <span style="font-size:0.72rem; color:#64748b; min-width:34px; text-align:right;">${nodeCount}件</span>
        <button class="btn btn-del-layer" style="color:#dc2626; padding:4px 8px;" title="削除">🗑</button>
      `;

      row.querySelector(".btn-up").addEventListener("click", () => {
        DL.pushHistory();
        const prev = sorted[idx - 1];
        const tmp = l.order;
        l.order = prev.order;
        prev.order = tmp;
        DL.renderLayerMgmtModal();
        DL.renderLayerDrawer();
        DL.updateLayerSelects();
      });

      row.querySelector(".btn-down").addEventListener("click", () => {
        DL.pushHistory();
        const next = sorted[idx + 1];
        const tmp = l.order;
        l.order = next.order;
        next.order = tmp;
        DL.renderLayerMgmtModal();
        DL.renderLayerDrawer();
        DL.updateLayerSelects();
      });

      row.querySelector(".layer-name-input").addEventListener("change", (e) => {
        const val = e.target.value.trim();
        if (!val) {
          e.target.value = l.name;
          return;
        }
        DL.pushHistory();
        l.name = val;
        DL.renderLayerDrawer();
        DL.updateLayerSelects();
      });

      row.querySelector(".layer-preset-sel").addEventListener("change", (e) => {
        const p = DL.PRESET_COLORS.find((c) => c.id === e.target.value);
        if (!p) return;
        DL.pushHistory();
        l.color = { background: p.bg, border: p.border, text: p.text };
        DL.renderLayerMgmtModal();
        DL.renderLayerDrawer();
        DL.refreshNodesColorByLayer(l.id);
      });

      ["cp-bg", "cp-border", "cp-text"].forEach((cls) => {
        row.querySelector(`.${cls}`).addEventListener("change", (e) => {
          DL.pushHistory();
          if (cls === "cp-bg") l.color.background = e.target.value;
          if (cls === "cp-border") l.color.border = e.target.value;
          if (cls === "cp-text") l.color.text = e.target.value;
          DL.renderLayerDrawer();
          DL.refreshNodesColorByLayer(l.id);
        });
      });

      row.querySelector(".btn-del-layer").addEventListener("click", () => {
        if (nodeCount > 0) {
          return alert(
            `このレイヤーには ${nodeCount} 件のノードが所属しているため削除できません。\n先にノードのレイヤーを変更してください。`,
          );
        }
        if (DL.docData.layers.length <= 1) {
          return alert("最低1つのレイヤーが必要です。");
        }
        DL.pushHistory();
        DL.docData.layers = DL.docData.layers.filter(
          (item) => item.id !== l.id,
        );
        DL.renderLayerMgmtModal();
        DL.renderLayerDrawer();
        DL.updateLayerSelects();
        DL.showToast(`レイヤー「${l.name}」を削除しました`);
      });

      list.appendChild(row);
    });
  };

  DL.refreshNodesColorByLayer = function (layerId) {
    const updates = [];
    DL.docData.nodes.forEach((node) => {
      if (node.layer === layerId && !node.color) {
        const cfg = DL.createVisNodeConfig(node, null);
        updates.push({ id: node.id, color: cfg.color, font: cfg.font });
      }
    });
    if (updates.length > 0) DL.visNodes.update(updates);
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
