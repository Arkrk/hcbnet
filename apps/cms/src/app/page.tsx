import { renderMarkdown } from '@hcbnet/markdown';
import { Home } from 'reicon-react';
import { ThemeSwitcher } from '@/components/layout/ThemeSwitcher';

/**
 * CMSのトップダッシュボードページ（サーバーコンポーネント）。
 * 共通Markdownパイプライン・Arc UI・テーマ切替・Reiconの統合プレビューを表示する。
 *
 * @returns ダッシュボード画面のJSX要素
 */
export default async function DashboardPage() {
  const { html } = await renderMarkdown(`
## CMS 基盤セットアップ完了

\`@hcbnet/markdown\`、**Arc UI**、**next-themes**、**Reicon** の統合テスト表示です。

:::important[Phase 1 確認]
CMS プレビューと公開ブログで同一の \`packages/markdown\` パイプラインを使用します。
:::
`);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-(--border) pb-5">
        <div className="flex items-center gap-2.5">
          <Home size={20} />
          <h1 className="text-xl font-semibold tracking-tight">hcbnet CMS</h1>
        </div>
        <ThemeSwitcher />
      </header>

      <section className="rounded-2xl border border-(--border) bg-(--surface) p-6">
        <div
          className="md-content"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </section>
    </main>
  );
}
