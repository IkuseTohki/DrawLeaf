/**
 * レガシーブラウザ (Edge 92等) 向け Polyfill
 * vis-network 内部で使用される ES2022/ES2023 API を補完します。
 */
(function () {
  if (!Array.prototype.toReversed) {
    Array.prototype.toReversed = function () {
      return this.slice().reverse();
    };
  }
  if (!Array.prototype.toSorted) {
    Array.prototype.toSorted = function (compareFn) {
      return this.slice().sort(compareFn);
    };
  }
  if (!Array.prototype.toSpliced) {
    Array.prototype.toSpliced = function (start, deleteCount, ...items) {
      const copy = this.slice();
      copy.splice(start, deleteCount, ...items);
      return copy;
    };
  }
  if (!Array.prototype.with) {
    Array.prototype.with = function (index, value) {
      const copy = this.slice();
      const actualIndex = index < 0 ? copy.length + index : index;
      copy[actualIndex] = value;
      return copy;
    };
  }
  if (!Array.prototype.findLast) {
    Array.prototype.findLast = function (predicate, thisArg) {
      for (let i = this.length - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) return this[i];
      }
      return undefined;
    };
  }
  if (!Array.prototype.findLastIndex) {
    Array.prototype.findLastIndex = function (predicate, thisArg) {
      for (let i = this.length - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) return i;
      }
      return -1;
    };
  }
  if (!Object.hasOwn) {
    Object.hasOwn = function (obj, prop) {
      if (obj === null || obj === undefined) {
        throw new TypeError("Cannot convert undefined or null to object");
      }
      return Object.prototype.hasOwnProperty.call(obj, prop);
    };
  }
  if (typeof structuredClone !== "function") {
    window.structuredClone = function (obj) {
      return JSON.parse(JSON.stringify(obj));
    };
  }
  // crypto.randomUUID (Chrome/Edge 92+, Firefox 95+, Safari 15.4+)
  // HTTP 環境（非セキュアコンテキスト）でも randomUUID が存在しない場合があるため補完する
  if (typeof globalThis.crypto === "undefined") {
    globalThis.crypto = {};
  }
  if (typeof globalThis.crypto.randomUUID !== "function") {
    globalThis.crypto.randomUUID = function randomUUID() {
      var bytes = new Uint8Array(16);
      if (typeof globalThis.crypto.getRandomValues === "function") {
        globalThis.crypto.getRandomValues(bytes);
      } else {
        for (var i = 0; i < 16; i++) {
          bytes[i] = Math.floor(Math.random() * 256);
        }
      }
      // RFC 4122 version 4
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;

      var hex = [];
      for (var j = 0; j < 16; j++) {
        hex.push((bytes[j] + 0x100).toString(16).slice(1));
      }
      return (
        hex[0] +
        hex[1] +
        hex[2] +
        hex[3] +
        "-" +
        hex[4] +
        hex[5] +
        "-" +
        hex[6] +
        hex[7] +
        "-" +
        hex[8] +
        hex[9] +
        "-" +
        hex[10] +
        hex[11] +
        hex[12] +
        hex[13] +
        hex[14] +
        hex[15]
      );
    };
  }
})();
