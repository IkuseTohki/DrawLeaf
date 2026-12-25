const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

function readStyleCss() {
  const candidates = ["style.css", "app/css/style.css", "app/style.css"];
  for (const rel of candidates) {
    const abs = path.resolve(process.cwd(), rel);
    if (fs.existsSync(abs)) {
      return fs.readFileSync(abs, "utf8");
    }
  }
  throw new Error("style.css not found");
}

test("マトリクスCSSが中央揃え・コンテンツ幅・狭幅スクロールに対応する", () => {
  const css = readStyleCss();

  assert.match(css, /#matrix-view\s*\{[^}]*align-items:\s*center/i);
  assert.match(css, /\.matrix-card\s*\{[^}]*width:\s*fit-content/i);
  assert.match(css, /\.matrix-card\s*\{[^}]*overflow(?:-x)?:\s*auto/i);
  assert.match(css, /\.matrix-table\s*\{[^}]*width:\s*max-content/i);
  assert.match(css, /\.matrix-table\s*\{[^}]*table-layout:\s*auto/i);
  assert.match(
    css,
    /\.matrix-table\s+th,\s*\.matrix-table\s+td\s*\{[^}]*white-space:\s*nowrap/i,
  );
  assert.match(css, /@media\s*\(max-width:\s*640px\)/i);
});

test("マトリクスの sticky ヘッダーと右側表示切替パネルのスタイルが定義されている", () => {
  const css = readStyleCss();

  assert.match(css, /\.matrix-table\s+thead\s+th\s*\{[^}]*position:\s*sticky/i);
  assert.match(
    css,
    /\.matrix-table\s+tbody\s+td:first-child\s*\{[^}]*position:\s*sticky/i,
  );
  assert.match(css, /\.matrix-visibility-drawer\s*\{[^}]*display:\s*none/i);
  assert.match(
    css,
    /\.matrix-visibility-drawer\.open\s*\{[^}]*display:\s*flex/i,
  );
});
