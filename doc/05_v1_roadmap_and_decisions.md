# 正式版（v1.0）決定事項・未決事項トラッカー

> **[位置づけ]**  
> DrawLeaf 正式版（v1.0 GUIエディタ）に向けて、確定した仕様と未確定の論点を管理し、1つずつ仕様を固めるためのドキュメントです。

---

## 1. 決定済み事項 (Decided)

| カテゴリ | 決定内容 | 備考 |
|:---|:---|:---|
| **配布・実行形態** | **ローカル完結HTMLアプリ（HTML + CSS + JS 分割構成）**<br>完全オフライン、`vis-network.min.js` 同梱、`file://` 直開き対応（非ESModule） | Edge 92 等向け Polyfill を維持 |
| **CLI解析ツール** | **一旦保留**（GUIモデリング機能の完成を優先） | 将来フェーズ（v1.1以降）で検討 |
| **全体デザイン** | **案B（キャンバスファースト）× ブルー系アクセント × 案D（純白グリッド＆角丸パステルカード）** | 下部フローティングドック＋右上フローティングインスペクター |
| **データモデル基盤** | `LogicNode`（method / property + 引数）、`DataEntity`、`CallEdge`（分岐・条件・引数）、`CrudEdge`（table / property）、`AnnotationItem`（note / callout / branch） | [02_domain_data_model.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/02_domain_data_model.md) に定義済み |
| **クラス定義の方針** | 物理的な `ClassDefinition` は持たず、`container` 名で動的グルーピングする | 将来のクラス図表示（Class View）へ対応 |
| **レイヤー管理・表示フィルタ** | ・表示切替：左ドロワーで👁️トグル<br>・設定（追加/編集/削除/順序/色）：専用ダイアログで操作<br>・削除禁止（ノード所属時は削除不可）<br>・色：プリセット中心＋詳細ピッカー<br>・自動整列のレイヤー連動は低優先 | [03_gui_ui_ux_spec.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/03_gui_ui_ux_spec.md) に詳細化 |
| **案BベースUIの細部** | ・右上カード：未選択時は完全非表示、検索時は結果一覧に自動切替<br>・プロジェクト名クリックでプロジェクト設定（レイヤー管理への導線も含む）<br>・下部ドックは要素追加＋接続のみ、フッター廃止、ショートカットはヘッダー`?`ホバー表示 | [03_gui_ui_ux_spec.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/03_gui_ui_ux_spec.md) セクション1に反映 |
| **ID払い出し & 再編集仕様** | ・ノード/テーブルIDは名称非依存の払い出しIDに変更（リネーム時も参照不変）<br>・メソッド/プロパティ/テーブルは右上インスペクターで直接編集（グラフ非表示の詳細メモ `description` も編集可能）<br>・CRUDエッジ再編集は設定モーダルを再利用 | [02_domain_data_model.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/02_domain_data_model.md)・[03_gui_ui_ux_spec.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/03_gui_ui_ux_spec.md) に反映 |
| **保存 & エクスポート** | ・JSON保存ファイル名：`プロジェクト名_YYYYMMDD_HHmmss.json`<br>・表示画面に応じた動的エクスポートメニュー（グラフ：PNG保存 / マトリクス：CSV保存＋クリップボードコピー） | [03_gui_ui_ux_spec.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/03_gui_ui_ux_spec.md) セクション8に反映 |
| **操作性・安全性** | ・Undo / Redo（`Ctrl+Z` / `Ctrl+Y`、スナップショット保持）<br>・右クリックコンテキストメニュー<br>・複数選択（一括移動・削除・カラー変更）<br>・未保存時の誤閉じ防止アラート（`beforeunload`）<br>・検索ヒット時は非表示レイヤーノードも一時表示（検索解除で復元） | [03_gui_ui_ux_spec.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/03_gui_ui_ux_spec.md) セクション9に反映 |

---

## 2. 未決事項・検討バックログ (Open Questions)

正式版（v1.0）に向けて、上から順番に仕様を確定していきます。

| No. | テーマ | ステータス | 主な検討ポイント |
|:---:|:---|:---:|:---|
| **1** | **レイヤー管理** | ✅ **確定** | 表示切替(ドロワー)と設定(ダイアログ)を分離、ノード所属時は削除禁止、プリセット＋詳細ピッカー |
| **2** | **案BベースUIの細部** | ✅ **確定** | オート非表示右上カード、プロジェクト名クリック設定、フッター廃止＋`?`ホバーショートカット |
| **3** | **既存要素の再編集** | ✅ **確定** | 払い出しID採用、ノード/テーブルはインスペクター直編集(詳細メモ付)、CRUDエッジはモーダル再利用 |
| **4** | **エクスポート機能** | ✅ **確定** | PNG画像、マトリクスCSV/コピー（表示画面切替）、JSON名「プロジェクト名+日時」 |
| **5** | **操作性・安全性** | ✅ **確定** | Undo/Redo、右クリックメニュー、複数選択一括操作、未保存誤閉じ防止(`beforeunload`) |
| **6** | **将来拡張（v1.1以降）** | 📌 保留 | クラス単位の囲み表示（Class View）、CLI解析ツール（`drawleaf-cli`） |
