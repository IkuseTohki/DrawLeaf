# DrawLeaf 開発基盤セットアップ手順書（Windows 向け）

この手順書では、コマンドを手入力せずにバッチファイル（`.bat`）のダブルクリックだけで環境構築・検証ができる手順をまとめています。

## 1. Node.js 22 以上をインストール（初回のみ）
1. [Node.js 公式サイト](https://nodejs.org/) から **LTS 版（22 以上）** のインストーラをダウンロードして実行します。
2. インストールが完了したら、PC（または開いているウィンドウ）を再起動します。

## 2. セットアップを実行
1. `drawleaf-foundation.zip` を任意のフォルダに展開します。
2. フォルダ内の **`setup.bat`** をダブルクリックします。
   - `npm install`（`jsdom` / `prettier` のインストールと `package-lock.json` 生成）
   - `npm run format`（JS の整形）
   - `npm run verify`（静的チェック・整形チェック・テスト）
   が自動で順に実行されます。

> **注意（初回に `check` が止まる場合）**
> 既存の `app/js/main.js` で使われている `structuredClone` など、対応ブラウザ（Chrome/Edge 88）より新しい機能が `npm run check` で検出されます。これは検査が正しく機能しているサインですので、エラー内容を確認の上で `JSON.parse(JSON.stringify(...))` 等へ置き換えてください。

## 3. 日常の操作（ダブルクリックのみ）
- **検証したいとき**: `verify.bat` をダブルクリック
- **ブラウザで開きたいとき**: `serve.bat` をダブルクリック → `http://localhost:8000` を開く
