/**
 * jsdom で DrawLeaf を起動するテストヘルパー
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const ROOT_DIR = path.resolve(__dirname, "../..");
const APP_DIR = path.join(ROOT_DIR, "app");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function plain(obj) {
  return JSON.parse(JSON.stringify(obj));
}

async function loadApp({ storage = {}, confirm = () => true, setup } = {}) {
  const html = fs.readFileSync(path.join(APP_DIR, "index.html"), "utf8");
  const errors = [];
  const alerts = [];
  const confirms = [];

  const dom = new JSDOM(html, {
    url: "http://localhost:8000/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
    beforeParse(window) {
      // 古いブラウザ相当の環境で確認するため structuredClone 等は補わない
      window.alert = (msg) => alerts.push(String(msg));
      window.confirm = (msg) => {
        confirms.push(String(msg));
        return Boolean(confirm(msg));
      };
      // localStorage の初期値を投入
      Object.entries(storage).forEach(([k, v]) => {
        window.localStorage.setItem(
          k,
          typeof v === "string" ? v : JSON.stringify(v),
        );
      });
      // jsdom には canvas がないため、vis-network が落ちないよう最小のモックを提供
      window.vis = window.vis || {
        DataSet: class {
          constructor(items = []) {
            this._map = new Map(items.map((i) => [i.id, i]));
          }
          add(x) {
            (Array.isArray(x) ? x : [x]).forEach((i) => this._map.set(i.id, i));
          }
          update(x) {
            (Array.isArray(x) ? x : [x]).forEach((i) =>
              this._map.set(i.id, { ...this._map.get(i.id), ...i }),
            );
          }
          remove(x) {
            (Array.isArray(x) ? x : [x]).forEach((id) => this._map.delete(id));
          }
          clear() {
            this._map.clear();
          }
          get(id) {
            return id ? this._map.get(id) : Array.from(this._map.values());
          }
        },
        Network: class {
          on() {}
          setOptions() {}
          fit() {}
          focus() {}
          moveTo() {}
          redraw() {}
          selectNodes() {}
          selectEdges() {}
          unselectAll() {}
          getSelectedNodes() {
            return [];
          }
          getSelectedEdges() {
            return [];
          }
          getPosition() {
            return { x: 0, y: 0 };
          }
          getViewPosition() {
            return { x: 0, y: 0 };
          }
          getScale() {
            return 1;
          }
          getNodeAt() {
            return null;
          }
          getEdgeAt() {
            return null;
          }
          DOMtoCanvas(p) {
            return p;
          }
        },
      };
      if (typeof setup === "function") setup(window);
    },
  });

  const { window } = dom;
  window.addEventListener("error", (ev) => errors.push(ev.error || ev.message));

  // HTML の <script src> の並びをそのまま読み込み順にする
  const scriptSrcs = Array.from(window.document.querySelectorAll("script[src]"))
    .map((el) => el.getAttribute("src"))
    .filter((src) => src && !/^https?:\/\//i.test(src));

  for (const src of scriptSrcs) {
    const cleanSrc = src.split("?")[0].split("#")[0].replace(/^\.\//, "");
    // jsdom 環境ではモックの window.vis を維持するため vis-network.min.js を読み込まない
    if (cleanSrc === "js/vis-network.min.js") continue;
    const full = path.join(APP_DIR, cleanSrc);
    const code = fs.readFileSync(full, "utf8");
    // クラシックスクリプトのトップレベル const / let は eval の外に出ないため var に置換する
    const evalCode = code.replace(/^(const|let)\s+/gm, "var ");
    try {
      window.eval(evalCode);
    } catch (e) {
      errors.push(e);
    }
  }

  // jsdom が非同期に発火する本来の DOMContentLoaded を待つ（手動発火はしない）
  if (window.document.readyState === "loading") {
    await new Promise((resolve) =>
      window.document.addEventListener("DOMContentLoaded", resolve, {
        once: true,
      }),
    );
  }
  await sleep(0);

  return {
    dom,
    window,
    document: window.document,
    errors,
    alerts,
    confirms,
    $: (id) => window.document.getElementById(id),
    fire: (el, type, init = {}) =>
      el.dispatchEvent(
        new window.Event(type, { bubbles: true, cancelable: true, ...init }),
      ),
    sleep,
    plain,
  };
}

module.exports = { loadApp, sleep, plain };
