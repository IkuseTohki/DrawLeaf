# 要件定義仕様書 (Requirements Specification Draft)

> **[制約アンカー]**  
> 本ドキュメントのすべての要件は、[00_system_constitution.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/00_system_constitution.md) の絶対制約（オフライン、審査最小化、CLI/GUI分離、デュアルユース）に準拠します。

---

## 1. 全体概要 & ワークフロー

DrawLeafは、メソッド呼び出しグラフとCRUDデータフローの可視化・モデリングツールです。  
「CLI解析エンジン」と「GUIエディタ」の2層構造で構成されます。

```
【ユースケースA: 既存プロジェクト分析】
  ソースコード ──► [ CLI解析ツール ] ──► 中間データ (JSON) ──► [ GUIエディタ ] で可視化・追記

【ユースケースB: 新規設計モデリング】
  設計者の入力 ────────────────────────► [ GUIエディタ ] ──► 中間データ (JSON) として保存・設計書化
```

---

## 2. 機能要件 (Functional Requirements)

### 2.1 CLI解析ツール (`drawleaf-cli`)

- **F-CLI-01: ソースコード走査**:
  - 指定されたディレクトリ配下の対象ソースコードを探索・走査する。
- **F-CLI-02: メソッド・関数定義の抽出**:
  - クラス/モジュール名、メソッド/関数名、シグネチャ、ファイルパス、行番号を抽出する。
- **F-CLI-03: 呼び出し関係の抽出**:
  - メソッド内部で呼び出している別メソッド（Callee）を検出し、呼び出しエッジを生成する。
- **F-CLI-04: データのCRUD操作箇所の抽出**:
  - DBアクセス、ORM呼び出し、SQL実行箇所、リポジトリ層の操作を識別し、対象エンティティ（テーブル）に対する操作種別（Create / Read / Update / Delete）をマッピングする。
- **F-CLI-05: 中間JSON出力**:
  - 抽出したノード、エッジ、エンティティ、CRUDマトリクス情報を標準JSON形式で出力する。
- **F-CLI-06: ローカルサーバー起動モード**:
  - オプションにより、内蔵Webサーバーを起動してブラウザGUIを自動的に立ち上げる。

### 2.2 中間データフォーマット (JSON Schema Draft)

GUIとCLIが共有する共通データモデル（詳細は [02_domain_data_model.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/02_domain_data_model.md) を参照）。

```json
{
  "version": "1.0",
  "meta": { "projectName": "SampleApp", "updatedAt": "2026-11-15T00:00:00Z" },
  "layers": [
    {
      "id": "layer_ctrl",
      "name": "Controller",
      "order": 1,
      "color": {
        "background": "#dbeafe",
        "border": "#2563eb",
        "text": "#1e3a8a"
      }
    },
    {
      "id": "layer_svc",
      "name": "Service",
      "order": 2,
      "color": {
        "background": "#dcfce7",
        "border": "#16a34a",
        "text": "#14532d"
      }
    }
  ],
  "entities": [
    {
      "id": "tbl_users",
      "name": "users",
      "logicalName": "ユーザーテーブル",
      "columns": [
        {
          "id": "user_id",
          "name": "user_id",
          "logicalName": "ユーザーID",
          "isPrimaryKey": true
        },
        { "id": "email", "name": "email", "logicalName": "メールアドレス" },
        { "id": "status", "name": "status", "logicalName": "ステータス" },
        { "id": "updated_at", "name": "updated_at", "logicalName": "更新日時" }
      ]
    }
  ],
  "nodes": [
    {
      "id": "pkg.UserService.UpdateStatus",
      "name": "UpdateStatus",
      "container": "UserService",
      "layer": "layer_svc",
      "kind": "method"
    }
  ],
  "callEdges": [],
  "crudEdges": [
    {
      "id": "crud_update_status_users",
      "nodeId": "pkg.UserService.UpdateStatus",
      "entityId": "tbl_users",
      "actions": [
        {
          "type": "READ",
          "columns": ["user_id", "status"],
          "condition": "user_id = ?"
        },
        {
          "type": "UPDATE",
          "columns": ["status", "updated_at"],
          "condition": "user_id = ? AND status = 'ACTIVE'"
        }
      ]
    }
  ],
  "layout": {
    "positions": {
      "pkg.UserService.UpdateStatus": { "x": 100, "y": 200 },
      "tbl_users": { "x": 400, "y": 200 }
    }
  }
}
```

### 2.3 GUIエディタ (`drawleaf-gui`)

- **F-GUI-01: 中間JSONのロード & セーブ**:
  - ローカルのJSONファイルを読み込んで描画し、編集結果をJSONとしてダウンロード/保存できる。
- **F-GUI-02: コールグラフの視覚化**:
  - メソッド間の呼び出し関係を有向グラフ（ノード＆エッジ）で表示する。階層レイアウト対応。
- **F-GUI-03: CRUD関連の視覚化（デュアル表示）**:
  - **グラフ表示モード**: メソッドノードとエンティティノードを接続し、C/R/U/Dバッジを表示。
  - **CRUDマトリクス表示モード**: 行=メソッド、列=エンティティのグリッドでCRUD記号を一覧表示。
- **F-GUI-04: 手動編集・モデリング機能**:
  - ノードの追加、名前変更、削除。
  - エッジ（呼び出し・CRUD関係）の接続、切断。
  - ノードのドラッグ移動と座標保持。
- **F-GUI-05: フィルタリング & 探索**:
  - パッケージ/レイヤーでの絞り込み、特定メソッドを起点とする上流/下流トレーサビリティ表示。
- **F-GUI-06: エクスポート**:
  - 表示中の図を画像（SVGまたはPNG）としてローカル保存する機能。
- **F-GUI-07: プロジェクト別レイヤー定義**:
  - プロジェクトの設計規約に応じたレイヤー（例: Controller/Service/Repository, UseCase/Domain/Infra 等）の自由な追加・順序（階層レベル）・カラー設定。
  - レイヤー順序に基づく階層型自動レイアウトの支援。

---

## 3. 非機能要件 (Non-Functional Requirements)

- **N-01: 完全オフライン保証**: インターネット未接続のサンドボックス環境で全機能が動作すること。
- **N-02: 依存性審査の極小化**:
  - CLI: 外部依存ゼロ（Go標準ライブラリのみ）。
  - GUI: 外部JSライブラリは審査対象を最大1ファイル（minified JS）に抑制、または完全自作。
- **N-03: ポータビリティ**: Windows環境等で管理者権限やインストーラ不要で単一バイナリ（exe）の配置のみで稼働すること。
- **N-04: レスポンス性能**: 1,000ノード、3,000エッジ程度の規模でブラウザ描画や操作がストレスなく動作すること。

---

## 4. アーキテクチャ決定ログ (ADR)

### ADR-01: 実装言語としての「Go」の採択

- **背景**: 完全オフライン、ツールの導入審査が厳しい環境。
- **検討した選択肢**: Go, C# (.NET), Python, Node.js
- **決定**: **Go** を採択。
- **理由**:
  - 単一バイナリ（exe）にビルド可能で、配布先に追加ランタイムや設定が一切不要。
  - 標準ライブラリ（`net/http`, `embed`, `encoding/json`）だけでローカルWebサーバー内蔵CLIを外部依存ゼロで構築可能。

### ADR-02: GUIの提供形態としての「組み込みローカルWeb（ブラウザ）」の採択

- **背景**: VS Codeのバージョンが古く環境ごとに異なる可能性があり、IDE専用拡張はリスクが高い。またデスクトップアプリ用フレームワーク（Electron等）は依存パッケージの審査が困難。
- **決定**: **GoバイナリにHTML/JS/CSSを内包し、ブラウザで開く方式** を採択。
- **理由**:
  - OS標準のブラウザを利用するため、追加導入審査が最小化できる。
  - 将来VS Codeが新しくなった場合でも、Webviewに同じHTMLを移植しやすい。

---

## 5. 次の検討・決定事項 (Pending Decisions)

1. **CLIの解析対象言語**:
   - 初期のCLI解析対象とするプログラミング言語（Java, C#, Go, Python, TypeScript等）と、CRUD判定のルール（SQL文字列、アノテーション、ORMメソッド等）。
2. **GUI描画エンジンの確定**:
   - `vis-network.min.js`（1ファイル審査持ち込み）を採用するか、それとも完全自作SVGで審査ゼロを目指すか。
