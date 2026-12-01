import type { Metadata } from 'next';
import { Geist, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import '@/components/arc/foundation.css';
import './globals.css';
import { ToastStack, ToastStackProvider } from '@/components/arc/toast-stack/toast-stack';
import { ThemeProvider } from '@/components/providers/ThemeProvider';

const geist = Geist({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-geist',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'hcbnet CMS',
    template: '%s | hcbnet CMS',
  },
  description: 'hcbnet コンテンツ管理システム',
};

/**
 * CMSアプリケーション全体のルートレイアウト。
 * Arc UI 基盤スタイル、フォント変数、テーマ管理、および通知用 ToastStackProvider を提供する。
 *
 * @param props レイアウトの子要素を含むプロパティ
 * @returns ルートHTML構造のReact要素
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="ja"
      className={`${geist.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <ToastStackProvider>
            {children}
            <ToastStack label="通知" position="bottom-right" />
          </ToastStackProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
