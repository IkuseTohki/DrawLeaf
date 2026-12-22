/**
 * vis-network 初期化 & 案Dカードスタイル描画設定ジェネレータ
 */
(function (DL) {
  "use strict";

  const UI_FONT_FAMILY =
    '"Inter", "Noto Sans JP", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", system-ui, -apple-system, sans-serif';
  const CODE_FONT_FAMILY =
    '"JetBrains Mono", "Fira Code", "Cascadia Code", "Source Code Pro", "Consolas", "Noto Sans JP", monospace';

  DL.FONT_FAMILIES = {
    ui: UI_FONT_FAMILY,
    code: CODE_FONT_FAMILY,
  };

  DL.visNodes = new vis.DataSet([]);
  DL.visEdges = new vis.DataSet([]);
  DL.graphContainer = document.getElementById("graph-view");

  DL.network = new vis.Network(
    DL.graphContainer,
    { nodes: DL.visNodes, edges: DL.visEdges },
    {
      autoResize: true,
      height: "100%",
      width: "100%",
      physics: { enabled: false },
      interaction: {
        hover: true,
        dragNodes: true,
        zoomView: true,
        dragView: true,
        multiselect: true,
      },
      manipulation: {
        enabled: false,
        addEdge: function (edgeData, callback) {
          if (typeof DL.handleEdgeConnection === "function") {
            DL.handleEdgeConnection(edgeData, callback);
          } else {
            callback(null);
          }
        },
      },
      nodes: {
        font: {
          face: CODE_FONT_FAMILY,
          size: 13,
          color: "#0f172a",
        },
      },
      edges: {
        font: {
          face: CODE_FONT_FAMILY,
          size: 11,
          color: "#334155",
          align: "middle",
          background: "rgba(255, 255, 255, 0.92)",
          strokeWidth: 0,
        },
        smooth: { type: "cubicBezier", forceDirection: "none" },
      },
    },
  );

  const CARD_SHADOW = {
    enabled: true,
    color: "rgba(15, 23, 42, 0.08)",
    size: 8,
    x: 0,
    y: 3,
  };

  function buildBaseBoxConfig({
    id,
    label,
    pos,
    color,
    font,
    margin = 10,
    borderWidth = 1.5,
    borderRadius = 10,
    borderDashes = false,
    hidden = false,
  }) {
    return {
      id,
      label,
      shape: "box",
      margin,
      x: pos ? pos.x : undefined,
      y: pos ? pos.y : undefined,
      hidden,
      shadow: CARD_SHADOW,
      borderWidth,
      shapeProperties: { borderDashes, borderRadius },
      color: { background: color.background, border: color.border },
      font: {
        face: CODE_FONT_FAMILY,
        size: 13,
        ...font,
      },
    };
  }

  function buildBranchArrows(hasBranch) {
    return hasBranch
      ? {
          from: { enabled: true, type: "diamond", scaleFactor: 0.9 },
          to: { enabled: true, type: "arrow" },
        }
      : "to";
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== "string" || !hex.startsWith("#")) return hex;
    let h = hex.slice(1);
    if (h.length === 3)
      h = h
        .split("")
        .map((c) => c + c)
        .join("");
    if (h.length !== 6) return hex;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function applyAliasMutedColor(color) {
    return {
      background: hexToRgba(color.background || "#f8fafc", 0.72),
      border: hexToRgba(color.border || "#94a3b8", 0.75),
      text: color.text || "#475569",
    };
  }

  DL.getNodeBaseColor = function (node) {
    if (node.color) return node.color;
    const layer = DL.docData.layers.find((l) => l.id === node.layer);
    return (
      layer?.color || {
        background: "#ffffff",
        border: "#64748b",
        text: "#0f172a",
      }
    );
  };

  DL.getEntityBaseColor = function (entity) {
    return entity.color || DL.DEFAULT_ENTITY_COLOR;
  };

  DL.getAnnotationBaseColor = function (ann) {
    return (
      ann.color ||
      DL.DEFAULT_ANNOTATION_COLORS[ann.kind] ||
      DL.DEFAULT_ANNOTATION_COLORS.note
    );
  };

  DL.parseParametersInput = function (rawStr) {
    if (!rawStr || !rawStr.trim()) return [];
    return rawStr
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)
      .map((part) => {
        const idx = part.indexOf(":");
        if (idx !== -1) {
          return {
            name: part.slice(0, idx).trim(),
            type: part.slice(idx + 1).trim(),
          };
        }
        return { name: part };
      });
  };

  DL.formatParameters = function (params) {
    if (!Array.isArray(params) || params.length === 0) return "";
    return params
      .map((p) => (p.type ? `${p.name}: ${p.type}` : p.name))
      .join(", ");
  };

  DL.getBranchPrefix = function (branchType) {
    return (
      {
        if: "◇ [if]",
        else: "◇ [else]",
        switch: "◇ [switch]",
        loop: "↻ [loop]",
      }[branchType] || ""
    );
  };

  DL.createVisNodeConfig = function (node, pos) {
    const isAlias = Boolean(node.aliasOf);
    const effectiveNode =
      isAlias && typeof DL.getEffectiveNodeData === "function"
        ? DL.getEffectiveNodeData(node)
        : node;
    const rawColor = DL.getNodeBaseColor(effectiveNode);
    const c = isAlias ? applyAliasMutedColor(rawColor) : rawColor;
    const aliasBadge = isAlias ? "↪ [Alias] " : "";
    const isHidden = DL.hiddenLayerIds.has(node.layer);

    if (effectiveNode.kind === "property") {
      const sym =
        { private: "-", public: "+", protected: "#", internal: "~" }[
          effectiveNode.visibility
        ] || "";
      const visPrefix = sym ? `${sym} ` : "";
      const typeSuffix = effectiveNode.propertyType
        ? `: ${effectiveNode.propertyType}`
        : "";
      return buildBaseBoxConfig({
        id: node.id,
        label: `${aliasBadge}${effectiveNode.container ? effectiveNode.container + "\n" : ""}${visPrefix}${effectiveNode.name}${typeSuffix}`,
        pos,
        color: c,
        margin: 9,
        borderWidth: 1.5,
        borderRadius: 10,
        borderDashes: [4, 4],
        hidden: isHidden,
        font: {
          face: CODE_FONT_FAMILY,
          size: 12,
          color: c.text || "#0f172a",
          italics: true,
          bold: false,
        },
      });
    }

    const paramsText = DL.formatParameters(effectiveNode.parameters);
    return buildBaseBoxConfig({
      id: node.id,
      label: `${aliasBadge}${effectiveNode.container ? effectiveNode.container + "\n" : ""}${effectiveNode.name}(${paramsText})`,
      pos,
      color: c,
      margin: 11,
      borderWidth: 1.5,
      borderRadius: 10,
      borderDashes: false,
      hidden: isHidden,
      font: {
        face: CODE_FONT_FAMILY,
        size: 13,
        color: c.text || "#0f172a",
        italics: false,
        bold: true,
      },
    });
  };

  DL.createVisEntityConfig = function (ent, pos) {
    const isAlias = Boolean(ent.aliasOf);
    const effectiveEnt =
      isAlias && typeof DL.getEffectiveEntityData === "function"
        ? DL.getEffectiveEntityData(ent)
        : ent;
    const rawColor = DL.getEntityBaseColor(effectiveEnt);
    const c = isAlias ? applyAliasMutedColor(rawColor) : rawColor;
    const aliasBadge = isAlias ? "↪ [Alias] " : "";
    return buildBaseBoxConfig({
      id: ent.id,
      label: `${aliasBadge}📊 ${effectiveEnt.name}\n(${effectiveEnt.logicalName || effectiveEnt.name})\n[${(effectiveEnt.columns || []).length} cols]`,
      pos,
      color: c,
      margin: 12,
      borderWidth: 1.5,
      borderRadius: 10,
      font: {
        face: CODE_FONT_FAMILY,
        size: 13,
        color: c.text || "#9a3412",
        bold: true,
      },
    });
  };

  DL.createVisAnnotationConfig = function (ann, pos) {
    const c = DL.getAnnotationBaseColor(ann);
    if (ann.kind === "portal") {
      return buildBaseBoxConfig({
        id: ann.id,
        label: `🌀 ${ann.text || "Portal"}`,
        pos,
        color: c,
        margin: 10,
        borderWidth: 2,
        borderRadius: 16,
        borderDashes: [6, 3],
        font: {
          face: CODE_FONT_FAMILY,
          size: 12,
          color: c.text || "#4c1d95",
          bold: true,
          align: "left",
        },
      });
    }
    if (ann.kind === "branch") {
      return {
        id: ann.id,
        label: `◇ ${ann.text || "条件"}`,
        shape: "diamond",
        margin: 10,
        x: pos ? pos.x : undefined,
        y: pos ? pos.y : undefined,
        shadow: CARD_SHADOW,
        borderWidth: 1.5,
        color: { background: c.background, border: c.border },
        font: {
          face: CODE_FONT_FAMILY,
          size: 12,
          color: c.text || "#78350f",
          bold: true,
        },
      };
    }
    if (ann.kind === "callout") {
      return buildBaseBoxConfig({
        id: ann.id,
        label: `💬 ${ann.text}`,
        pos,
        color: c,
        margin: 10,
        borderWidth: 1.5,
        borderRadius: 14,
        font: {
          face: UI_FONT_FAMILY,
          size: 12,
          color: c.text || "#0c4a6e",
          align: "left",
        },
      });
    }
    return buildBaseBoxConfig({
      id: ann.id,
      label: `📝 ${ann.text}`,
      pos,
      color: c,
      margin: 10,
      borderWidth: 1,
      borderRadius: 8,
      font: {
        face: UI_FONT_FAMILY,
        size: 12,
        color: c.text || "#713f12",
        align: "left",
      },
    });
  };

  DL.createCalloutLinkEdgeConfig = function (ann) {
    return {
      id: `callout_link_${ann.id}`,
      from: ann.id,
      to: ann.attachedTo,
      arrows: "",
      dashes: [2, 4],
      color: { color: "#0284c9" },
      width: 1.5,
      smooth: { type: "continuous" },
    };
  };

  DL.createVisCallEdgeConfig = function (edge) {
    const hasBranch = edge.branchType && edge.branchType !== "none";
    const prefix = DL.getBranchPrefix(edge.branchType);
    const condText = edge.condition || edge.label || "";
    const argsText = edge.arguments ? `(${edge.arguments})` : "";
    const parts = [];
    if (prefix || condText)
      parts.push([prefix, condText].filter(Boolean).join(" "));
    if (argsText) parts.push(argsText);

    return {
      id: edge.id,
      from: edge.fromNodeId,
      to: edge.toNodeId,
      label: parts.join("\n") || undefined,
      arrows: buildBranchArrows(hasBranch),
      color: { color: hasBranch ? "#d97706" : "#64748b" },
      dashes: false,
      width: hasBranch ? 2 : 1.5,
    };
  };

  DL.createVisCrudEdgeConfig = function (edge) {
    const isProp =
      edge.targetType === "property" ||
      DL.docData.nodes.some(
        (n) => n.id === edge.entityId && n.kind === "property",
      );
    const ops = new Set((edge.actions || []).map((a) => a.type));
    const hasBranch = edge.branchType && edge.branchType !== "none";
    const prefix = DL.getBranchPrefix(edge.branchType);
    const actionCond =
      (edge.actions || []).map((a) => a.condition).filter(Boolean)[0] || "";
    const extraLabel = edge.label || actionCond;

    let badge = "";
    if (isProp) {
      badge = "[Read]";
      if (ops.has("READ") && ops.has("UPDATE")) badge = "[R, W]";
      else if (ops.has("UPDATE")) badge = "[Write]";
    } else {
      badge = `[${Array.from(ops)
        .map((o) => o[0])
        .join(",")}]`;
    }

    const condLine = [prefix, extraLabel].filter(Boolean).join(" ");
    return {
      id: edge.id,
      from: edge.nodeId,
      to: edge.entityId,
      arrows: buildBranchArrows(hasBranch),
      label: condLine ? `${badge}\n${condLine}` : badge,
      color: { color: isProp ? "#8b5cf6" : "#ea580c" },
      dashes: isProp ? [6, 4] : true,
      width: 2,
    };
  };
})((window.DrawLeaf = window.DrawLeaf || {}));
