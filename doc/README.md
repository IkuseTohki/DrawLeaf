# DrawLeaf 要件定義 & 設計ドキュメント

DrawLeaf（メソッド呼び出し関係・データCRUD可視化ツール）の仕様書および設計資料のインデックスです。

---

## 1. ドキュメント構成

| ファイル名                                                                                                                | 役割 / 概要                                                                                                     |
| :------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------- |
| [00_system_constitution.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/00_system_constitution.md)                   | **最上位原則 & 不変制約**<br>オフライン、審査制、CLI/GUI分離、デュアルユース原則                                |
| [01_requirements_draft.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/01_requirements_draft.md)                     | **要件定義仕様書 (ドラフト)**<br>機能要件、非機能要件、中間データ仕様、ADR（意思決定ログ）                      |
| [02_domain_data_model.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/02_domain_data_model.md)                       | **ドメインデータモデル仕様書 (中間JSON)**<br>データ構造定義、vis-networkとの双方向同期・ラウンドトリップ仕様    |
| [03_gui_ui_ux_spec.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/03_gui_ui_ux_spec.md)                             | **GUIツール UI/UX仕様書**<br>3カラム画面構成、エッジ接続CRUDモーダル、グラフ/マトリクスデュアル表示             |
| [04_ubiquitous_language_glossary.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/04_ubiquitous_language_glossary.md) | **ユビキタス言語定義書 (用語集)**<br>DDDに倣った概念・コード識別子・混同防止の厳密な対応表                      |
| [05_v1_roadmap_and_decisions.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/05_v1_roadmap_and_decisions.md) | **正式版（v1.0）決定事項・未決事項トラッカー**<br>確定済み仕様と、これから詰めるべき未決テーマの進行管理            |
| [ai_requirements_best_practices.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/ai_requirements_best_practices.md)   | **AI協調ベストプラクティス & 精度維持ガイド**<br>文脈ドリフト防止、セクション切り替え時のゲートキーパー検証規約 |

---

## 2. 検討ステータス (Status & Backlog)

- [x] 全体方針策定（CLI解析とGUIエディタの分離、デュアルユース対応）
- [x] 環境制約の定義（完全オフライン、審査最小化、古いVS Codeへの非依存）
- [x] コア技術スタックの選定（Go言語によるシングルバイナリ + ブラウザ内包UI）
- [x] AI要件定義ベストプラクティス及び精度維持メカニズムの構築
- [x] GUI描画ライブラリの評価・方針整理（vis-network.min.js）
- [x] 中間データ（JSON）ドメインモデル & 双方向変換仕様（v1.0）
- [x] GUI最小動作プロトタイプ作成 (新規作成・配置・JSON保存・再読込 PoC)
- [x] **GUIツールの画面設計 & 編集ワークフロー（UI/UX仕様 v1.0）**
- [x] **プロトタイプの拡張実装（テーブル追加・エッジ接続CRUD・マトリクス表示 v2 PoC）**
- [ ] **CLIツールの要件定義（解析対象言語、AST解析、CRUD自動抽出ルール）** (Next)
