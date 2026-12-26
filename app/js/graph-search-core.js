(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root && root.DrawLeaf) {
    root.DrawLeaf.searchCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createMatcher(query, options = {}) {
    const trimmed = typeof query === "string" ? query.trim() : "";
    if (!trimmed) return null;

    const matchCase = Boolean(options.matchCase);
    const useRegex = Boolean(options.useRegex);
    const flags = matchCase ? "" : "i";

    try {
      if (useRegex) {
        const regex = new RegExp(trimmed, flags);
        return {
          query: trimmed,
          matchCase,
          useRegex: true,
          isInvalidRegex: false,
          test(value) {
            if (value === undefined || value === null) return false;
            regex.lastIndex = 0;
            return regex.test(String(value));
          },
        };
      }

      if (trimmed.includes("*") || trimmed.includes("?")) {
        const pattern = trimmed.replace(/[.*+?^${}()|[\]\\]|./g, (ch) => {
          if (ch === "*") return ".*";
          if (ch === "?") return ".";
          if (/[.*+?^${}()|[\]\\]/.test(ch)) return `\\${ch}`;
          return ch;
        });
        const regex = new RegExp(pattern, flags);
        return {
          query: trimmed,
          matchCase,
          useRegex: false,
          isInvalidRegex: false,
          test(value) {
            if (value === undefined || value === null) return false;
            regex.lastIndex = 0;
            return regex.test(String(value));
          },
        };
      }

      const needle = matchCase ? trimmed : trimmed.toLowerCase();
      return {
        query: trimmed,
        matchCase,
        useRegex: false,
        isInvalidRegex: false,
        test(value) {
          if (value === undefined || value === null) return false;
          const haystack = matchCase
            ? String(value)
            : String(value).toLowerCase();
          return haystack.includes(needle);
        },
      };
    } catch (_e) {
      return {
        query: trimmed,
        matchCase,
        useRegex,
        isInvalidRegex: true,
        test() {
          return false;
        },
      };
    }
  }

  /**
   * 要素配列を検索し、一致結果とID一覧を返す（DOM / vis 非依存）
   *
   * @param {Array<Object>} items
   * @param {string} query
   * @param {Object} [options]
   * @param {boolean} [options.matchCase=false]
   * @param {boolean} [options.useRegex=false]
   * @param {(item: Object, matcher: Object) => (Object|null)} [options.matchItem]
   */
  function searchItems(items, query, options = {}) {
    const matcher = createMatcher(query, options);
    if (!matcher) {
      return {
        query: "",
        isInvalidRegex: false,
        results: [],
        matchedIds: [],
      };
    }

    if (matcher.isInvalidRegex) {
      return {
        query: matcher.query,
        isInvalidRegex: true,
        results: [],
        matchedIds: [],
      };
    }

    const list = Array.isArray(items) ? items : [];
    const results = [];
    const matchedIds = [];

    const defaultMatch = (item) => {
      const fields = Array.isArray(item.searchFields) ? item.searchFields : [];
      for (const field of fields) {
        if (!field || field.value === undefined || field.value === null)
          continue;
        if (matcher.test(field.value)) {
          return {
            id: item.id,
            kind: item.kind || "item",
            title: item.title || String(item.id),
            sub: item.sub || "",
            reason:
              typeof field.reason === "function"
                ? field.reason(field.value)
                : field.reason || String(field.value),
          };
        }
      }
      return null;
    };

    const matchItem =
      typeof options.matchItem === "function"
        ? options.matchItem
        : defaultMatch;

    for (const item of list) {
      if (!item) continue;
      const hit = matchItem(item, matcher);
      if (hit) {
        results.push(hit);
        if (hit.id !== undefined && hit.id !== null) {
          matchedIds.push(hit.id);
        }
      }
    }

    return {
      query: matcher.query,
      isInvalidRegex: false,
      results,
      matchedIds,
    };
  }

  return {
    createMatcher,
    searchItems,
  };
});
