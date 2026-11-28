'use client';

import type { ReactNode } from 'react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';

/**
 * `next-themes` の `ThemeProvider` をラップし、`class` と `data-theme` の両属性で
 * ライト／ダーク／システムの3状態テーマ切替を提供するクライアントプロバイダー。
 *
 * @param props 子要素を含むプロパティ
 * @returns テーマコンテキストプロバイダー要素
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute={['class', 'data-theme']}
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
