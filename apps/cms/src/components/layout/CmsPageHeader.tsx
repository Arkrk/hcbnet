'use client';

import type { ReactNode } from 'react';
import { MobileMenuButton } from './CmsMobileMenuContext';
import styles from './CmsPageHeader.module.css';

export interface CmsPageHeaderProps {
  /** ページタイトル（1画面1つの `h1` として描画） */
  title: string;
  /** `h1` 要素へ割り当てる任意の ID（`aria-labelledby` 連携用） */
  titleId?: string;
  /** ヘッダー右端に配置するページ固有の操作群（検索・作成・保存ボタン等） */
  actions?: ReactNode;
  /** ヘッダー直下に一体で添えるサブ行（モバイル検索バー等・任意） */
  subRow?: ReactNode;
}

/**
 * 全管理ページ共通のスリムトップヘッダーバー。
 * 記事エディタヘッダーと同一の高さ（52px）・枠線・背景で統一し、
 * 左側にモバイル用ハンバーガーボタンと `h1` タイトル、右側にページ固有アクションを配置する。
 *
 * @param props タイトル・タイトル ID・右側アクション・任意サブ行
 * @returns 共通トップヘッダーバー JSX 要素
 */
export function CmsPageHeader({
  title,
  titleId,
  actions,
  subRow,
}: CmsPageHeaderProps) {
  return (
    <header className={styles.topBar}>
      <div className={styles.bar}>
        <div className={styles.left}>
          <MobileMenuButton />
          <h1 id={titleId} className={styles.title}>
            {title}
          </h1>
        </div>

        {actions ? <div className={styles.right}>{actions}</div> : null}
      </div>
      {subRow}
    </header>
  );
}

export { styles as cmsPageHeaderStyles };
