import type { ReactNode } from 'react';

export interface SplitPaneLayoutProps {
  editorPane: ReactNode;
  previewPane: ReactNode;
}

/**
 * エディタ本体とライブプレビューをデスクトップ幅では 2 カラム分割、
 * モバイル幅では縦積みで表示するレイアウトコンポーネント。
 *
 * @param props 左ペイン（エディタ）と右ペイン（プレビュー）の JSX 要素
 * @returns 分割レイアウト JSX 要素
 */
export function SplitPaneLayout({
  editorPane,
  previewPane,
}: SplitPaneLayoutProps) {
  return (
    <div className="grid grid-cols-1 divide-y divide-(--border) xl:grid-cols-2 xl:divide-x xl:divide-y-0">
      <div className="min-w-0">{editorPane}</div>
      <div className="min-w-0 rounded-b-[calc(var(--radius-panel)-1px)] bg-(--background) xl:rounded-r-[calc(var(--radius-panel)-1px)] xl:rounded-bl-none">
        <div
          className="border-b border-(--border) bg-(--surface-muted) px-4 py-2 text-(--text-secondary) xl:rounded-tr-[calc(var(--radius-panel)-1px)]"
          style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}
        >
          ライブプレビュー（公開サイト同一スタイル）
        </div>
        {previewPane}
      </div>
    </div>
  );
}
