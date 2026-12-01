import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

/**
 * 各管理画面ページの最上部に配置する統一ページヘッダー。
 * 1画面につき1つの `h1` と簡潔な説明、および右側の主要アクションスロットを提供する。
 *
 * @param props タイトル・説明文・アクション要素
 * @returns ページヘッダー JSX 要素
 */
export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 border-b border-(--border-subtle) pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 flex-1 space-y-1.5">
        <h1
          className="text-(--foreground)"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'var(--text-3xl)',
            fontWeight: 500,
            letterSpacing: 'var(--tracking-display)',
            lineHeight: 'var(--leading-display)',
          }}
        >
          {title}
        </h1>
        {description ? (
          <p
            className="text-(--text-secondary)"
            style={{ fontSize: 'var(--text-sm)' }}
          >
            {description}
          </p>
        ) : null}
      </div>
      {action ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>
      ) : null}
    </header>
  );
}
