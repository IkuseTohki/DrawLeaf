"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const searchCore = require(
  path.resolve(__dirname, "../app/js/graph-search-core.js"),
);

describe("graph-search-core", () => {
  describe("createMatcher", () => {
    test("空文字や空白のみのクエリは null を返す", () => {
      assert.equal(searchCore.createMatcher(""), null);
      assert.equal(searchCore.createMatcher("   "), null);
      assert.equal(searchCore.createMatcher(null), null);
    });

    test("部分一致と matchCase オプションが機能する", () => {
      const insensitive = searchCore.createMatcher("user", {
        matchCase: false,
      });
      assert.equal(insensitive.isInvalidRegex, false);
      assert.equal(insensitive.test("UserService"), true);
      assert.equal(insensitive.test("OrderService"), false);
      assert.equal(insensitive.test(null), false);

      const sensitive = searchCore.createMatcher("User", { matchCase: true });
      assert.equal(sensitive.test("UserService"), true);
      assert.equal(sensitive.test("userService"), false);
    });

    test("ワイルドカード (*, ?) を部分一致で解釈できる", () => {
      const matcher = searchCore.createMatcher("User*");
      assert.equal(matcher.isInvalidRegex, false);
      assert.equal(matcher.useRegex, false);
      assert.equal(matcher.test("UserService"), true);
      assert.equal(matcher.test("getUserService"), true);
      assert.equal(matcher.test("OrderService"), false);

      const single = searchCore.createMatcher("v?.0");
      assert.equal(single.isInvalidRegex, false);
      assert.equal(single.test("v1.0"), true);
      assert.equal(single.test("xv1.0y"), true);
      assert.equal(single.test("v2.1"), false);
    });

    test("正規表現と不正な正規表現の検出が機能する", () => {
      const valid = searchCore.createMatcher("^User(Service|Repo)$", {
        useRegex: true,
        matchCase: true,
      });
      assert.equal(valid.isInvalidRegex, false);
      assert.equal(valid.useRegex, true);
      assert.equal(valid.test("UserService"), true);
      assert.equal(valid.test("userservice"), false);

      const invalid = searchCore.createMatcher("[unclosed", { useRegex: true });
      assert.equal(invalid.isInvalidRegex, true);
      assert.equal(invalid.test("anything"), false);
    });
  });

  describe("searchItems", () => {
    test("空クエリや不正な正規表現は空の結果を返す", () => {
      const items = [
        {
          id: "doc_1",
          searchFields: [{ value: "Architecture", reason: "タイトル一致" }],
        },
      ];

      assert.deepEqual(searchCore.searchItems(items, "   "), {
        query: "",
        isInvalidRegex: false,
        results: [],
        matchedIds: [],
      });

      assert.deepEqual(
        searchCore.searchItems(items, "(broken", { useRegex: true }),
        {
          query: "(broken",
          isInvalidRegex: true,
          results: [],
          matchedIds: [],
        },
      );
    });

    test("既定の searchFields 照合は先頭フィールドから優先して一致理由を返す", () => {
      const docs = [
        {
          id: "doc_spec",
          kind: "document",
          title: "認証設計書",
          sub: "v2.0",
          searchFields: [
            { value: "認証設計書", reason: (v) => `タイトル: ${v}` },
            { value: "OAuth2 / JWT", reason: (v) => `概要: ${v}` },
          ],
        },
        {
          id: "doc_guide",
          kind: "document",
          title: "運用手順書",
          sub: "v1.0",
          searchFields: [
            { value: "運用手順書", reason: "タイトル一致" },
            { value: "トークン更新", reason: (v) => `要約: ${v}` },
          ],
        },
      ];

      const res = searchCore.searchItems(docs, "認証");
      assert.equal(res.isInvalidRegex, false);
      assert.deepEqual(res.matchedIds, ["doc_spec"]);
      assert.deepEqual(res.results, [
        {
          id: "doc_spec",
          kind: "document",
          title: "認証設計書",
          sub: "v2.0",
          reason: "タイトル: 認証設計書",
        },
      ]);

      const subHit = searchCore.searchItems(docs, "トークン");
      assert.deepEqual(subHit.matchedIds, ["doc_guide"]);
      assert.equal(subHit.results[0].reason, "要約: トークン更新");
    });

    test("カスタム matchItem コールバックでドメイン固有の結果を生成できる", () => {
      const items = [
        { id: "n1", name: "findUser", layer: "Service" },
        { id: "n2", name: "saveOrder", layer: "Repository" },
      ];

      const res = searchCore.searchItems(items, "Service", {
        matchItem(item, matcher) {
          if (!matcher.test(item.layer)) return null;
          return {
            id: item.id,
            kind: "method",
            title: item.name,
            sub: item.layer,
            reason: `レイヤー: ${item.layer}`,
          };
        },
      });

      assert.deepEqual(res.matchedIds, ["n1"]);
      assert.equal(res.results[0].reason, "レイヤー: Service");
    });
  });
});
