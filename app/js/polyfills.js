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
})();
