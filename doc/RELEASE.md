# リリース手順

1. `package.json` の `version` を更新する。
2. 変更をコミットし、`v<version>` のタグを付けて push する（例: `git tag v0.1.0 && git push origin v0.1.0`）。
3. GitHub Actions（`release.yml`）が `npm ci` → タグ一致確認 → `npm run verify` → ZIP 作成 → GitHub Release 作成を実行する。
4. **注意**: 公開済みのタグ名は使い回さない。
