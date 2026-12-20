/**
 * DrawLeaf 静的チェック (Node.js 標準機能のみ・依存なし)
 * 問題は error:、助言は warn: で出力し、error が 1 件でもあれば終了コード 1 で終了する。
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

// ====== 設定（別アプリへ流用するときはここを変更） ======
const CONFIG = {
  rootDir: path.resolve(__dirname, ".."),
  appDir: "app",
  entryHtml: "index.html",
  jsDir: "js",
  versionElementId: null, // 画面にバージョンを表示する場合は id を指定
  // [先に読み込むファイル, 後に読み込むファイル] の組
  scriptOrder: [
    ["js/polyfills.js", "js/vis-network.min.js"],
    ["js/vis-network.min.js", "js/state.js"],
    ["js/state.js", "js/vis-factory.js"],
    ["js/vis-factory.js", "js/layers.js"],
    ["js/vis-factory.js", "js/editors.js"],
    ["js/vis-factory.js", "js/inspector.js"],
    ["js/vis-factory.js", "js/matrix-export.js"],
    ["js/vis-factory.js", "js/search.js"],
    ["js/vis-factory.js", "js/path.js"],
    ["js/state.js", "js/main.js"],
  ],
  // 動的に生成する id の許可リスト
  dynamicIdAllowList: [
    "btn-jump-alias-canonical",
    "btn-save-prop-insp",
    "btn-save-method-insp",
    "btn-save-tbl-insp",
    "btn-save-ann-insp",
    "btn-jump-portal-target",
    "btn-save-call-edge",
    "btn-reopen-crud-modal",
    "btn-save-crud-branch",
    "multi-color-palette",
    "btn-multi-color-reset",
    "btn-multi-delete",
    "path-start-select",
    "path-end-select",
    "btn-path-swap",
    "btn-path-run",
    "btn-path-clear",
    "btn-path-reset-endpoints",
    "insp-container",
    "insp-name",
    "insp-proptype",
    "insp-vis",
    "insp-layer",
    "insp-desc",
    "insp-params",
    "insp-tbl-name",
    "insp-tbl-logical",
    "insp-tbl-cols",
    "insp-tbl-desc",
    "insp-ann-text",
    "insp-ann-target",
    "insp-edge-branch",
    "insp-edge-cond",
    "insp-edge-args",
    "insp-crud-branch",
    "insp-crud-label",
  ],
  forbiddenGlobals: [
    "history",
    "name",
    "status",
    "top",
    "parent",
    "length",
    "event",
    "open",
    "close",
  ],
  // BROWSER_BASELINE (Chrome/Edge 88, Firefox 78, Safari 14.1) より新しい機能
  polyfillFile: "js/polyfills.js",
  forbiddenJsPatterns: [
    {
      label: "structuredClone",
      regex: /\bstructuredClone\s*\(/,
      polyfillTokens: ["structuredClone"],
    },
    {
      label: ".at(",
      regex: /\.at\s*\(/,
      polyfillTokens: ["Array.prototype.at", "String.prototype.at", ".at"],
    },
    {
      label: "Object.hasOwn",
      regex: /\bObject\.hasOwn\s*\(/,
      polyfillTokens: ["Object.hasOwn", "hasOwn"],
    },
    {
      label: "findLast",
      regex: /\.findLast(?:Index)?\s*\(/,
      polyfillTokens: ["findLast", "findLastIndex"],
    },
    {
      label: "toSorted",
      regex: /\.toSorted\s*\(/,
      polyfillTokens: ["toSorted"],
    },
    {
      label: "crypto.randomUUID",
      regex: /\bcrypto\.randomUUID\s*\(/,
      polyfillTokens: ["randomUUID", "crypto.randomUUID"],
    },
  ],
  forbiddenCssPatterns: [
    { label: ":has(", regex: /:has\s*\(/ },
    { label: "@layer", regex: /@layer\b/ },
    { label: "color-mix(", regex: /color-mix\s*\(/ },
    { label: "dvh", regex: /\d+dvh\b/ },
    { label: "subgrid", regex: /\bsubgrid\b/ },
  ],
  protectedFromExportIgnore: ["LICENSE", "README.md", "app"],
};

let errorCount = 0;
let warnCount = 0;

function reportError(msg) {
  errorCount++;
  console.error(`error: ${msg}`);
}

function reportWarn(msg) {
  warnCount++;
  console.warn(`warn: ${msg}`);
}

function stripJsComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function listFilesRecursive(dir, extFilter) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, extFilter));
    } else if (!extFilter || entry.name.endsWith(extFilter)) {
      results.push(full);
    }
  }
  return results;
}

function main() {
  const appPath = path.join(CONFIG.rootDir, CONFIG.appDir);
  const htmlPath = path.join(appPath, CONFIG.entryHtml);
  if (!fs.existsSync(htmlPath)) {
    reportError(`入口の HTML が見つかりません: ${htmlPath}`);
    process.exit(1);
  }
  const html = fs.readFileSync(htmlPath, "utf8");
  const jsFiles = listFilesRecursive(path.join(appPath, CONFIG.jsDir), ".js");
  const cssFiles = listFilesRecursive(appPath, ".css");

  checkHtmlIdsAndRefs(html, appPath, jsFiles);
  checkScriptOrder(html);
  checkJsSyntax(jsFiles);
  checkForbiddenGlobals(jsFiles);
  checkBrowserBaseline(appPath, jsFiles, cssFiles);
  checkVersionMatch(html);
  checkGitattributes();

  console.log(
    `静的チェック完了: error ${errorCount} 件 / warn ${warnCount} 件`,
  );
  if (errorCount > 0) process.exit(1);
}

function checkHtmlIdsAndRefs(html, appPath, jsFiles) {
  const idSet = new Set();
  const idRegex = /\bid\s*=\s*["']([^"']+)["']/g;
  let m;
  while ((m = idRegex.exec(html)) !== null) {
    const id = m[1];
    if (idSet.has(id)) {
      reportError(`HTML の id が重複しています: ${id}`);
    }
    idSet.add(id);
  }

  const allow = new Set(CONFIG.dynamicIdAllowList);
  for (const file of jsFiles) {
    const rel = path.relative(CONFIG.rootDir, file);
    const code = stripJsComments(fs.readFileSync(file, "utf8"));
    const getByIdRegex = /getElementById\s*\(\s*["']([^"']+)["']\s*\)/g;
    while ((m = getByIdRegex.exec(code)) !== null) {
      const id = m[1];
      if (!idSet.has(id) && !allow.has(id)) {
        reportError(`${rel}: HTML に存在しない id を参照しています: ${id}`);
      }
    }
  }

  // ローカルの script / css / img 参照の存在確認
  const scriptSrcs = [];
  const refRegex =
    /<(?:script|img)\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>|<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  while ((m = refRegex.exec(html)) !== null) {
    const ref = m[1] || m[2];
    if (!ref || /^https?:\/\//i.test(ref) || /^data:/i.test(ref)) continue;
    const cleanRef = ref.split("?")[0].split("#")[0].replace(/^\.\//, "");
    const target = path.join(appPath, cleanRef);
    if (!fs.existsSync(target)) {
      reportError(`HTML が参照するファイルが存在しません: ${cleanRef}`);
    }
    if (cleanRef.endsWith(".js")) {
      scriptSrcs.push(cleanRef.replace(/\\/g, "/"));
    }
  }

  for (const file of jsFiles) {
    const relToApp = path.relative(appPath, file).replace(/\\/g, "/");
    if (!scriptSrcs.includes(relToApp)) {
      reportError(`app 内の JS が HTML から読み込まれていません: ${relToApp}`);
    }
  }
}

function checkScriptOrder(html) {
  const srcs = [];
  const scriptRegex = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let m;
  while ((m = scriptRegex.exec(html)) !== null) {
    const ref = m[1];
    if (!/^https?:\/\//i.test(ref)) {
      srcs.push(
        ref
          .split("?")[0]
          .split("#")[0]
          .replace(/\\/g, "/")
          .replace(/^\.\//, ""),
      );
    }
  }
  for (const [first, second] of CONFIG.scriptOrder) {
    const i1 = srcs.indexOf(first);
    const i2 = srcs.indexOf(second);
    if (i1 !== -1 && i2 !== -1 && i1 > i2) {
      reportError(
        `スクリプトの読み込み順が不正です: ${first} は ${second} より前に読み込んでください`,
      );
    }
  }
}

function checkJsSyntax(jsFiles) {
  for (const file of jsFiles) {
    try {
      execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    } catch (e) {
      reportError(
        `構文エラー: ${path.relative(CONFIG.rootDir, file)}\n${e.stderr || e.message}`,
      );
    }
  }
}

function checkForbiddenGlobals(jsFiles) {
  for (const file of jsFiles) {
    const rel = path.relative(CONFIG.rootDir, file);
    const code = stripJsComments(fs.readFileSync(file, "utf8"));
    for (const name of CONFIG.forbiddenGlobals) {
      const re = new RegExp(`^(?:var|let|const|function)\\s+${name}\\b`, "m");
      if (re.test(code)) {
        reportError(
          `${rel}: window のプロパティと同名のグローバル宣言は禁止です: ${name}`,
        );
      }
    }
  }
}

function collectPolyfillCoverage(appPath, jsFiles) {
  const polyfillSources = [];
  if (CONFIG.polyfillFile) {
    const primary = path.join(appPath, CONFIG.polyfillFile);
    if (fs.existsSync(primary)) {
      polyfillSources.push(stripJsComments(fs.readFileSync(primary, "utf8")));
    }
  }
  for (const file of jsFiles) {
    const base = path.basename(file).toLowerCase();
    if (base.includes("polyfill")) {
      const text = stripJsComments(fs.readFileSync(file, "utf8"));
      if (!polyfillSources.includes(text)) {
        polyfillSources.push(text);
      }
    }
  }
  const combined = polyfillSources.join("\n");
  return (pat) => {
    if (!combined) return false;
    const tokens = pat.polyfillTokens || [pat.label];
    return tokens.some((tok) => combined.includes(tok));
  };
}

function checkBrowserBaseline(appPath, jsFiles, cssFiles) {
  const isPolyfilled = collectPolyfillCoverage(appPath, jsFiles);
  for (const file of jsFiles) {
    const rel = path.relative(CONFIG.rootDir, file);
    const code = stripJsComments(fs.readFileSync(file, "utf8"));
    for (const pat of CONFIG.forbiddenJsPatterns) {
      if (pat.regex.test(code) && !isPolyfilled(pat)) {
        reportError(
          `${rel}: 対応ブラウザより新しい JS 機能 (${pat.label}) が含まれています`,
        );
      }
    }
  }
  for (const file of cssFiles) {
    const rel = path.relative(CONFIG.rootDir, file);
    const css = stripCssComments(fs.readFileSync(file, "utf8"));
    for (const pat of CONFIG.forbiddenCssPatterns) {
      if (pat.regex.test(css)) {
        reportError(
          `${rel}: 対応ブラウザより新しい CSS 機能 (${pat.label}) が含まれています`,
        );
      }
    }
  }
}

function checkVersionMatch(html) {
  if (!CONFIG.versionElementId) return;
  const pkg = JSON.parse(
    fs.readFileSync(path.join(CONFIG.rootDir, "package.json"), "utf8"),
  );
  const re = new RegExp(
    `id\\s*=\\s*["']${CONFIG.versionElementId}["'][^>]*>([^<]+)<`,
  );
  const m = re.exec(html);
  if (m && m[1].trim().replace(/^v/, "") !== pkg.version) {
    reportError(
      `画面のバージョン (${m[1].trim()}) と package.json (${pkg.version}) が一致しません`,
    );
  }
}

function checkGitattributes() {
  const attrPath = path.join(CONFIG.rootDir, ".gitattributes");
  if (!fs.existsSync(attrPath)) {
    reportError(".gitattributes が見つかりません");
    return;
  }
  const lines = fs.readFileSync(attrPath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    const target = parts[0].replace(/\/$/, "");
    if (
      parts.includes("export-ignore") &&
      CONFIG.protectedFromExportIgnore.includes(target)
    ) {
      reportError(
        `.gitattributes で ${target} を export-ignore にしてはいけません`,
      );
    }
  }
}

main();
