'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { MediaObject } from '@hcbnet/types';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Expand,
  Folder,
  FolderMove,
  InfoCircle,
  Minimize,
  Trash,
} from 'reicon-react';
import { formatFileSize } from '@/components/arc/file-dropzone/file-dropzone';
import { formatDateTimeJa } from '@/lib/cms/types';
import { resolveMediaFolder } from '@/lib/media/folders';
import styles from './MediaLightbox.module.css';

export interface MediaLightboxProps {
  /** 現在一覧に表示されているメディア配列（前後切替に使用） */
  items: MediaObject[];
  /** プレビュー表示中のメディア（`null` のときは非表示） */
  activeItem: MediaObject | null;
  /** プレビュー対象の変更・閉鎖コールバック */
  onActiveItemChange: (next: MediaObject | null) => void;
  /** URL コピー実行コールバック */
  onCopyUrl: (item: MediaObject) => Promise<void> | void;
  /** 保存先移動ダイアログを開くコールバック */
  onRequestMove: (item: MediaObject) => void;
  /** 削除確認ダイアログを開くコールバック */
  onRequestDelete: (item: MediaObject) => void;
  /** 移動・削除確認などの前面ダイアログが開いている場合は `true` */
  hasForegroundModal?: boolean;
}

const FOLDER_LABEL_MAP: Record<string, string> = {
  blog: 'blog',
  diary: 'diary',
  works: 'works',
  girls: 'girls',
  gadgets: 'gadgets',
  about: 'about',
  other: 'その他',
};

/**
 * オブジェクトキーの拡張子から表示用の画像フォーマット名を導出する。
 *
 * @param key R2 オブジェクトキー
 * @returns 大文字表記の画像形式（不明時は `'不明'`）
 */
function inferFormatLabel(key: string): string {
  const ext = key.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'JPEG';
    case 'png':
      return 'PNG';
    case 'webp':
      return 'WebP';
    case 'gif':
      return 'GIF';
    case 'avif':
      return 'AVIF';
    case 'svg':
      return 'SVG';
    default:
      return ext ? ext.toUpperCase() : '不明';
  }
}

/**
 * Media ページで画像をクリックしたときに表示する全画面プレビュー（Lightbox）。
 * 左側にフルサイズ画像キャンバス・上部アクションバー・前後ナビゲーションを配置し、
 * 右側に開閉可能なメタデータサイドパネルを表示する。
 *
 * @param props 一覧配列・選択中アイテム・各種操作ハンドラ
 * @returns 全画面プレビュー JSX 要素
 */
export function MediaLightbox({
  items,
  activeItem,
  onActiveItemChange,
  onCopyUrl,
  onRequestMove,
  onRequestDelete,
  hasForegroundModal = false,
}: MediaLightboxProps) {
  const [infoOpen, setInfoOpen] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 860px)').matches
      : true,
  );
  const [zoomedKey, setZoomedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{
    key: string;
    width: number;
    height: number;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const open = activeItem !== null;
  const zoomed = Boolean(activeItem && zoomedKey === activeItem.key);

  const activeIndex = useMemo(() => {
    if (!activeItem) {
      return -1;
    }
    return items.findIndex((entry) => entry.key === activeItem.key);
  }, [items, activeItem]);

  const prevItem = activeIndex > 0 ? items[activeIndex - 1] ?? null : null;
  const nextItem =
    activeIndex >= 0 && activeIndex < items.length - 1
      ? items[activeIndex + 1] ?? null
      : null;

  // コピー完了インジケーターのタイマーをクリーンアップ
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // 前後 1 枚の画像をバックグラウンドで軽くプリロードして切替を即時化
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      return;
    }
    const targets = [prevItem?.url, nextItem?.url].filter(
      (url): url is string => Boolean(url),
    );
    const loaders = targets.map((url) => {
      const img = new window.Image();
      img.decoding = 'async';
      img.src = url;
      return img;
    });
    return () => {
      for (const img of loaders) {
        img.src = '';
      }
    };
  }, [open, prevItem?.url, nextItem?.url]);

  // キーボード操作（左右矢印で前後画像移動、`i` で情報パネル開閉）
  useEffect(() => {
    if (!open || hasForegroundModal) {
      return;
    }

    /**
     * プレビュー表示中のキーボードショートカットを処理する。
     *
     * @param event キーボードイベント
     */
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowLeft' && prevItem) {
        event.preventDefault();
        setZoomedKey(null);
        onActiveItemChange(prevItem);
      } else if (event.key === 'ArrowRight' && nextItem) {
        event.preventDefault();
        setZoomedKey(null);
        onActiveItemChange(nextItem);
      } else if (event.key === 'i' || event.key === 'I') {
        event.preventDefault();
        setInfoOpen((prev) => !prev);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, hasForegroundModal, prevItem, nextItem, onActiveItemChange]);

  /**
   * 現在の画像 URL をコピーし、短時間チェックマークを表示する。
   */
  async function handleCopy() {
    if (!activeItem) {
      return;
    }
    await onCopyUrl(activeItem);
    setCopiedKey(activeItem.key);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
      copyTimerRef.current = null;
    }, 1600);
  }

  /**
   * 前または次の画像へ切り替える。
   *
   * @param target 移動先のメディアオブジェクト
   */
  function navigateTo(target: MediaObject | null) {
    if (!target) {
      return;
    }
    setZoomedKey(null);
    onActiveItemChange(target);
  }

  /**
   * 現在プレビュー中の画像の原寸拡大表示を切り替える。
   */
  function toggleZoom() {
    if (!activeItem) {
      return;
    }
    setZoomedKey((prev) => (prev === activeItem.key ? null : activeItem.key));
  }

  const fileName = activeItem
    ? (activeItem.key.split('/').pop() ?? activeItem.key)
    : '';
  const folderKey = activeItem ? resolveMediaFolder(activeItem.key) : 'other';
  const folderLabel = FOLDER_LABEL_MAP[folderKey] ?? folderKey;
  const isCopied = Boolean(activeItem && copiedKey === activeItem.key);
  const resolvedDims =
    activeItem && dimensions?.key === activeItem.key ? dimensions : null;
  const sizeSummary = activeItem
    ? resolvedDims
      ? `${resolvedDims.width} × ${resolvedDims.height} ・ ${formatFileSize(activeItem.size)}`
      : formatFileSize(activeItem.size)
    : '';

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !hasForegroundModal) {
          onActiveItemChange(null);
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={styles.overlay} />
        <DialogPrimitive.Content
          className={styles.content}
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            if (hasForegroundModal) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            if (hasForegroundModal) {
              event.preventDefault();
            }
          }}
        >
          {activeItem ? (
            <>
              {!infoOpen ? (
                <DialogPrimitive.Title className={styles.srOnly}>
                  {fileName} のプレビュー
                </DialogPrimitive.Title>
              ) : null}

              {/* 左側: フルスクリーン画像ステージ */}
              <div className={styles.stage}>
                <header className={styles.topBar}>
                  <div className={styles.topBarGroup}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label="全画面プレビューを閉じる"
                      title="閉じる（Esc）"
                      onClick={() => onActiveItemChange(null)}
                    >
                      <ArrowLeft size={18} aria-hidden="true" />
                    </button>
                    {activeIndex >= 0 ? (
                      <span className={styles.counter}>
                        {activeIndex + 1} / {items.length}
                      </span>
                    ) : null}
                  </div>

                  <div className={styles.topBarGroup}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      data-tone={isCopied ? 'success' : undefined}
                      aria-label="画像 URL をコピー"
                      title="URL をコピー"
                      onClick={() => void handleCopy()}
                    >
                      {isCopied ? (
                        <Check size={17} aria-hidden="true" />
                      ) : (
                        <Copy size={17} aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label="保存先フォルダを移動"
                      title="保存先を移動"
                      onClick={() => onRequestMove(activeItem)}
                    >
                      <FolderMove size={17} aria-hidden="true" />
                    </button>

                    <a
                      href={activeItem.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={fileName}
                      className={styles.iconBtn}
                      aria-label="元画像を新しいタブで開く・ダウンロード"
                      title="元画像を開く"
                    >
                      <Download size={17} aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      className={styles.iconBtn}
                      data-active={zoomed ? 'true' : 'false'}
                      aria-label={zoomed ? '画面サイズに収める' : '原寸で拡大表示'}
                      aria-pressed={zoomed}
                      title={zoomed ? '画面に合わせる' : '原寸表示'}
                      onClick={toggleZoom}
                    >
                      {zoomed ? (
                        <Minimize size={17} aria-hidden="true" />
                      ) : (
                        <Expand size={17} aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      className={styles.iconBtn}
                      data-active={infoOpen ? 'true' : 'false'}
                      aria-label={
                        infoOpen ? 'メタデータパネルを閉じる' : 'メタデータパネルを表示'
                      }
                      aria-pressed={infoOpen}
                      title="情報パネル（I）"
                      onClick={() => setInfoOpen((prev) => !prev)}
                    >
                      <InfoCircle size={17} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className={styles.iconBtn}
                      data-tone="danger"
                      aria-label="この画像を削除"
                      title="削除"
                      onClick={() => onRequestDelete(activeItem)}
                    >
                      <Trash size={17} aria-hidden="true" />
                    </button>
                  </div>
                </header>

                <div
                  className={styles.canvas}
                  data-zoomed={zoomed ? 'true' : 'false'}
                >
                  {prevItem ? (
                    <button
                      type="button"
                      className={`${styles.navBtn} ${styles.navPrev}`}
                      aria-label="前の画像へ"
                      title="前の画像（←）"
                      onClick={() => navigateTo(prevItem)}
                    >
                      <ChevronLeft size={18} aria-hidden="true" />
                    </button>
                  ) : null}

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={activeItem.key}
                    src={activeItem.url}
                    alt={fileName}
                    decoding="async"
                    draggable={false}
                    className={styles.previewImage}
                    onClick={toggleZoom}
                    onLoad={(event) => {
                      const img = event.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setDimensions({
                          key: activeItem.key,
                          width: img.naturalWidth,
                          height: img.naturalHeight,
                        });
                      }
                    }}
                  />

                  {nextItem ? (
                    <button
                      type="button"
                      className={`${styles.navBtn} ${styles.navNext}`}
                      aria-label="次の画像へ"
                      title="次の画像（→）"
                      onClick={() => navigateTo(nextItem)}
                    >
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* 右側: メタデータサイドパネル */}
              {infoOpen ? (
                <aside
                  className={styles.sidebar}
                  aria-label="画像のメタデータ"
                >
                  <div className={styles.sidebarHeader}>
                    <button
                      type="button"
                      className={styles.sidebarCloseBtn}
                      onClick={() => setInfoOpen(false)}
                    >
                      <ChevronRight size={16} aria-hidden="true" />
                      <span>閉じる</span>
                    </button>
                  </div>

                  <div className={styles.sidebarBody}>
                    <DialogPrimitive.Title className={styles.fileTitle}>
                      {fileName}
                    </DialogPrimitive.Title>

                    <div className={styles.folderSummary}>
                      <span className={styles.folderIconBox} aria-hidden="true">
                        <Folder size={16} />
                      </span>
                      <div className={styles.folderSummaryText}>
                        <span className={styles.folderName}>{folderLabel}</span>
                        <span className={styles.folderDate}>
                          {formatDateTimeJa(activeItem.lastModified)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={styles.copyActionBtn}
                      data-copied={isCopied ? 'true' : 'false'}
                      onClick={() => void handleCopy()}
                    >
                      {isCopied ? (
                        <>
                          <Check size={14} aria-hidden="true" />
                          <span>URL をコピーしました</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} aria-hidden="true" />
                          <span>配信 URL をコピー</span>
                        </>
                      )}
                    </button>

                    <dl className={styles.metaList}>
                      <div className={styles.metaRow}>
                        <dt className={styles.metaLabel}>フォルダ</dt>
                        <dd className={styles.metaValue}>{folderLabel}</dd>
                      </div>
                      <div className={styles.metaRow}>
                        <dt className={styles.metaLabel}>更新日時</dt>
                        <dd className={styles.metaValue}>
                          {formatDateTimeJa(activeItem.lastModified)}
                        </dd>
                      </div>
                      <div className={styles.metaRow}>
                        <dt className={styles.metaLabel}>画像サイズ</dt>
                        <dd className={styles.metaValue}>{sizeSummary}</dd>
                      </div>
                      <div className={styles.metaRow}>
                        <dt className={styles.metaLabel}>ファイル形式</dt>
                        <dd className={styles.metaValue}>
                          {inferFormatLabel(activeItem.key)}
                        </dd>
                      </div>
                      <div className={styles.metaRow}>
                        <dt className={styles.metaLabel}>保存先キー</dt>
                        <dd
                          className={`${styles.metaValue} ${styles.metaValueMono}`}
                        >
                          {activeItem.key}
                        </dd>
                      </div>
                      <div className={styles.metaRow}>
                        <dt className={styles.metaLabel}>配信 URL</dt>
                        <dd
                          className={`${styles.metaValue} ${styles.metaValueMono}`}
                        >
                          {activeItem.url}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </aside>
              ) : null}
            </>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
