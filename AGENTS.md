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
- **アイコンセット**: 両アプリ共通の基本アイコンセットとして **Reicon**（`https://reicon.dev`）を使用してください。
- **ダークモード**: 両アプリともに「ライト / ダーク / システム」の3状態テーマ切替に対応させてください。`apps/cms` では **`next-themes`** を使用します。

## Modern Web Guidance とブラウザサポート方針
- **スキルの必須確認**: HTML・CSS・クライアントサイドJavaScript（UIコンポーネント、ポップオーバー、脚注、アニメーション、テーマ切替、Core Web Vitals 最適化など）を新規作成・修正する際は、コードを書く前に必ず `modern-web-guidance` スキルを参照してください（`pnpx modern-web-guidance@latest search "<英語の短い検索クエリ>"` および `pnpx modern-web-guidance@latest retrieve "<id>"` を実行）。
- **ブラウザサポート方針**: デフォルトでは **Baseline Widely available** の機能を基準とします。**Newly available** な機能（CSS Anchor Positioning、`@starting-style` など）を採用する場合は、重いJavaScriptライブラリに頼らず、軽量なプログレッシブエンハンスメントやCSSフォールバックを組み合わせて実装してください。

## 仕様の正本（Source of Truth）
- データベーススキーマ、ルーティング、独自Markdown構文（`::youtube[id]`、`:spoiler` / `:::spoiler`、コールアウト、脚注、OGPブロックリンクカード、ファビコン付きインラインリンクなど）を設計・実装する際は、必ず事前に `docs/PLANS.md` を参照して仕様と整合性を取ってください。
