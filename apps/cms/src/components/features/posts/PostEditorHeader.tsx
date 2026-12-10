'use client';

import type { RefObject } from 'react';
import Link from 'next/link';
import type { PostStatus } from '@hcbnet/types';
import { ArrowLeft, CloudUpload, Floppy2, SidebarRight } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { Tooltip } from '@/components/arc/tooltip/tooltip';
import { MobileMenuButton } from '@/components/layout/CmsMobileMenuContext';
import styles from './PostEditorWorkspace.module.css';

export interface PostEditorHeaderProps {
  /** 左側のパンくずに表示するセクション名（例: `Blog` / `Diary` / `Works` / `About`） */
  sectionLabel: string;
  /** 一覧へ戻るリンク先（固定ページなど戻り先がない場合は省略） */
  backHref?: string;
  /** 一覧へ戻るボタンのツールチップ・アクセシブル名 */
  backLabel?: string;
  title: string;
  status: PostStatus;
  settingsOpen?: boolean;
  settingsPaneId?: string;
  settingsToggleRef?: RefObject<HTMLButtonElement | null>;
  onToggleSettings?: () => void;
  saving: boolean;
  isEdit: boolean;
  hasUnsavedChanges: boolean;
}

/**
 * 記事・About ページ共通の集中執筆ヘッダーバー。
 * 左側に戻りボタン・デスクトップ向けパンくず（`Blog / {記事名}`）・保存状態、
 * 右側に `icon-sm` の公開設定開閉ボタンおよび右上端の保存／公開ボタン（モバイル幅では `icon-sm`）を配置する。
 *
 * @param props セクション名・遷移先・タイトル・保存状態・公開設定開閉ハンドラ
 * @returns エディタヘッダーバー JSX 要素
 */
export function PostEditorHeader({
  sectionLabel,
  backHref,
  backLabel,
  title,
  status,
  settingsOpen = false,
  settingsPaneId,
  settingsToggleRef,
  onToggleSettings,
  saving,
  isEdit,
  hasUnsavedChanges,
}: PostEditorHeaderProps) {
  const isPublished = status === 'published';
  const displayTitle = title.trim() || '無題';
  const resolvedBackLabel = backLabel ?? `${sectionLabel} 一覧に戻る`;
  const submitLabel = isPublished ? '保存して公開' : '下書きを保存';
  const SubmitIcon = isPublished ? CloudUpload : Floppy2;
  const showBreadcrumbSection =
    Boolean(backHref) || displayTitle !== sectionLabel;

  let saveStatusLabel = '保存済み';
  let saveStatusState: 'saved' | 'dirty' | 'saving' = 'saved';
  if (saving) {
    saveStatusLabel = '保存中...';
    saveStatusState = 'saving';
  } else if (hasUnsavedChanges || !isEdit) {
    saveStatusLabel = '未保存';
    saveStatusState = 'dirty';
  }

  return (
    <header className={styles.topBar}>
      <div className={styles.topBarPrimary}>
        {/* 左側: モバイルメニュー ＋ 戻るボタン ＋ パンくず（デスクトップ） ＋ 保存ステータス */}
        <div className={styles.topBarLeft}>
          <MobileMenuButton />

          {backHref ? (
            <Tooltip content={resolvedBackLabel} side="bottom">
              <Link href={backHref} className="no-underline">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={resolvedBackLabel}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                </Button>
              </Link>
            </Tooltip>
          ) : null}

          <div className={styles.headerBreadcrumb}>
            {showBreadcrumbSection ? (
              <>
                {backHref ? (
                  <Link href={backHref} className={styles.headerSectionLink}>
                    {sectionLabel}
                  </Link>
                ) : (
                  <span className={styles.headerSectionText}>
                    {sectionLabel}
                  </span>
                )}
                <span className={styles.headerSeparator} aria-hidden="true">
                  /
                </span>
              </>
            ) : null}
            <span className={styles.headerPostTitle} title={displayTitle}>
              {displayTitle}
            </span>
          </div>

          <span className={styles.saveStatus} aria-live="polite">
            <span
              className={styles.saveStatusDot}
              data-state={saveStatusState}
              aria-hidden="true"
            />
            <span>{saveStatusLabel}</span>
          </span>
        </div>

        {/* 右側: 公開設定トグル（icon-sm） ＋ 右上端の保存/公開ボタン */}
        <div className={styles.topBarRight}>
          {onToggleSettings ? (
            <Tooltip
              content={settingsOpen ? '公開設定を閉じる' : '公開設定を開く'}
              side="bottom"
            >
              <Button
                ref={settingsToggleRef}
                type="button"
                variant={settingsOpen ? 'secondary' : 'ghost'}
                size="icon-sm"
                aria-expanded={settingsOpen}
                aria-controls={settingsPaneId}
                aria-label={
                  settingsOpen ? '公開設定を閉じる' : '公開設定を開く'
                }
                onClick={onToggleSettings}
              >
                <SidebarRight size={16} aria-hidden="true" />
              </Button>
            </Tooltip>
          ) : null}

          <span className={styles.submitDesktop}>
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              <span className="inline-flex items-center gap-1.5">
                <SubmitIcon size={15} aria-hidden="true" />
                <span>{submitLabel}</span>
              </span>
            </Button>
          </span>

          <span className={styles.submitMobile}>
            <Tooltip content={submitLabel} side="bottom">
              <Button
                type="submit"
                variant="primary"
                size="icon-sm"
                loading={saving}
                aria-label={submitLabel}
              >
                <SubmitIcon size={15} aria-hidden="true" />
              </Button>
            </Tooltip>
          </span>
        </div>
      </div>
    </header>
  );
}
