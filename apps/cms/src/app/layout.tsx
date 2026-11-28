import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@/components/arc/foundation.css';
import './globals.css';
import { ThemeProvider } from '@/components/providers/ThemeProvider';

export const metadata: Metadata = {
  title: 'hcbnet CMS',
  description: '独自CMS管理画面',
};

/**
 * CMSアプリケーション全体のルートレイアウト。
 * グローバルCSSと Arc UI 基盤スタイルの読み込み、および `ThemeProvider` によるテーマ管理を提供する。
 *
 * @param props レイアウトの子要素を含むプロパティ
 * @returns ルートHTML構造のReact要素
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
