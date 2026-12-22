/**
 * 右上フローティングインスペクター (直接編集・複数選択・カラーパレット・左右スライド切替)
 */
(function (DL) {
  "use strict";

  const floatingInspector = document.getElementById("floating-inspector");
  const inspectorTitle = document.getElementById("inspector-title");
  const inspectorBody = document.getElementById("inspector-body");
  const carouselViewport = document.getElementById(
    "inspector-carousel-viewport",
  );
  const btnSlidePrev = document.getElementById("btn-inspector-slide-prev");
  const btnSlideNext = document.getElementById("btn-inspector-slide-next");

  let activeSlide = "main"; // "main" | "path"
  let mainTitleText = "📝 プロパティ";

  const BRANCH_OPTIONS = [
    { value: "none", label: "なし (通常実行)" },
    { value: "if", label: "◇ [if] 条件分岐" },
    { value: "else", label: "◇ [else] 代替分岐" },
    { value: "switch", label: "◇ [switch] 多岐分岐" },
    { value: "loop", label: "↻ [loop] 繰り返し" },
  ];

  function buildBranchSelectOptions(currentValue, noneLabel) {
    const normalized = currentValue || "none";
    return BRANCH_OPTIONS.map((opt) => {
      const label = opt.value === "none" && noneLabel ? noneLabel : opt.label;
      const selected = normalized === opt.value ? "selected" : "";
      return `<option value="${opt.value}" ${selected}>${DL.escapeHtml(label)}</option>`;
    }).join("");
  }

  function buildLayerOptionsHtml() {
    return [...DL.docData.layers]
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map(
        (l) =>
          `<option value="${DL.escapeHtml(l.id)}">${DL.escapeHtml(l.name)}</option>`,
      )
      .join("");
  }

  DL.syncInspectorButtons = function () {
    if (btnSlidePrev) {
      btnSlidePrev.style.display =
        activeSlide === "main" ? "inline-flex" : "none";
      btnSlidePrev.title = "パス探索パネルへ切り替え";
    }
    if (btnSlideNext) {
      btnSlideNext.style.display =
        activeSlide === "path" ? "inline-flex" : "none";
      btnSlideNext.title = "プロパティパネルへ切り替え";
    }
  };

  function syncSlideButtons() {
    DL.syncInspectorButtons();
  }

  DL.syncInspectorCarouselHeight = function () {
    if (!carouselViewport) return;
    const activeSlideEl =
      activeSlide === "path"
        ? document.getElementById("inspector-slide-path")
        : document.getElementById("inspector-slide-main");
    if (!activeSlideEl) return;
    requestAnimationFrame(() => {
      const h = Math.min(activeSlideEl.scrollHeight, window.innerHeight - 175);
      carouselViewport.style.height = `${Math.max(h, 120)}px`;
    });
  };

  DL.setInspectorSlide = function (slideName) {
    activeSlide = slideName === "path" ? "path" : "main";
    floatingInspector.classList.toggle("slide-path", activeSlide === "path");
    if (activeSlide === "path") {
      inspectorTitle.textContent = "🧭 2点間パス探索";
      if (typeof DL.renderPathPanel === "function") {
        DL.renderPathPanel();
      }
    } else {
      inspectorTitle.textContent = mainTitleText;
    }
    syncSlideButtons();
    DL.syncInspectorCarouselHeight();
  };

  if (btnSlidePrev) {
    btnSlidePrev.addEventListener("click", () => DL.setInspectorSlide("path"));
  }
  if (btnSlideNext) {
    btnSlideNext.addEventListener("click", () => DL.setInspectorSlide("main"));
  }

  DL.showInspectorContainer = function (titleText) {
    floatingInspector.classList.add("visible");
    if (activeSlide === "main") {
      mainTitleText = titleText;
      inspectorTitle.textContent = titleText;
    }
    syncSlideButtons();
    DL.syncInspectorCarouselHeight();
  };

  DL.getInspectorBody = function () {
    return inspectorBody;
  };

  DL.hideInspector = function () {
    activeSlide = "main";
    floatingInspector.classList.remove("visible", "slide-path");
    inspectorBody.innerHTML = "";
    if (carouselViewport) carouselViewport.style.height = "";
    syncSlideButtons();
  };

  document
    .getElementById("btn-close-inspector")
    .addEventListener("click", () => {
      DL.network.unselectAll();
      if (DL.currentSearchQuery && typeof DL.clearSearch === "function") {
        DL.clearSearch();
      }
      if (typeof DL.resetPathEndpointsAndState === "function") {
        DL.resetPathEndpointsAndState();
      }
      if (
        DL.focusModeActive &&
        DL.focusSubMode === "path" &&
        typeof DL.clearPathFocusMode === "function"
      ) {
        DL.clearPathFocusMode();
        return;
      }
      if (typeof DL.setFocusMode === "function" && DL.focusModeActive) {
        DL.setFocusMode(false);
      }
      DL.hideInspector();
    });

  function applyCustomColorToId(id, colorObj) {
    const node = DL.docData.nodes.find((n) => n.id === id);
    if (node) {
      if (colorObj) node.color = colorObj;
      else delete node.color;
      const cfg = DL.createVisNodeConfig(node, null);
      DL.visNodes.update({ id, color: cfg.color, font: cfg.font });
      return;
    }
    const ent = DL.docData.entities.find((e) => e.id === id);
    if (ent) {
      if (colorObj) ent.color = colorObj;
      else delete ent.color;
      const cfg = DL.createVisEntityConfig(ent, null);
      DL.visNodes.update({ id, color: cfg.color, font: cfg.font });
      return;
    }
    const ann = DL.docData.annotations.find((a) => a.id === id);
    if (ann) {
      if (colorObj) ann.color = colorObj;
      else delete ann.color;
      const cfg = DL.createVisAnnotationConfig(ann, null);
      DL.visNodes.update({ id, color: cfg.color, font: cfg.font });
    }
  }

  function renderAliasControlUI(item, collectionName) {
    const wrap = document.createElement("div");
    wrap.className = "info-group";
    wrap.style.borderTop = "1px solid var(--border)";
    wrap.style.paddingTop = "10px";

    const canonicalId =
      item.aliasOf && typeof DL.resolveAliasTargetId === "function"
        ? DL.resolveAliasTargetId(item.id)
        : item.aliasOf || null;
    const canonicalItem =
      canonicalId && typeof DL.findElementById === "function"
        ? DL.findElementById(canonicalId)
        : null;
    const aliases =
      !item.aliasOf && typeof DL.getAliasesOf === "function"
        ? DL.getAliasesOf(item.id)
        : [];

    if (item.aliasOf && canonicalId) {
      const targetLabel = canonicalItem
        ? collectionName === "entities"
          ? `${canonicalItem.name}${canonicalItem.logicalName ? " (" + canonicalItem.logicalName + ")" : ""}`
          : `${canonicalItem.container ? canonicalItem.container + "." : ""}${canonicalItem.name}`
        : canonicalId;

      wrap.innerHTML = `
        <span class="info-label">↪ エイリアス元 (固定)</span>
        <div class="info-value">${DL.escapeHtml(targetLabel)}</div>
        <button class="btn" id="btn-jump-alias-canonical" style="align-self:flex-start; margin-top:4px; font-size:0.74rem;">↗ 元要素へジャンプ</button>
      `;
      const jumpBtn = wrap.querySelector("#btn-jump-alias-canonical");
      if (jumpBtn) {
        jumpBtn.addEventListener("click", () => {
          if (typeof DL.jumpToElement === "function") {
            DL.jumpToElement(canonicalId, { sourceId: item.id });
          }
        });
      }
    } else {
      wrap.innerHTML = `
        <span class="info-label">↪ エイリアス状態</span>
        <div class="info-value">${aliases.length > 0 ? `元要素 (canonical) / エイリアス ${aliases.length}件` : "元要素 (canonical)"}</div>
      `;
    }
    return wrap;
  }

  function renderColorPaletteUI(targetItem, defaultLabel) {
    const wrap = document.createElement("div");
    wrap.className = "info-group";
    wrap.style.borderTop = "1px solid var(--border)";
    wrap.style.paddingTop = "10px";
    wrap.innerHTML = `
      <span class="info-label">個別カラー</span>
      <div class="color-palette"></div>
      <button class="btn color-reset-btn" style="align-self:flex-start; margin-top:4px; font-size:0.74rem;">⚪ 標準（${DL.escapeHtml(defaultLabel)}）に戻す</button>
    `;
    const paletteEl = wrap.querySelector(".color-palette");
    DL.PRESET_COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "color-chip-btn";
      btn.title = c.name;
      btn.style.background = c.bg;
      btn.style.borderColor = c.border;
      if (targetItem.color && targetItem.color.background === c.bg) {
        btn.classList.add("selected");
      }
      btn.addEventListener("click", () => {
        DL.pushHistory();
        applyCustomColorToId(targetItem.id, {
          background: c.bg,
          border: c.border,
          text: c.text,
        });
        DL.showNodeInspector(targetItem.id);
      });
      paletteEl.appendChild(btn);
    });
    wrap.querySelector(".color-reset-btn").addEventListener("click", () => {
      DL.pushHistory();
      applyCustomColorToId(targetItem.id, null);
      DL.showNodeInspector(targetItem.id);
    });
    return wrap;
  }

  DL.showMultiNodeInspector = function (nodeIds) {
    mainTitleText = `📦 複数選択 (${nodeIds.length}件)`;
    DL.showInspectorContainer(mainTitleText);
    inspectorBody.innerHTML = `
      <div class="info-group">
        <span class="info-label">一括カラー変更</span>
        <div class="color-palette" id="multi-color-palette"></div>
        <button class="btn" id="btn-multi-color-reset" style="align-self:flex-start; margin-top:4px; font-size:0.74rem;">⚪ 標準色に戻す</button>
      </div>
      <div style="border-top:1px solid var(--border); padding-top:10px; display:flex; gap:8px;">
        <button class="btn" id="btn-multi-delete" style="color:#dc2626; border-color:#fecaca; flex:1; justify-content:center;">🗑 選択要素を一括削除</button>
      </div>
    `;

    const palette = inspectorBody.querySelector("#multi-color-palette");
    DL.PRESET_COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "color-chip-btn";
      btn.title = c.name;
      btn.style.background = c.bg;
      btn.style.borderColor = c.border;
      btn.addEventListener("click", () => {
        DL.pushHistory();
        nodeIds.forEach((id) =>
          applyCustomColorToId(id, {
            background: c.bg,
            border: c.border,
            text: c.text,
          }),
        );
        DL.showToast(`${nodeIds.length}件の色を変更しました`);
      });
      palette.appendChild(btn);
    });

    inspectorBody
      .querySelector("#btn-multi-color-reset")
      .addEventListener("click", () => {
        DL.pushHistory();
        nodeIds.forEach((id) => applyCustomColorToId(id, null));
        DL.showToast(`${nodeIds.length}件の色を標準に戻しました`);
      });

    inspectorBody
      .querySelector("#btn-multi-delete")
      .addEventListener("click", () => DL.deleteSelectedElements());
    DL.syncInspectorCarouselHeight();
  };

  function lockAliasControls(selectors) {
    selectors.forEach((sel) => {
      const el = inspectorBody.querySelector(sel);
      if (!el) return;
      el.disabled = true;
      el.setAttribute("aria-disabled", "true");
      el.style.pointerEvents = "none";
      el.style.cursor = "not-allowed";
      el.style.opacity = "0.65";
    });
  }

  function syncAliasesVis(canonicalId, isEntity = false) {
    if (typeof DL.getAliasesOf !== "function") return;
    const aliases = DL.getAliasesOf(canonicalId);
    if (!aliases || aliases.length === 0) return;
    const updates = aliases
      .filter((a) => DL.visNodes && DL.visNodes.get(a.id))
      .map((a) => {
        const cfg = isEntity
          ? DL.createVisEntityConfig(a, null)
          : DL.createVisNodeConfig(a, null);
        return {
          id: a.id,
          label: cfg.label,
          color: cfg.color,
          font: cfg.font,
          ...(isEntity ? {} : { hidden: cfg.hidden }),
        };
      });
    if (updates.length > 0) {
      DL.visNodes.update(updates);
    }
  }

  function renderPropertyEditor(node, layerOpts) {
    mainTitleText = "🏷️ プロパティ編集";
    if (activeSlide === "main") inspectorTitle.textContent = mainTitleText;
    const isAlias = Boolean(node.aliasOf);
    const viewNode =
      isAlias && typeof DL.getEffectiveNodeData === "function"
        ? DL.getEffectiveNodeData(node)
        : node;
    inspectorBody.innerHTML = `
      ${isAlias ? `<div class="info-value" style="color:#b45309; background:#fef3c7; padding:6px 8px; border-radius:6px;">エイリアスのためノード情報は編集できません。元要素で編集してください。</div>` : ""}
      <div class="info-group"><span class="info-label">所属クラス (Container)</span><input class="insp-input" id="insp-container"></div>
      <div class="info-group"><span class="info-label">フィールド名</span><input class="insp-input" id="insp-name"></div>
      <div class="info-group"><span class="info-label">型名</span><input class="insp-input" id="insp-proptype"></div>
      <div class="info-group"><span class="info-label">可視性</span>
        <select class="insp-select" id="insp-vis">
          <option value="private">private (-)</option>
          <option value="public">public (+)</option>
          <option value="protected">protected (#)</option>
          <option value="internal">internal (~)</option>
        </select>
      </div>
      <div class="info-group"><span class="info-label">レイヤー</span><select class="insp-select" id="insp-layer">${layerOpts}</select></div>
      <div class="info-group"><span class="info-label">詳細メモ (グラフ非表示)</span><textarea class="insp-textarea" id="insp-desc" rows="2" placeholder="設計補足メモ..."></textarea></div>
      <button class="btn btn-primary" id="btn-save-prop-insp" style="align-self:flex-start;">変更を反映</button>
    `;
    inspectorBody.querySelector("#insp-container").value =
      viewNode.container || "";
    inspectorBody.querySelector("#insp-name").value = viewNode.name || "";
    inspectorBody.querySelector("#insp-proptype").value =
      viewNode.propertyType || "";
    inspectorBody.querySelector("#insp-vis").value =
      viewNode.visibility || "private";
    inspectorBody.querySelector("#insp-layer").value = node.layer || "";
    inspectorBody.querySelector("#insp-desc").value =
      viewNode.description || "";
    if (isAlias) {
      lockAliasControls([
        "#insp-container",
        "#insp-name",
        "#insp-proptype",
        "#insp-vis",
        "#insp-layer",
        "#insp-desc",
        "#btn-save-prop-insp",
      ]);
    }

    inspectorBody
      .querySelector("#btn-save-prop-insp")
      .addEventListener("click", () => {
        if (isAlias) {
          DL.showToast("エイリアスのため編集できません");
          return;
        }
        const containerEl = inspectorBody.querySelector("#insp-container");
        const nameEl = inspectorBody.querySelector("#insp-name");
        const newContainer = containerEl.value.trim();
        const newName = nameEl.value.trim();
        containerEl.value = newContainer;
        nameEl.value = newName;
        if (!newContainer) {
          DL.showToast("クラス名を入力してください");
          setTimeout(() => containerEl.focus(), 20);
          return;
        }
        if (!newName) {
          DL.showToast("フィールド名を入力してください");
          setTimeout(() => nameEl.focus(), 20);
          return;
        }
        DL.pushHistory();
        node.container = newContainer;
        node.name = newName;
        node.propertyType = inspectorBody
          .querySelector("#insp-proptype")
          .value.trim();
        node.visibility = inspectorBody.querySelector("#insp-vis").value;
        node.layer = inspectorBody.querySelector("#insp-layer").value;
        node.description = inspectorBody
          .querySelector("#insp-desc")
          .value.trim();

        const cfg = DL.createVisNodeConfig(node, null);
        DL.visNodes.update({
          id: node.id,
          label: cfg.label,
          color: cfg.color,
          font: cfg.font,
          hidden: cfg.hidden,
        });
        syncAliasesVis(node.id, false);
        DL.renderLayerDrawer();
        DL.showToast("プロパティを更新しました");
      });
    inspectorBody.appendChild(renderAliasControlUI(node, "nodes"));
    inspectorBody.appendChild(renderColorPaletteUI(node, "レイヤー色"));
  }

  function renderMethodEditor(node, layerOpts) {
    mainTitleText = "📘 メソッド編集";
    if (activeSlide === "main") inspectorTitle.textContent = mainTitleText;
    const isAlias = Boolean(node.aliasOf);
    const viewNode =
      isAlias && typeof DL.getEffectiveNodeData === "function"
        ? DL.getEffectiveNodeData(node)
        : node;
    inspectorBody.innerHTML = `
      ${isAlias ? `<div class="info-value" style="color:#b45309; background:#fef3c7; padding:6px 8px; border-radius:6px;">エイリアスのためノード情報は編集できません。元要素で編集してください。</div>` : ""}
      <div class="info-group"><span class="info-label">所属クラス (Container)</span><input class="insp-input" id="insp-container"></div>
      <div class="info-group"><span class="info-label">メソッド名</span><input class="insp-input" id="insp-name"></div>
      <div class="info-group"><span class="info-label">引数 (Parameters)</span><input class="insp-input" id="insp-params" placeholder="例: userId: string, status: int"></div>
      <div class="info-group"><span class="info-label">レイヤー</span><select class="insp-select" id="insp-layer">${layerOpts}</select></div>
      <div class="info-group"><span class="info-label">詳細メモ (グラフ非表示)</span><textarea class="insp-textarea" id="insp-desc" rows="2" placeholder="設計補足メモ..."></textarea></div>
      <button class="btn btn-primary" id="btn-save-method-insp" style="align-self:flex-start;">変更を反映</button>
    `;
    inspectorBody.querySelector("#insp-container").value =
      viewNode.container || "";
    inspectorBody.querySelector("#insp-name").value = viewNode.name || "";
    inspectorBody.querySelector("#insp-params").value = DL.formatParameters(
      viewNode.parameters,
    );
    inspectorBody.querySelector("#insp-layer").value = node.layer || "";
    inspectorBody.querySelector("#insp-desc").value =
      viewNode.description || "";
    if (isAlias) {
      lockAliasControls([
        "#insp-container",
        "#insp-name",
        "#insp-params",
        "#insp-layer",
        "#insp-desc",
        "#btn-save-method-insp",
      ]);
    }

    inspectorBody
      .querySelector("#btn-save-method-insp")
      .addEventListener("click", () => {
        if (isAlias) {
          DL.showToast("エイリアスのため編集できません");
          return;
        }
        const containerEl = inspectorBody.querySelector("#insp-container");
        const nameEl = inspectorBody.querySelector("#insp-name");
        const paramsEl = inspectorBody.querySelector("#insp-params");
        const newContainer = containerEl.value.trim();
        const newName = nameEl.value.trim();
        const normalizedParamsRaw = paramsEl.value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .join(", ");
        containerEl.value = newContainer;
        nameEl.value = newName;
        paramsEl.value = normalizedParamsRaw;
        if (!newContainer) {
          DL.showToast("クラス名を入力してください");
          setTimeout(() => containerEl.focus(), 20);
          return;
        }
        if (!newName) {
          DL.showToast("メソッド名を入力してください");
          setTimeout(() => nameEl.focus(), 20);
          return;
        }
        if (typeof DL.findDuplicateMethodNode === "function") {
          const dup = DL.findDuplicateMethodNode(
            newContainer,
            newName,
            normalizedParamsRaw,
            node.id,
          );
          if (dup) {
            DL.showToast(
              "同じクラス名・メソッド名・引数のメソッドがすでに存在します",
            );
            setTimeout(() => nameEl.focus(), 20);
            return;
          }
        }
        DL.pushHistory();
        node.container = newContainer;
        node.name = newName;
        const params = DL.parseParametersInput(normalizedParamsRaw);
        if (params.length > 0) node.parameters = params;
        else delete node.parameters;
        node.layer = inspectorBody.querySelector("#insp-layer").value;
        node.description = inspectorBody
          .querySelector("#insp-desc")
          .value.trim();

        const cfg = DL.createVisNodeConfig(node, null);
        DL.visNodes.update({
          id: node.id,
          label: cfg.label,
          color: cfg.color,
          font: cfg.font,
          hidden: cfg.hidden,
        });
        syncAliasesVis(node.id, false);
        DL.renderLayerDrawer();
        DL.showToast("メソッドを更新しました");
      });
    inspectorBody.appendChild(renderAliasControlUI(node, "nodes"));
    inspectorBody.appendChild(renderColorPaletteUI(node, "レイヤー色"));
  }

  function renderEntityEditor(entity) {
    mainTitleText = "📊 テーブル編集";
    if (activeSlide === "main") inspectorTitle.textContent = mainTitleText;
    const isAlias = Boolean(entity.aliasOf);
    const viewEnt =
      isAlias && typeof DL.getEffectiveEntityData === "function"
        ? DL.getEffectiveEntityData(entity)
        : entity;
    inspectorBody.innerHTML = `
      ${isAlias ? `<div class="info-value" style="color:#b45309; background:#fef3c7; padding:6px 8px; border-radius:6px;">エイリアスのためテーブル情報は編集できません。元要素で編集してください。</div>` : ""}
      <div class="info-group"><span class="info-label">物理テーブル名</span><input class="insp-input" id="insp-tbl-name"></div>
      <div class="info-group"><span class="info-label">論理名</span><input class="insp-input" id="insp-tbl-logical"></div>
      <div class="info-group"><span class="info-label">カラム一覧 (1行1カラム)</span><textarea class="insp-textarea" id="insp-tbl-cols" rows="4"></textarea></div>
      <div class="info-group"><span class="info-label">詳細メモ (グラフ非表示)</span><textarea class="insp-textarea" id="insp-tbl-desc" rows="2" placeholder="設計補足メモ..."></textarea></div>
      <button class="btn btn-primary" id="btn-save-tbl-insp" style="align-self:flex-start;">変更を反映</button>
    `;
    inspectorBody.querySelector("#insp-tbl-name").value = viewEnt.name || "";
    inspectorBody.querySelector("#insp-tbl-logical").value =
      viewEnt.logicalName || "";
    inspectorBody.querySelector("#insp-tbl-cols").value = (
      viewEnt.columns || []
    )
      .map((c) => c.name)
      .join("\n");
    inspectorBody.querySelector("#insp-tbl-desc").value =
      viewEnt.description || "";
    if (isAlias) {
      lockAliasControls([
        "#insp-tbl-name",
        "#insp-tbl-logical",
        "#insp-tbl-cols",
        "#insp-tbl-desc",
        "#btn-save-tbl-insp",
      ]);
    }

    inspectorBody
      .querySelector("#btn-save-tbl-insp")
      .addEventListener("click", () => {
        if (isAlias) {
          DL.showToast("エイリアスのため編集できません");
          return;
        }
        const newName = inspectorBody
          .querySelector("#insp-tbl-name")
          .value.trim();
        const nameEl = inspectorBody.querySelector("#insp-tbl-name");
        nameEl.value = newName;
        if (!newName) {
          DL.showToast("テーブル名を入力してください");
          setTimeout(() => nameEl.focus(), 20);
          return;
        }
        DL.pushHistory();

        entity.name = newName;
        entity.logicalName = inspectorBody
          .querySelector("#insp-tbl-logical")
          .value.trim();
        entity.description = inspectorBody
          .querySelector("#insp-tbl-desc")
          .value.trim();

        const newColNames = inspectorBody
          .querySelector("#insp-tbl-cols")
          .value.split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        entity.columns = newColNames.map((c) => ({
          id: c,
          name: c,
          logicalName: c,
        }));

        const validColSet = new Set(newColNames);
        DL.docData.crudEdges.forEach((ce) => {
          if (ce.entityId === entity.id) {
            ce.actions.forEach((act) => {
              if (Array.isArray(act.columns)) {
                act.columns = act.columns.filter((col) => validColSet.has(col));
              }
            });
          }
        });

        const cfg = DL.createVisEntityConfig(entity, null);
        DL.visNodes.update({ id: entity.id, label: cfg.label });
        syncAliasesVis(entity.id, true);
        DL.showToast("テーブルを更新しました");
      });
    inspectorBody.appendChild(renderAliasControlUI(entity, "entities"));
    inspectorBody.appendChild(renderColorPaletteUI(entity, "既定色"));
  }

  function renderAnnotationEditor(ann) {
    const titles = {
      note: "📝 メモ編集",
      callout: "💬 吹き出し編集",
      branch: "◇ 分岐記号編集",
      portal: "🌀 双方向ポータル編集",
    };
    mainTitleText = titles[ann.kind] || "付属アイテム";
    if (activeSlide === "main") inspectorTitle.textContent = mainTitleText;
    const peer =
      ann.kind === "portal" && typeof DL.findPortalPeer === "function"
        ? DL.findPortalPeer(ann)
        : null;
    const peerId = peer ? peer.id : ann.peerId || ann.targetId;
    const targetOpts = [
      `<option value="">(なし - 単独配置)</option>`,
      ...DL.docData.nodes.map(
        (n) =>
          `<option value="${DL.escapeHtml(n.id)}" ${ann.attachedTo === n.id ? "selected" : ""}>[${n.kind === "property" ? "Prop" : "Method"}] ${DL.escapeHtml(n.container ? n.container + "." : "")}${DL.escapeHtml(n.name)}</option>`,
      ),
      ...DL.docData.entities.map(
        (e) =>
          `<option value="${DL.escapeHtml(e.id)}" ${ann.attachedTo === e.id ? "selected" : ""}>[Table] ${DL.escapeHtml(e.name)}</option>`,
      ),
    ].join("");

    inspectorBody.innerHTML = `
      <div class="info-group"><span class="info-label">${ann.kind === "branch" ? "分岐条件式" : "テキスト"}</span><textarea class="insp-textarea" id="insp-ann-text" rows="3"></textarea></div>
      ${ann.kind === "callout" ? `<div class="info-group"><span class="info-label">紐付け先ノード</span><select class="insp-select" id="insp-ann-target">${targetOpts}</select></div>` : ""}
      ${ann.kind === "portal" ? `<div class="info-group"><span class="info-label">リンク先ペア</span><div class="info-value">${DL.escapeHtml(peer ? peer.text || peer.id : peerId || "未連携")}</div></div>` : ""}
      <button class="btn btn-primary" id="btn-save-ann-insp" style="align-self:flex-start;">変更を反映</button>
    `;
    inspectorBody.querySelector("#insp-ann-text").value = ann.text || "";

    inspectorBody
      .querySelector("#btn-save-ann-insp")
      .addEventListener("click", () => {
        const text = inspectorBody.querySelector("#insp-ann-text").value.trim();
        const textEl = inspectorBody.querySelector("#insp-ann-text");
        textEl.value = text;
        if (!text) {
          DL.showToast("内容を入力してください");
          setTimeout(() => textEl.focus(), 20);
          return;
        }
        DL.pushHistory();
        ann.text = text;
        if (ann.kind === "callout") {
          const newTarget =
            inspectorBody.querySelector("#insp-ann-target").value;
          const linkId = `callout_link_${ann.id}`;
          if (newTarget) {
            ann.attachedTo = newTarget;
            if (DL.visEdges.get(linkId)) {
              DL.visEdges.update({ id: linkId, to: newTarget });
            } else {
              DL.visEdges.add(DL.createCalloutLinkEdgeConfig(ann));
            }
          } else {
            delete ann.attachedTo;
            if (DL.visEdges.get(linkId)) DL.visEdges.remove(linkId);
          }
        }
        const cfg = DL.createVisAnnotationConfig(ann, null);
        DL.visNodes.update({ id: ann.id, label: cfg.label });
        DL.showToast("付属アイテムを更新しました");
      });
    inspectorBody.appendChild(renderColorPaletteUI(ann, "標準色"));
    if (ann.kind === "portal") {
      const jumpWrap = document.createElement("div");
      jumpWrap.style.borderTop = "1px solid var(--border)";
      jumpWrap.style.paddingTop = "10px";
      jumpWrap.style.display = "flex";
      jumpWrap.innerHTML = `<button class="btn btn-primary" id="btn-jump-portal-target" ${peerId ? "" : "disabled"} style="width:100%; justify-content:center;">ペア側へジャンプ</button>`;
      const jumpBtn = jumpWrap.querySelector("#btn-jump-portal-target");
      jumpBtn.addEventListener("click", () => {
        if (typeof DL.jumpToElement === "function" && peerId) {
          DL.jumpToElement(peerId, { sourceId: ann.id });
        }
      });
      inspectorBody.appendChild(jumpWrap);
    }
  }

  DL.showNodeInspector = function (nodeId) {
    const node = DL.docData.nodes.find((n) => n.id === nodeId);
    const entity = DL.docData.entities.find((e) => e.id === nodeId);
    const ann = DL.docData.annotations.find((a) => a.id === nodeId);
    if (!node && !entity && !ann) return DL.hideInspector();

    floatingInspector.classList.add("visible");
    inspectorBody.innerHTML = "";
    const layerOpts = buildLayerOptionsHtml();

    if (node && node.kind === "property") renderPropertyEditor(node, layerOpts);
    else if (node) renderMethodEditor(node, layerOpts);
    else if (entity) renderEntityEditor(entity);
    else if (ann) renderAnnotationEditor(ann);

    if (activeSlide === "main") {
      inspectorTitle.textContent = mainTitleText;
    }
    syncSlideButtons();
    DL.syncInspectorCarouselHeight();
  };

  DL.showEdgeInspector = function (edgeId) {
    const callEdge = DL.docData.callEdges.find((c) => c.id === edgeId);
    const crudEdge = DL.docData.crudEdges.find((c) => c.id === edgeId);
    if (!callEdge && !crudEdge) return DL.hideInspector();

    floatingInspector.classList.add("visible");
    inspectorBody.innerHTML = "";

    if (callEdge) {
      mainTitleText = "🔗 呼び出しエッジ";
      inspectorBody.innerHTML = `
        <div class="info-group"><span class="info-label">分岐記号</span>
          <select class="insp-select" id="insp-edge-branch">
            ${buildBranchSelectOptions(callEdge.branchType, "なし (通常呼び出し)")}
          </select>
        </div>
        <div class="info-group"><span class="info-label">条件ラベル / 注記</span><input class="insp-input" id="insp-edge-cond" placeholder="例: user != null"></div>
        <div class="info-group"><span class="info-label">渡す引数 (Arguments)</span><input class="insp-input" id="insp-edge-args" placeholder="例: req.userId, true"></div>
        <button class="btn btn-primary" id="btn-save-call-edge" style="align-self:flex-start;">エッジ設定を反映</button>
      `;
      inspectorBody.querySelector("#insp-edge-cond").value =
        callEdge.condition || callEdge.label || "";
      inspectorBody.querySelector("#insp-edge-args").value =
        callEdge.arguments || "";

      inspectorBody
        .querySelector("#btn-save-call-edge")
        .addEventListener("click", () => {
          DL.pushHistory();
          const branch = inspectorBody.querySelector("#insp-edge-branch").value;
          const cond = inspectorBody
            .querySelector("#insp-edge-cond")
            .value.trim();
          const args = inspectorBody
            .querySelector("#insp-edge-args")
            .value.trim();

          if (branch && branch !== "none") callEdge.branchType = branch;
          else delete callEdge.branchType;
          if (cond) {
            callEdge.condition = cond;
            callEdge.label = cond;
          } else {
            delete callEdge.condition;
            delete callEdge.label;
          }
          if (args) callEdge.arguments = args;
          else delete callEdge.arguments;

          DL.visEdges.update(DL.createVisCallEdgeConfig(callEdge));
          DL.showToast("呼び出しエッジを更新しました");
        });
    } else if (crudEdge) {
      const isProp =
        crudEdge.targetType === "property" ||
        DL.docData.nodes.some(
          (n) => n.id === crudEdge.entityId && n.kind === "property",
        );
      mainTitleText = isProp ? "🏷️ プロパティアクセス" : "📊 CRUDエッジ";

      const summaryHtml = isProp
        ? `<div class="info-value" style="color:#7c3aed; font-weight:700;">${crudEdge.actions.map((a) => (a.type === "READ" ? "参照 (Read)" : "更新 (Write)")).join(", ")}</div>`
        : crudEdge.actions
            .map(
              (act) => `
            <div class="action-card">
              <div style="font-weight:700; color:#ea580c;">${DL.escapeHtml(act.type)}</div>
              <div>${(act.columns || []).map((c) => `<span class="column-tag">${DL.escapeHtml(c)}</span>`).join(" ")}</div>
              ${act.condition ? `<div style="font-family:monospace; font-size:0.74rem; margin-top:4px; color:#475569;">WHERE: ${DL.escapeHtml(act.condition)}</div>` : ""}
            </div>`,
            )
            .join("");

      inspectorBody.innerHTML = `
        <div class="info-group"><span class="info-label">操作内容</span><div>${summaryHtml}</div></div>
        <button class="btn" id="btn-reopen-crud-modal" style="align-self:flex-start;">⚙ 操作・カラム・条件を編集...</button>
        <div class="info-group" style="border-top:1px solid var(--border); padding-top:10px;">
          <span class="info-label">分岐記号</span>
          <select class="insp-select" id="insp-crud-branch">
            ${buildBranchSelectOptions(crudEdge.branchType, "なし (通常実行)")}
          </select>
        </div>
        <div class="info-group"><span class="info-label">追加条件ラベル</span><input class="insp-input" id="insp-crud-label"></div>
        <button class="btn btn-primary" id="btn-save-crud-branch" style="align-self:flex-start;">分岐・ラベル反映</button>
      `;

      inspectorBody.querySelector("#insp-crud-label").value =
        crudEdge.label || "";
      inspectorBody
        .querySelector("#btn-reopen-crud-modal")
        .addEventListener("click", () => DL.openCrudEditorById(crudEdge.id));
      inspectorBody
        .querySelector("#btn-save-crud-branch")
        .addEventListener("click", () => {
          DL.pushHistory();
          const branch = inspectorBody.querySelector("#insp-crud-branch").value;
          const label = inspectorBody
            .querySelector("#insp-crud-label")
            .value.trim();
          if (branch && branch !== "none") crudEdge.branchType = branch;
          else delete crudEdge.branchType;
          if (label) crudEdge.label = label;
          else delete crudEdge.label;
          DL.visEdges.update(DL.createVisCrudEdgeConfig(crudEdge));
          DL.showToast("エッジを更新しました");
        });
    }

    if (activeSlide === "main") {
      inspectorTitle.textContent = mainTitleText;
    }
    syncSlideButtons();
    DL.syncInspectorCarouselHeight();
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
