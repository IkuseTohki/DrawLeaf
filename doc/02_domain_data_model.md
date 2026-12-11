# ドメインデータモデル仕様書 (中間JSON仕様)

> **[制約アンカー]**  
> 本仕様は、[00_system_constitution.md](file:///C:/Users/kiddy/OneDrive/Git/DrawLeaf/doc/00_system_constitution.md) の基本原則に準拠し、CLIとGUIの完全分離インターフェースとして機能します。

---

## 1. 設計思想と基本原則

### 1.1 双方向変換（Bi-directional Mapping & Round-trip 保証）

GUIツールにおいて、中間JSONと描画エンジン（vis-network等）の内部データは**双方向**に変換・同期されます。

```txt
[中間JSON (ドメインモデル)]
   │
   ├─ (1) Load / Deserialization: ドメイン要素から描画用ノード・エッジを構築
   ▼
[vis-network Canvas / DOM]
   │
   ├─ (2) Manipulation / Sync: ユーザーの操作（追加・編集・移動）を検知して同期
   ▼
[中間JSON (ドメインモデル)] ── (3) Export: 情報の欠落なくJSONとして出力
```

- **ラウンドトリップ完全性**: 中間JSONをGUIで読み込み、何も編集せずに保存した場合、元の情報が1ビットも失われない（不要な上書きや消落がない）こと。
- **未知フィールドの維持 (Preserve Unknown Fields)**: CLI側が将来追加した拡張プロパティ（例: 将来のメトリクスや型情報）をGUIツールが消去せずそのまま保持すること。

---

## 2. データ構造仕様 (Draft v1.0)

中間データ全体は単一のJSONオブジェクトで構成されます。

### 2.1 ルート構造

```typescript
interface DrawLeafDocument {
  version: "1.0";
  meta: ProjectMeta;
  layers?: LayerDefinition[]; // プロジェクト固有のレイヤー定義
  entities: DataEntity[];
  nodes: LogicNode[];
  callEdges: CallEdge[];
  crudEdges: CrudEdge[];
  annotations?: AnnotationItem[]; // メモ・吹き出し・分岐記号などの付属アイテム
  layout: LayoutState;
  customData?: Record<string, unknown>; // 将来の拡張・未知フィールド保持用
}
```

---

### 2.2 各エンティティの詳細定義

#### ① プロジェクトメタ情報 (`meta`)

```typescript
interface ProjectMeta {
  projectName: string;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  description?: string;
}
```

#### ② レイヤー定義 (`layers`)

プロジェクト固有のアーキテクチャ層（クリーンアーキテクチャ、MVC、DDD等）を定義する要素。

```typescript
interface LayerDefinition {
  id: string; // 一意の識別子 (例: "layer_usecase")
  name: string; // 表示名 (例: "UseCase", "Service")
  order: number; // 上流から下流への階層順序 (1: 最上流UI/Controller, 2: 業務ロジック, ...)
  color?: {
    background: string; // ノード背景色 (例: "#dcfce7")
    border: string; // 枠線色 (例: "#16a34a")
    text: string; // 文字色 (例: "#14532d")
  };
  description?: string; // レイヤーの責務説明
}
```

#### ③ データストア / エンティティ (`entities`)

DBテーブル、コレクション、外部データモデルを表す要素。カラム一覧（物理名・論理名・主キー等）を保持します。

```typescript
interface ColumnDefinition {
  id: string; // カラムIDまたは物理名 (例: "user_id")
  name: string; // 物理名 (例: "user_id")
  logicalName?: string; // 論理名 (例: "ユーザーID")
  dataType?: string; // データ型 (例: "VARCHAR(64)", "BIGINT")
  isPrimaryKey?: boolean; // 主キーフラグ
  description?: string; // カラム説明
}

interface NodeColor {
  background: string; // 背景色 (例: "#fee2e2")
  border?: string; // 枠線色 (例: "#ef4444")
  text?: string; // 文字色 (例: "#991b1b")
}

interface DataEntity {
  id: string; // 自動払い出しされる一意の識別子 (例: "ent_1732761234_a1b2" / 互換読み込み時は任意文字列可)
  name: string; // 物理名 (例: "users")
  logicalName?: string; // 論理名 (例: "ユーザーテーブル")
  description?: string; // 詳細メモ（グラフ上には表示せずインスペクターで編集・閲覧）
  group?: string; // スキーマ/DB名 (例: "auth_db")
  columns: ColumnDefinition[]; // カラム定義一覧
  color?: NodeColor; // 個別テーブルのカスタム色（指定時は標準色を上書き）
}
```

#### ④ ロジックノード (`nodes`)

メソッド、関数、APIエンドポイント、**クラスプロパティ（フィールド）** などを表す要素。

```typescript
interface ParameterDefinition {
  name: string; // 引数名 (例: "userId")
  type?: string; // 型名 (例: "string", "UserRequest")
  description?: string; // 説明
}

interface LogicNode {
  id: string; // 自動払い出しされる不変の一意ID (例: "node_1732761234_x9y8" / リネーム時も不変)
  name: string; // メソッド名またはフィールド名 (例: "CreateUser", "userId")
  container?: string; // 所属クラス/構造体/モジュール名 (例: "UserService")
  layer?: string; // 所属レイヤー (LayerDefinition.id を参照。例: "layer_service")
  kind: "method" | "function" | "endpoint" | "property";
  // kind の振る舞い定義:
  //   "method"   : クラスのメソッド。ラベルに "(引数)" を付与。
  //   "function" : トップレベル関数。ラベルに "(引数)" を付与。
  //   "endpoint" : APIエンドポイント。ラベルに "(引数)" を付与。
  //   "property" : クラスのフィールド/プロパティ。ラベルに "()" を付与しない。
  //                GUIではイタリック体・細枠線でメソッドと視覚的に区別する。
  parameters?: ParameterDefinition[]; // メソッド/関数の引数定義一覧
  propertyType?: string; // kind === "property" の場合の型名 (例: "string", "int64")
  visibility?: "public" | "private" | "protected" | "internal"; // kind === "property" の場合の可視性
  color?: NodeColor; // 個別ノードのカスタム色（指定時はレイヤー定義色を上書き）
  source?: {
    // CLI自動抽出時のコード所在情報（手動作成時は省略可）
    filePath: string; // 例: "src/services/user_service.go"
    lineStart: number; // 例: 42
    lineEnd?: number;
  };
  description?: string; // メソッド/フィールドの概要
}
```

> [!NOTE]
> `kind: "property"` を追加することで、JSON構造の変更ゼロでクラスプロパティを表現できます。  
> クラス単位のグルーピングは `container` 名で動的に構築（将来実装）。  
> 物理的な `ClassDefinition` オブジェクトは不要です。

#### ⑤ 呼び出し関係エッジ (`callEdges`)

メソッド間の呼び出し関係。条件・分岐記号・呼び出し時引数の注記を保持できます。

```typescript
type BranchType = "none" | "if" | "else" | "switch" | "loop";

interface CallEdge {
  id: string; // エッジID (例: "call_controller_to_service")
  fromNodeId: string; // 呼び出し元 LogicNode.id (Caller)
  toNodeId: string; // 呼び出し先 LogicNode.id (Callee)
  callType?: "sync" | "async"; // 同期 / 非同期
  label?: string; // 任意の条件・注記ラベル (例: "if 認証済み")
  condition?: string; // 分岐条件式 (例: "user != null")
  branchType?: BranchType; // 分岐記号種別 ("if" | "else" | "switch" | "loop")
  arguments?: string; // 呼び出し時に渡す実引数メモ (例: "req.userId, true")
}
```

#### ⑥ CRUD操作エッジ (`crudEdges`)

メソッドからデータエンティティ（テーブル）または**クラスプロパティ（フィールド）**に対するCRUD/データアクセス関連。操作種別ごとに「対象カラム一覧」および「抽出条件・ビジネス注記」を保持します。  
プロパティ操作も本エッジに統合することで、**CRUDマトリクス表においてテーブルとクラスプロパティを一元的に可視化・分析**できます。

```typescript
type CrudType = "CREATE" | "READ" | "UPDATE" | "DELETE";

interface CrudAction {
  type: CrudType;
  columns?: string[]; // 操作対象のカラム名一覧 (例: ["user_id", "email", "status"])
  condition?: string; // 抽出条件等のビジネス注記 (例: "status = 'ACTIVE' AND deleted_at IS NULL")
  description?: string; // 補足説明
}

interface CrudEdge {
  id: string; // エッジID (例: "crud_UserService.UpdateUser_tbl_users")
  nodeId: string; // 実行メソッド LogicNode.id
  entityId: string; // 対象 DataEntity.id または Property LogicNode.id
  targetType?: "entity" | "property"; // 対象種別 (省略時はID等から自動判定)
  branchType?: BranchType; // 分岐記号種別 ("if" | "else" | "switch" | "loop")
  label?: string; // エッジ上の追加条件ラベル
  actions: CrudAction[]; // 実行されるCRUDアクション詳細一覧 (プロパティの場合は READ=参照, UPDATE=更新)
}
```

#### ⑥-B 付属アイテム (`annotations`)

メモ（付箋）、吹き出し（特定ノードへの注釈）、分岐記号ノードなどの補助要素。`nodes` / `entities` とは分離して管理するため、CRUDマトリクス等には混入しません。

```typescript
interface AnnotationItem {
  id: string; // 一意の識別子 (例: "note_1732761234", "callout_1732761235", "branch_1732761236")
  kind: "note" | "callout" | "branch";
  text: string; // 表示テキスト / 条件式
  attachedTo?: string; // kind === "callout" の場合の紐付け先 Node.id / Entity.id
  color?: NodeColor; // 個別カスタム色
}
```

#### ⑦ レイアウト・画面表示状態 (`layout`)

GUI上でユーザーが調整したノードの座標や表示オプション。

```typescript
interface NodePosition {
  x: number;
  y: number;
  fixed?: boolean; // 物理演算で動かないようピン留めするか
}

interface LayoutState {
  positions: Record<string, NodePosition>; // key = Node.id または Entity.id
  viewMode?: "graph" | "matrix"; // 最終表示状態
  viewport?: {
    zoom: number;
    panX: number;
    panY: number;
  };
}
```

---

## 3. 双方向マッピング仕様（中間JSON ↔ vis-network）

### 3.1 JSON ➔ vis-network 変換ルール (ロード時)

- **ノード生成**:
  - `LogicNode (kind: "method" | "function" | "endpoint")`: 四角形（`shape: "box"`）、レイヤーごとに色分け。ラベルは `ClassName\nMethodName(arg1: Type1, ...)` の形式（引数がある場合は括弧内に表示）。
  - `LogicNode (kind: "property")`: 四角形（`shape: "box"`）、枠線を細く（`borderWidth: 1`）、テキストをイタリック体で表示。ラベルは `ClassName\nfieldName: Type` の形式（**`()` なし**）。背景色・枠線色はメソッドと同じレイヤー色を継承するが、枠線を点線にして区別する。
  - `DataEntity`: データベース形状（`shape: "database"`）または円柱アイコン、色=オレンジ。
  - `AnnotationItem (kind: "note")`: 黄色付箋スタイル（`shape: "box"`）、`📝 ` プレフィックス。
  - `AnnotationItem (kind: "callout")`: 水色吹き出しスタイル（`shape: "box"`, 角丸）、`💬 ` プレフィックス。`attachedTo` が指定されている場合は対象ノードとの間に矢印なしの細い点線指示線を自動生成。
  - `AnnotationItem (kind: "branch")`: 分岐記号ノード（`shape: "diamond"`）、`◇ 条件` を表示。
  - `layout.positions` に座標があれば、その `(x, y)` を初期座標として適用。
- **エッジ生成**:
  - `CallEdge` (Method ➔ Method 等): 実線、矢印付き（`arrows: "to"`）、色=青灰色 (`#64748b`)。`branchType` が設定されている場合は始点にダイヤモンドマーカー（`arrows.from`）およびラベルに `◇` 記号を付与し、条件・引数をラベル表示。
  - `CrudEdge` (Method ➔ Entity): オレンジ色の太破線矢印 (`#ea580c`)。エッジ中央にサマリーラベル（例: `[R, U]`）および条件/分岐ラベルを表示。
  - `CrudEdge` (Method ➔ Property): 紫色の破線矢印 (`#8b5cf6`)。エッジ中央に操作ラベル（例: `[Read]`, `[Write]`, `[R, W]`）および条件/分岐ラベルを表示。
    - エッジ選択時、右側プロパティパネルに各操作の詳細・条件・分岐・引数を展開表示・編集可能。

### 3.2 vis-network ➔ JSON 変換ルール (ユーザー編集時・保存時)

- **ドラッグ終了時**:
  - vis-network の `dragEnd` イベントで対象ノードの最新座標を取得し、`layout.positions[id]` を更新。
- **ノード追加時**:
  - GUIツールバーから「メソッド追加」、「プロパティ追加」、または「テーブル（エンティティ）追加」を選択。
  - テーブル追加時はテーブル名、論理名、カラム一覧（1行1カラム入力）を入力させて `entities` に追加。
  - プロパティ追加時は所属クラス、フィールド名、型名、可視性を入力させて `nodes` に `kind: "property"` として追加。
- **エッジ接続時**:
  - `from` と `to` の種別を判定:
    - LogicNode (Method) ➔ LogicNode (Method): `callEdges` に新規追加。
    - LogicNode (Method) ➔ LogicNode (Property): モーダルを表示し、操作種別（参照: `READ`, 更新: `UPDATE`）を選択させて `crudEdges`（`targetType: "property"`）に新規追加。
    - LogicNode (Method) ➔ DataEntity (Table): モーダルを表示し、CRUD種別（C/R/U/D）、対象カラムの選択、抽出条件（WHERE句相当の注記）を入力させて `crudEdges`（`targetType: "entity"`）に新規追加。
- **削除時**:
  - 削除されたノード/エッジを中間JSON配列から除外。
- **保存 (Export) 時**:
  - メモリ上のドメインモデルを整形して `.json` ファイルとしてローカル保存。

---

## 4. Spec Memo: 将来のクラス図表示（Class View）

> [!NOTE]
> 現時点では実装しない。将来への設計メモとして記録。

### 4.1 設計方針

`ClassDefinition` のような物理的なオブジェクトを JSON に追加せず、実行時に `container` 名でグルーピングしてクラス情報を動的構築する方式を採用する。

```typescript
// 将来実装: container 名でグルーピングしてクラス情報を動的構築するロジック
interface ClassView {
  className: string; // = LogicNode.container
  methods: LogicNode[]; // kind === "method" | "function" | "endpoint"
  properties: LogicNode[]; // kind === "property"
  layer?: LayerDefinition;
}

// 生成ロジック (例)
function buildClassViews(
  nodes: LogicNode[],
  layers: LayerDefinition[],
): ClassView[] {
  const groups = new Map<string, LogicNode[]>();
  for (const node of nodes) {
    const key = node.container ?? "(グローバル)";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(node);
  }
  return Array.from(groups.entries()).map(([className, members]) => ({
    className,
    methods: members.filter((n) => n.kind !== "property"),
    properties: members.filter((n) => n.kind === "property"),
  }));
}
```

### 4.2 将来の表示イメージ

- `container` 名でグルーピングした **ClassNode（囲み表示）** を canvas に描画。
- メソッド行とプロパティ行を UML クラス図のように上下に分割表示。
- ClassNode 内でのドラッグ移動でメンバーを再グルーピング。

**将来の vis-network 実装の選択肢:**

- `shape: "box"` のクラスノードに HTML ラベル（`font.multi: "html"`）でリスト表示。
- vis-network の `cluster` API でメンバーを囲むクラスタ表現。
