# AIエージェント向けプロジェクトルール

## アーキテクチャと開発ツール
- 本リポジトリは **Turborepo** と **pnpm workspaces** で管理されるモノレポ構成です。パッケージ管理には必ず **`pnpm`** を使用してください（`npm` や `yarn` は使用禁止）。
- **`apps/website`**: **Astro + TypeScript + Tailwind CSS** で構築する公開用の静的サイトです。パフォーマンス（クライアント側JavaScriptの最小化、ゼロCLS）とSEOを最優先に設計してください。
- **`apps/cms`**: **Next.js (App Router) + TypeScript + Tailwind CSS** で構築する管理用CMSです。
- **`packages/markdown`**: `apps/website` と `apps/cms` の双方で共有する `unified`（`remark` / `rehype`）ベースのMarkdown変換パイプラインおよび記事用スタイル定義です。

## UI・スタイリング制約
- **コンポーネント駆動設計**: ページ単位で巨大なファイルを作らず、単一責任の小さな再利用可能コンポーネントに分割して実装してください。
- **UIライブラリ**:
  - `apps/website` では `apps/website/src/components/ui/` 配下に構築する **独自UIコンポーネントライブラリ**（Tailwind CSS と `apps/website/src/styles/globals.css` の統一トークンを使用）を使用してください。
  - `apps/cms` では **Arc UI**（`https://uiarc.dev`）を使用してください。
- **アイコンセット**: 両アプリ共通の基本アイコンセットとして **Reicon**（`reicon-react` / `reicon-astro`、`https://reicon.dev`）を使用してください（Arc UI 導入コンポーネント内部が依存する場合を除き、CMS 新規 UI にも Reicon を優先使用します）。
- **ダークモード**: 両アプリともに「ライト / ダーク / システム」の3状態テーマ切替に対応させてください。`apps/cms` では **`next-themes`** を使用します。

## Arc UI スキル・実装ルール（`apps/cms` 対象）
- **スキルの必須確認**: `apps/cms` で React UI コンポーネントや管理画面ページを新規作成・修正する際は、必ず事前に `arc` スキル（`.agents/skills/arc/SKILL.md` および必要に応じて `components.md` / `composition.md` / `design.md` / `checklist.md`）を参照してください（オリジナル参照先: `apps/cms/.claude/skills/arc/`）。
- **導入と参照方法**: UI 部品を自作する前に `components.md` または `https://uiarc.dev/llms.txt`・`https://uiarc.dev/components/<id>/markdown` で既存の Arc コンポーネント／ブロックを確認し、`apps/cms` ディレクトリで `pnpm dlx shadcn@latest add @uiarc/<id>` を実行して導入してください。
- **合成とトークン**: 導入した Arc コンポーネントの内部ソースはフォーク・上書き再スタイリングせず、ドキュメント化された props と `foundation.css` のセマンティックトークン（`--background`, `--surface`, `--surface-muted`, `--foreground`, `--text-secondary`, `--text-muted`, `--border`, `--accent`, `--success`, `--warning`, `--danger`, `--radius-*`, `--text-*`, `--space-*`）および `@/components/arc/lib/motion-tokens` を用いて構成してください。
- **レイアウト・品質原則**: 1画面につき1つのページコンテナ、`h1` と primary ボタンは原則1つ、フォントウェイトは 400 / 500 を基準とし、アイブロウラベル・全大文字化・エムダッシュ・未定義のフォーカスリング追加を避け、loading（`skeleton`）／empty（`empty-state`）／error（インライン `alert`）／in-place success の各状態および `390px`〜`1440px`・ダークモードを考慮してください。実装完了時は `.agents/skills/arc/checklist.md` に沿って確認してください。

## Supabase / PostgreSQL スキル・実装ルール
- **`supabase` スキルの必須確認**: Supabase（Database・Auth・`@supabase/ssr`・`supabase-js`・RLS・SQL マイグレーション・RPC・エラー調査）を扱う作業の前に、必ず `.agents/skills/supabase/SKILL.md` を参照してください。
  - `user_metadata` を認可判定に使わないこと、公開クライアントへ Secret Key を露出しないこと、`auth.role()` ではなく `TO` 句や `is_admin()` を用いること、`SECURITY DEFINER` 関数の権限最小化などセキュリティチェックリストを遵守してください。
- **`supabase-postgres-best-practices` スキルの必須確認**: Postgres のテーブル・カラム設計・マイグレーション・インデックス・トリガー・関数・RLS ポリシー・クエリ作成・チューニングを行う前に、必ず `.agents/skills/supabase-postgres-best-practices/SKILL.md`（および関連する `references/*.md`）を参照してください。

## React / Next.js スキル・実装ルール
- **`vercel-react-best-practices` スキルの参照**: `apps/cms`（Next.js App Router / React）および `apps/website` の React アイランドコンポーネントを設計・実装・レビューする際は、`.agents/skills/vercel-react-best-practices/SKILL.md` を参照し、ウォーターフォール排除（並列フェッチ・遅延 `await`）、Server Actions の認証・認可チェック（`server-auth-actions`）、RSC シリアライズ最小化、バンドルサイズおよび再レンダリングの最適化を行ってください。
- **`vercel-react-view-transitions` スキルの参照**: React / Next.js で `<ViewTransition>`、`addTransitionType`、ページ遷移・リスト並び替え・共有要素アニメーションを実装する際は、`.agents/skills/vercel-react-view-transitions/SKILL.md` を参照してください（サードパーティアニメーションよりネイティブ View Transitions を使う場合、および `apps/cms` での画面遷移演出に適用）。

## Modern Web Guidance とブラウザサポート方針
- **スキルの必須確認**: HTML・CSS・クライアントサイドJavaScript（UIコンポーネント、ポップオーバー、脚注、アニメーション、テーマ切替、Core Web Vitals 最適化など）を新規作成・修正する際は、コードを書く前に必ず `modern-web-guidance` スキル（`.agents/skills/modern-web-guidance/SKILL.md`）を参照してください（`pnpx modern-web-guidance@latest search "<英語の短い検索クエリ>"` および `pnpx modern-web-guidance@latest retrieve "<id>"` を実行）。
- **ブラウザサポート方針**: デフォルトでは **Baseline Widely available** の機能を基準とします。**Newly available** な機能（CSS Anchor Positioning、`@starting-style` など）を採用する場合は、重いJavaScriptライブラリに頼らず、軽量なプログレッシブエンハンスメントやCSSフォールバックを組み合わせて実装してください。

## 仕様の正本（Source of Truth）
- データベーススキーマ、ルーティング、独自Markdown構文（`::youtube[id]`、`:spoiler` / `:::spoiler`、コールアウト、脚注、OGPブロックリンクカード、ファビコン付きインラインリンクなど）を設計・実装する際は、必ず事前に `docs/PLANS.md` を参照して仕様と整合性を取ってください。
