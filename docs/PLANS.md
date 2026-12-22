# 独自CMS + 個人ブログサイト 開発計画書

## 1. プロジェクト概要

### 目的
執筆・管理体験に優れた「独自CMS Webアプリ」と、パフォーマンスおよびSEOを極限まで高めた「静的個人ブログサイト」をモノレポ構成で開発する。

### コア方針
* **パフォーマンスとSEOの最大化**: ブログサイトはビルド時に完全な静的HTMLを生成し、クライアント側のJavaScriptを最小限に抑える（Core Web Vitalsの最適化）。
* **全コンテンツのCMS一元管理**: トップページ以外のすべてのコンテンツ（記事・日記・制作物・アニメキャラ・ガジェット・自己紹介）をCMSのサイドバーから直感的に管理できるようにする。
* **執筆体験と表示の完全一致**: CMSのリアルタイムプレビューと公開ブログのレンダリングパイプラインを共通パッケージ化し、表示の乖離を防ぐ。
* **コンポーネント指向 & テーマ統一**: ブログ・CMSともにUIを部品ごとにコンポーネント化し、ライト／ダーク／システムの3モード切替および共通アイコンセット（Reicon）で統一感のあるデザインを実現する。
* **データの可搬性**: 長文コンテンツは独自JSONではなく純粋なMarkdownテキストとしてDBに保存する。

---

## 2. 技術スタック

| レイヤー / 領域 | 採用技術 | 選定理由・役割 |
| :--- | :--- | :--- |
| **モノレポ管理** | **Turborepo + pnpm workspaces** | アプリ間の共通ロジック・型・スタイル共有、ビルドキャッシュの高速化、差分デプロイの制御 |
| **ブログサイト (SSG)** | **Astro (v7系) + TypeScript** | デフォルトゼロJSの高速な静的生成と、必要箇所のみJSを動かすアイランドアーキテクチャ |
| **CMS Webアプリ** | **Next.js (App Router) + TypeScript** | GitHub OAuth 認証ガード付き管理画面、API Routes、リッチエディタ・各種管理フォームの実装 |
| **スタイリング基盤** | **Tailwind CSS** | ブログ・CMS双方のレイアウト、ユーティリティスタイリング、CSS変数ベースのテーマ管理 |
| **ブログサイト UI** | **独自UIコンポーネントライブラリ** (`apps/website/src/components/ui/`) | `globals.css` の統一カラートークンと Tailwind CSS / ネイティブ Web API（Popover API 等）で構築した軽量・再利用可能なUI部品 |
| **CMS UIライブラリ** | **Arc UI (`https://uiarc.dev`)** | モーションを備えた高品質なReactコンポーネント群をソースコードとして導入し、CMSの操作体験を向上 |
| **ダークモード管理** | **next-themes** (CMS) / **インラインスクリプト + `color-scheme` CSS変数** (Website) | ライト・ダーク・システムの3段階テーマ切替と、初期描画時のチラつき（FOUC）防止 |
| **アイコンセット** | **Reicon (`https://reicon.dev`)** | Outline / Filled の2ウェイトを備えたMITライセンスアイコンを両アプリの標準アイコンとして採用 |
| **DB / 認証 / RPC** | **Supabase** (PostgreSQL / GitHub OAuth / RPC) | コンテンツデータの永続化、GitHub OAuth による単一管理者認証、いいね数のアトミック更新 |
| **画像ストレージ** | **Cloudflare R2** (S3互換API + カスタムドメイン配信) | 画像ファイルの一元保管・削除と、カスタムドメイン経由のエッジ配信（`@aws-sdk/client-s3` でCMSから直接操作） |
| **リッチエディタ** | **Tiptap (v3系) + `@tiptap/markdown`** | WYSIWYG編集とMarkdown形式でのシリアライズ/デシリアライズ |
| **Markdown変換基盤** | **unified (`remark` / `rehype` / `shiki`)** | 共通パッケージ内でAST変換・シンタックスハイライトを行い、CMSプレビューとAstro本番ビルドで同一HTMLを出力 |
| **独自記法 / 脚注** | **`remark-directive` + `remark-gfm`** | コールアウト・YouTube埋め込み・ネタバレ独自記法のパースと、テーブル・脚注のサポート |
| **外部API連携** | **Spotify Web API** | トップページでの再生中・直近再生曲の動的表示 |

---

## 3. スタイリング・UIアーキテクチャ設計

### 3.1 Tailwind CSS によるスタイリング統一
* `apps/website` と `apps/cms` の両アプリケーションで **Tailwind CSS** を標準スタイリング手法として採用する。
* `apps/website` では `src/styles/globals.css` にライト／ダーク両対応の統一デザイントークン（`foreground` / `background`、`primary` / `secondary` / `outline` / `destructive` の通常・`hover`・`active`・`disabled` 状態、`border`、`popover`、`hovercard`、`radius` 等）を定義する。
* 記事本文（Markdownレンダリング結果）のタイポグラフィ、コールアウト、リンクカード、シンタックスハイライト、ネタバレブロックのスタイル定義は共通パッケージ（`packages/markdown`）に集約し、CMSプレビューと公開ページで同一の見た目になるよう設計する。

### 3.2 ダークモード対応（ライト / ダーク / システム切替）
両アプリともCSS変数（セマンティックカラートークン）を用いたダークモードに対応し、ユーザーが **「ライト」「ダーク」「システム」** の3モードを切り替えられるようにする。
* **CMS (`apps/cms`)**: **`next-themes`** を導入し、`ThemeProvider` でアプリ全体をラップする。`attribute="class"` を指定してTailwind CSSのダークモードと連携する。
* **ブログサイト (`apps/website`)**:
  * 初回表示時の画面チラつき（FOUC）を防ぐため、`<head>` 内に `localStorage` と `window.matchMedia('(prefers-color-scheme: dark)')` を判定して `<meta name="color-scheme">` と `<html>` の `dark` クラスを設定する軽量インラインスクリプトを配置する。
  * ヘッダーに独自 `Dropdown`（`mode="toggle"`）を用いたテーマ切替ドロップダウントグル（`ThemeToggle.tsx`）を配置し、3列グリッドUIで3モードを選択・永続化する。

### 3.3 アイコンセットの統一（Reicon）
* サイト全体のUIアイコン（ナビゲーション、コールアウト、テーマ切替、いいねボタン、外部リンク、CMSサイドバー、エディタツールバー等）の基本アイコンセットとして **Reicon (`https://reicon.dev`)** を採用する。
* Outline と Filled のウェイトを状態に応じて使い分ける（例: いいね未押下時は Outline、いいね済み時は Filled）。

### 3.4 UIライブラリの使い分け
* **CMS (`apps/cms`) — Arc UI (`https://uiarc.dev`)**:
  * 管理画面の操作体験を高めるため、`Command Palette`（検索・画面遷移）、`Tabs`（リッチ編集 / Markdownソース / プレビュー切替）、`Morph Select`（カテゴリ・クール選択）、`Switch`（公開切替）、`Dialog`、`Toast Stack` などをソースコードとして導入する。
* **ブログサイト (`apps/website`) — 独自UIコンポーネントライブラリ (`src/components/ui/`)**:
  * 静的HTMLを基本としつつ、インタラクティブな操作が必要な箇所（ボタン `Button`、吹き出し風ポップオーバー `Popover`、トグル／メニュー統合型 `Dropdown`、ギャラリー拡大モーダル `Dialog`、ホバーカード `HoverCard` 等）を、プロパティで見た目・状態を制御できる自前コンポーネントとして実装する。

### 3.5 コンポーネント分割設計（Component-Driven）
肥大化したページファイルを避け、UIを役割・粒度ごとに部品化してディレクトリを構造化する。

#### ブログサイト側コンポーネント構成 (`apps/website/src/components/`)
* `ui/`: 独自UIコンポーネントライブラリの汎用プリミティブ部品（`button.tsx`, `popover.tsx`, `dropdown.tsx` を基盤とし、今後 `dialog.tsx`, `hover-card.tsx` 等を追加）
* `layout/`: サイト共通枠組み（`Header.astro`, `Footer.astro`, `Navigation.astro`, `SeoHead.astro`, `ThemeInitScript.astro`）
* `shared/`: 再利用可能な表示部品（`PostCard.astro`, `CategoryBadge.astro`, `TagList.astro`, `GalleryGrid.astro`）
* `interactive/`: クライアントJSを持つ軽量アイランド部品
  * `FloatingNav.tsx`: ページ下部中央のフローティング `MENU` ボタンから3列×2行タイルグリッドへ滑らかにモーフィング展開するナビゲーションメニュー
  * `ThemeToggle.tsx`: 汎用 `Dropdown`（`mode="toggle"`）＋3列グリッドによるライト・ダーク・システム切替UI
  * `LikeButton.tsx`: 記事のいいねカウント表示・押下処理
  * `DetailModal.tsx`: `girls` / `gadgets` クリック時の拡大画像＆解説表示モーダル
  * `SpotifyWidget.tsx`: トップページの再生中・直近再生曲表示カード
* `article/`: 記事詳細ページ用部品（`TableOfContents.astro`, `FootnotePopoverScript.astro`, `CodeCopyScript.astro`, `MarkdownCarouselScript.astro`, `ArticleContent.astro`）

#### CMS側コンポーネント構成 (`apps/cms/src/components/`)
* `ui/`: Arc UI から導入した汎用プリミティブ部品（`Button`, `Dialog`, `Tabs`, `Switch`, `Toast` 等）
* `auth/`: GitHub OAuth 認証部品（`GitHubLoginButton`, `LogoutButton`）
* `layout/`: 管理画面の骨格（`AppSidebar`, `PageHeader`, `ThemeSwitcher`, `SplitPaneLayout`）
* `editor/`: 執筆・プレビュー関連部品（`RichEditor`, `EditorToolbar`, `MarkdownSourceEditor`, `LivePreview`, `BlockInsertModals`, `GalleryNodeView`）
* `features/`: ドメイン固有の業務部品
  * `posts/`: `PostForm`, `CategorySelect`, `TechStackTagInput`, `PublishActionBar`
  * `gallery/`: `ImageDropzone`, `GirlCardItem`, `GadgetCardItem`, `GalleryOrderList`

---

## 4. サイト構成（ルーティング）とCMS管理設計

### 4.1 公開ブログサイト（`apps/website`）ページ一覧

| パス | ページ名 | 概要・主な機能 |
| :--- | :--- | :--- |
| `/` | **トップページ** | サイト概要、**Spotify再生中／最後に再生した曲ウィジェット**、各カテゴリの最新ピックアップ表示 |
| `/blog`<br>`/blog/[slug]` | **Blog** | 他者へ向けた技術記事・考察などのちゃんとした書きもの。**カテゴリ分類**・**いいね機能**・各種カスタムブロック対応 |
| `/diary`<br>`/diary/[slug]` | **Diary** | 日記・雑記などの気軽な書きもの。**カテゴリ分類**・**いいね機能**・各種カスタムブロック対応 |
| `/works`<br>`/works/[slug]` | **Works** | 個人開発したアプリ・制作物の一覧と詳細記事。**カテゴリ分類**・**技術スタックタグ**・**いいね機能**・デモ/GitHubリンク対応 |
| `/girls` | **Girls** | 深夜アニメの毎クール選出女性キャラ4選の一覧ギャラリー。**クリックで拡大画像と解説モーダルを表示** |
| `/gadgets` | **Gadgets** | 所有ガジェットの一覧ギャラリー。**クリックで拡大画像と解説モーダルを表示** |
| `/about` | **About** | プロフィール・スキル・SNSリンクなどの自己紹介ページ（Markdownで編集可能） |

### 4.2 CMS Webアプリ（`apps/cms`）サイドバー構成
GitHub OAuth ログイン後、左サイドバーから全コンテンツへシームレスにアクセスできる構成とする。

* **Dashboard**: 各コンテンツの公開数・総いいね数のサマリー、ブログのビルドステータス確認
* **Blog**: Blog記事の一覧・検索・新規作成・編集・公開管理
* **Diary**: Diary記事の一覧・検索・新規作成・編集・公開管理
* **Works**: 制作物の一覧・カテゴリ管理・技術スタックタグ管理・詳細記事編集
* **Girls**: 年別タブでのフィルタリング、クール別最大4枠の16:9キャラ登録・ドラッグ並び替え・プレーンテキスト紹介文編集（Drawer）
* **Gadgets**: ガジェットの登録・透過画像アップロード（1:1 `object-fit: contain`）・DBカテゴリ/メーカー/モデル/所有数/アーカイブ/プレーンテキスト紹介文編集（Drawer）・ドラッグ並び替え
* **About**: 自己紹介ページ本文（Markdown）の編集・プレビュー
* **Media**: Cloudflare R2（S3互換API）上のアップロード済み画像の一覧・削除・カスタムドメイン配信URLコピー（Next.js API Route 経由でアップロード・管理し、R2側CORS設定不要）

---

## 5. 記事内ブロック & Markdown変換パイプライン設計

### 5.1 サポートする記事内ブロック・要素一覧
`packages/markdown` の `unified` パイプラインおよび Tiptap 3 カスタム拡張により、以下のブロック・インライン要素をすべてサポートする。

| 要素 / ブロック名 | Markdown記法例 | 変換仕様・表示デザイン |
| :--- | :--- | :--- |
| **見出し (`h2`〜`h5`)** | `## 見出し2` 〜 `##### 見出し5` | `h1`は記事タイトル専用とし、本文内は`h2`〜`h5`を使用。アンカーリンク自動付与および目次（ToC）生成と連携 |
| **コールアウト**<br>(`NOTE` / `IMPORTANT` / `WARNING`) | `:::note` / `:::important` / `:::warning`<br>本文<br>`:::` | `remark-directive` でパース。種別ごとにReiconアイコンとテーマカラー（青・紫・黄/赤）を持つ強調ボックスに変換 |
| **引用** | `> 引用テキスト` | 左ボーダー付きの `<blockquote>` 要素として描画 |
| **テーブル** | `\| col1 \| col2 \|`（GFM構文） | `remark-gfm` でパース。モバイル閲覧時のレイアウト崩れを防ぐため横スクロール可能なラッパーで囲む |
| **区切り線** | `---` | セマンティックな `<hr>` 要素として描画 |
| **ブロックリンク**<br>（OGPリンクカード） | 単独行のURL または `::link-card[URL]` | **ファビコン・ドメイン・OG画像・タイトル・説明文**を表示する横長カードに変換。OGP情報はビルド時・プレビューAPI経由で取得しキャッシュ |
| **インラインリンク** | `[リンクテキスト](https://...)` | `rehype` プラグインで外部リンクのドメインを抽出し、**リンクテキストの左側にファビコン画像（`<img>`）を自動表示** |
| **コードブロック** | ```` ```ts ```` 〜 ```` ``` ```` | **Shiki (`@shikijs/rehype`)** によるシンタックスハイライト（ライト／ダークデュアルテーマ対応）、言語名表示・コピーボタン付き |
| **インラインコード** | `` `const x = 1` `` | 背景色付きの等幅フォント `<code>` として描画 |
| **箇条書きリスト** | `- 項目1` / `* 項目2` | ネスト対応の `<ul><li>` として描画 |
| **順序付きリスト** | `1. 手順1` | ネスト対応の `<ol><li>` として描画 |
| **脚注** | 本文: `[^1]`<br>末尾: `[^1]: 解説` | `remark-gfm` で末尾に静的HTML出力しつつ、PCホバー・スマホタップでWikipedia風のポップオーバーを表示 |
| **YouTube埋め込み** | `::youtube[videoId]` | `remark-directive` のリーフディレクティブでパース。16:9アスペクト比を維持したレスポンシブ埋め込みプレイヤーに変換（遅延読み込み対応） |
| **ネタバレ隠し** | インライン: `:spoiler[テキスト]`<br>ブロック: `:::spoiler[ラベル]` / `:::spoiler{title="..."}` | インライン・ブロック双方に `filter: blur()` によるぼかしを適用し、クリックまたはキーボード操作（Enter / Space）で解除（ブロック解除時は外枠・余白を消して本文と左右端を揃え、SEOクローラーも認識可能） |
| **グリッドギャラリー** | `:::gallery{cols="3"}`<br>`![alt](url)`<br>`:::` | `remark-directive` のコンテナディレクティブでパース。列数（`2` / `3` / `4`）を指定でき、外周角丸・2px ギャップで `object-fit: cover` 表示する正方形（`1:1`）モザイクグリッドに変換 |
| **カルーセルギャラリー** | `:::carousel`<br>`![alt](url)`<br>`:::` | `remark-directive` のコンテナディレクティブでパース。元のアスペクト比を維持したまま横に連続する画像を左右スクロール（＋左右スクロールボタン）で閲覧できるアクセシブルなカルーセルに変換 |

### 5.2 リッチエディタ（Tiptap 3）との連携
* Tiptap 3 と `@tiptap/markdown` をベースに、コールアウト・ブロックリンク・YouTube埋め込み・ネタバレ・画像ギャラリー（グリッド／カルーセル）用のカスタムNode/Markを実装する。
* スラッシュコマンド（`/`）およびモバイル用ツールバーから、各ブロックを直感的に挿入できるようにする。
* ギャラリーブロックは専用 NodeView（`GalleryNodeView`）上で列数変更、形式切替、メディアピッカーやファイルドロップによる画像追加、ドラッグ＆ドロップ／キーボードでの並べ替え、個別削除を行えるようにする。
* ブロックリンクやYouTube埋め込みは、CMS側の専用APIルート経由でOGP情報や動画タイトルをリアルタイム取得し、エディタ内でもリッチなカードとしてプレビュー表示する。

### 5.3 その他の動的機能（SSG最適化設計）
* **記事への「いいね」機能**:
  * クライアント側のアイランドコンポーネント（`LikeButton.tsx`）から **Supabase RPC（PostgreSQL関数 `toggle_post_like`）** を直接呼び出してカウントをアトミック更新する。
  * `localStorage` でいいね済み状態を保持し、連打防止およびトグル（取り消し）制御を行う。
* **Spotify 再生中／直近再生曲ウィジェット**:
  * Serverless Function を経由してサーバー環境変数の `SPOTIFY_REFRESH_TOKEN` でアクセストークンを更新し、`currently-playing` → `recently-played?limit=1` の順で取得する。
  * CLS（レイアウトシフト）対策として固定サイズのスケルトン領域を事前確保し、Astroの `client:idle` で初期描画後にフェッチする。
* **ギャラリー拡大＆解説モーダル（Girls / Gadgets）**:
  * ビルド時に一覧データと解説HTMLを静的出力しておき、クリック時に独自UIライブラリの `Dialog`（`DetailModal.tsx`）で拡大画像と解説を即座に表示する。

---

## 6. データベース・ストレージ設計（Supabase / PostgreSQL + Cloudflare R2）

```sql
-- 1. カテゴリテーブル（Blog / Diary / Works / Gadgets 用）
create table categories (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('blog', 'diary', 'work', 'gadget')),
  name text not null,
  slug text not null unique
);

-- 2. 記事テーブル（Blog / Diary / Works 共通）
create table posts (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('blog', 'diary', 'work')),
  title text not null,
  slug text not null unique,
  content_md text not null default '',
  excerpt text,
  cover_image_url text,
  category_id uuid references categories(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  likes_count integer not null default 0 check (likes_count >= 0),
  demo_url text,       -- Works用
  repo_url text,       -- Works用
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. タグ・技術スタックテーブル（主に Works 用）
create table tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique
);

create table post_tags (
  post_id uuid references posts(id) on delete cascade,
  tag_id uuid references tags(id) on delete cascade,
  primary key (post_id, tag_id)
);

-- 4. アニメ女性キャラ4選テーブル（Girls）
create table anime_girls (
  id uuid primary key default gen_random_uuid(),
  season_year integer not null,        -- 例: 2026
  season_cour text not null check (season_cour in ('winter', 'spring', 'summer', 'autumn')),
  character_name text not null,
  anime_title text not null,
  image_url text not null,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 5. ガジェットテーブル（Gadgets）
create table gadgets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  manufacturer text,
  model text,
  category_id uuid references categories(id) on delete set null,
  image_url text not null,
  description text not null default '',
  quantity integer not null default 1 check (quantity >= 1),
  is_archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. 固定ページテーブル（About 等）
create table pages (
  slug text primary key,               -- 'about'
  title text not null,
  content_md text not null default '',
  updated_at timestamptz not null default now()
);

-- 7. GitHub 管理者許可テーブル（RLS 用・クライアント非公開）
create table admin_users (
  github_user_id text primary key,
  note text,
  created_at timestamptz not null default now()
);
```

### 認証・RLS（Row Level Security）と RPC 設計方針
* **Supabase Auth 運用（GitHub OAuth 専用）**:
  * CMS ログイン方法は **GitHub OAuth のみ** とし、Email ログイン画面は提供しない。
  * 初回ログイン後、Supabase ダッシュボード側で新規登録（Allow new users to sign up）を無効化する運用に加え、**DB 層（`admin_users` テーブル）とアプリ層（`CMS_ADMIN_GITHUB_ID` / `CMS_ADMIN_EMAIL` 環境変数）の双方**で単一管理者のみを許可する多層防御を採用する。
* **RLS ポリシー**:
  * 全テーブル（`admin_users` 含む）で RLS を有効化する。
  * `admin_users` にはクライアント向けポリシーを一切付与せず、改ざん不可な `auth.identities`（`provider = 'github'` かつ `provider_id`）を検証する `SECURITY DEFINER` 関数 `public.is_admin()` からのみ参照する。
  * 未認証（`anon`）には公開データの `SELECT` のみ許可する（`posts` は `status = 'published'`、`post_tags` は対応する投稿が公開済みの行のみ、`categories` / `tags` / `anime_girls` / `gadgets` / `pages` は全行 `SELECT` 可）。
  * 認証済み管理者（`authenticated` かつ `public.is_admin()` が `true`）のみ全コンテンツテーブルの `SELECT` / `INSERT` / `UPDATE` / `DELETE` を許可する。
* **いいね用 RPC 関数 (`toggle_post_like`)**:
  * `SECURITY DEFINER` + `set search_path = public` で実装し、`delta` は `1` または `-1` のみ許可する。
  * `status = 'published'` の投稿のみ更新でき、`greatest(0, likes_count + delta)` で 0 未満にならないよう保証したうえで更新後の `likes_count` を返す。
* **Cloudflare R2 連携方針**:
  * 既に設定済みの R2 バケットおよびカスタムドメインを使用し、DB に独立した `media` テーブルは持たず、CMS の API Route から `@aws-sdk/client-s3`（S3 互換 API）でバケット内の画像一覧取得（`ListObjectsV2`）・アップロード（`PutObject`）・削除（`DeleteObject`）を直接実行する。
  * 各テーブルの画像URLカラム（`cover_image_url`, `image_url`）や記事本文Markdown内の画像リンクにはカスタムドメインベースの公開URL（例: `https://<custom-domain>/<key>`）を保存する。

---

## 7. モノレポ構成とデプロイ戦略

### ディレクトリ構成
```text
hcbnet/
├── apps/
│   ├── website/              # Astro (SSG公開ブログサイト / 独自UIコンポーネントライブラリ)
│   └── cms/                  # Next.js (Arc UI / next-themes採用 管理画面CMS)
├── packages/
│   ├── markdown/             # unified変換パイプライン・独自記法・Shiki・共通CSS
│   └── types/                # Supabase DB型定義・Cloudflare R2型定義・共通インターフェース
├── supabase/
│   ├── migrations/           # PostgreSQL スキーマ・RLS・いいね用RPC・管理者許可 SQL
│   ├── seed.sql              # 初期固定ページ等のシードデータ
│   └── README.md             # Supabase SQL Editor・GitHub OAuth・R2 環境変数セットアップ手順
├── turbo.json
└── pnpm-workspace.yaml
```

### デプロイ・運用フロー
1. **プロジェクト分離デプロイ**:
   * `apps/website` → Cloudflare Pages または Vercel（静的サイトとしてエッジ配信）
   * `apps/cms` → Vercel（Next.js App Router + GitHub OAuth / Supabase Auth 保護）
2. **ビルド最適化**: `npx turbo-ignore` を設定し、コード変更時は影響のあるアプリのみを再ビルドする。
3. **コンテンツ更新時の自動反映**: CMSで記事やギャラリーの保存・公開を実行した際、Next.jsのServer Action / API Routeからブログ側ホスティングの **Deploy Hook URL** を叩き、Astroの静的HTML再生成をトリガーする。

---

## 8. 開発ロードマップ

* **Phase 1: 基盤構築 & 共通パッケージ開発**
  * Turborepo + pnpm workspaces の初期化（`apps/website`, `apps/cms`, `packages/markdown`, `packages/types`）。
  * Tailwind CSS・ダークモード基盤・Reicon の導入、`packages/markdown`（全14種のブロック・インライン要素変換パイプライン）の実装。
* **Phase 2: Supabase & Cloudflare R2 基盤セットアップ**
  * テーブル作成、GitHub 管理者許可リスト付き RLS ポリシー設定、いいね用RPC関数（`toggle_post_like`）、Cloudflare R2 連携基盤（S3互換APIクライアント・型定義・環境変数テンプレート）の整備。
* **Phase 3: CMS Webアプリ（`apps/cms`）の開発**
  * Supabase Auth（GitHub OAuth 専用 + 単一管理者ガード）、`next-themes` によるテーマ切替、**Arc UI** を用いたサイドバーレイアウト・各種UI部品の構築。
  * Tiptap 3 + `@tiptap/markdown` リッチエディタ（カスタムブロック挿入・OGP取得プレビュー・ライブプレビュー）の実装。
  * Blog / Diary / Works / Girls / Gadgets / About / Media（Cloudflare R2 直接管理）の全CRUD画面とコンポーネント群、および Deploy Hook 連携の実装。
* **Phase 4: 公開ブログサイト（`apps/website`）の開発**
  * 全7ページの静的ルーティング構築とコンポーネント分割実装、**独自UIコンポーネントライブラリ** によるボタン・ポップオーバー・ドロップダウン・モーダル・テーマ切替UIの実装。
  * SEOメタタグ・OGP・サイトマップ・RSS生成、ホバー脚注スクリプト、いいねボタン、Spotifyウィジェットの実装。
* **Phase 5: デプロイ・パフォーマンス & SEOチューニング**
  * 本番環境へのデプロイ設定、Lighthouse / Core Web Vitals（LCP・INP・CLS）の計測と最適化。
