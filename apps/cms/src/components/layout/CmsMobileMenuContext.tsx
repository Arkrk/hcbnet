'use client';

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useRef } from 'react';
import { Menu } from 'reicon-react';
import styles from './CmsPageHeader.module.css';

export interface CmsMobileMenuContextValue {
  openMobileMenu: () => void;
  mobileMenuOpen: boolean;
  drawerId: string;
  registerOpenButton: (node: HTMLButtonElement | null) => void;
}

const CmsMobileMenuContext = createContext<CmsMobileMenuContextValue | null>(
  null,
);

export interface CmsMobileMenuProviderProps {
  value: CmsMobileMenuContextValue;
  children: ReactNode;
}

/**
 * モバイルサイドバーの開閉状態とトリガー参照を各ページの共通ヘッダーへ共有するプロバイダ。
 *
 * @param props コンテキスト値と子要素
 * @returns コンテキストプロバイダ JSX 要素
 */
export function CmsMobileMenuProvider({
  value,
  children,
}: CmsMobileMenuProviderProps) {
  return (
    <CmsMobileMenuContext.Provider value={value}>
      {children}
    </CmsMobileMenuContext.Provider>
  );
}

/**
 * 現在の CMS シェルが提供するモバイルサイドバー制御コンテキストを取得する。
 *
 * @returns モバイルメニュー制御値（シェル外では `null`）
 */
export function useCmsMobileMenu(): CmsMobileMenuContextValue | null {
  return useContext(CmsMobileMenuContext);
}

/**
 * モバイル幅（`< 1024px`）でのみ各ページヘッダー左端に表示するハンバーガーメニューボタン。
 * デスクトップ幅ではサイドバーが常時表示されるため自動的に非表示となる。
 *
 * @returns モバイルメニュー開閉ボタン（コンテキスト未提供時は `null`）
 */
export function MobileMenuButton() {
  const ctx = useCmsMobileMenu();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const registerOpenButton = ctx?.registerOpenButton;

  useEffect(() => {
    if (!registerOpenButton) {
      return;
    }
    registerOpenButton(buttonRef.current);
    return () => {
      registerOpenButton(null);
    };
  }, [registerOpenButton]);

  if (!ctx) {
    return null;
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className={styles.mobileMenuBtn}
      onClick={ctx.openMobileMenu}
      aria-label="メニューを開く"
      aria-expanded={ctx.mobileMenuOpen}
      aria-controls={ctx.drawerId}
    >
      <Menu size={18} aria-hidden="true" />
    </button>
  );
}
