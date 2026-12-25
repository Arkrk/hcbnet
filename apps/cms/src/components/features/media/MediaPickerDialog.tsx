'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaListResult, MediaObject } from '@hcbnet/types';
import { Gallery, Refresh, Upload } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  ContentTabsBar,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import {
  MEDIA_FILE_ACCEPT,
  MEDIA_FOLDER_TABS,
  resolveMediaFolder,
  uploadMediaFile,
  type MediaFolderTabValue,
} from '@/lib/media/folders';
import { MediaGrid } from './MediaGrid';
import styles from './MediaPickerDialog.module.css';

export interface SelectedMediaItem {
  url: string;
  key: string;
}

export interface MediaPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (url: string, key?: string) => void;
  /** 複数選択を許可する場合に指定する（記事本文への挿入など） */
  multiple?: boolean;
  /** `multiple` 有効時に複数選択を確定したときのコールバック */
  onSelectMultiple?: (items: SelectedMediaItem[]) => void;
  folder?: string;
  title?: string;
}

const PICKER_CACHE_TTL_MS = 60_000;
const PICKER_RENDER_BATCH_SIZE = 36;

interface MediaPickerCache {
  items: MediaObject[];
  nextCursor: string | null;
  isTruncated: boolean;
  fetchedAt: number;
}

let cachedPickerList: MediaPickerCache | null = null;

/**
 * Cloudflare R2 のメディアライブラリからフォトグリッドで画像を選択、
 * またはアップロードボタンから新規画像を直接アップロードして公開 URL を取得する共通ダイアログ。
 * 高さは固定され、メディアページと同一のプレフィックス選択タブを備える。
 * `multiple` を有効にすると複数枚をまとめて選択・挿入できる。
 *
 * @param props 開閉状態・選択時コールバック・複数選択設定・保存先フォルダ名・タイトル
 * @returns メディアピッカーダイアログ JSX 要素
 */
export function MediaPickerDialog({
  open,
  onOpenChange,
  onSelect,
  multiple = false,
  onSelectMultiple,
  folder = 'blog',
  title = '画像を選択',
}: MediaPickerDialogProps) {
  const [items, setItems] = useState<MediaObject[]>(
    () => cachedPickerList?.items ?? [],
  );
  const [nextCursor, setNextCursor] = useState<string | null>(
    () => cachedPickerList?.nextCursor ?? null,
  );
  const [isTruncated, setIsTruncated] = useState<boolean>(
    () => cachedPickerList?.isTruncated ?? false,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [loadedTick, setLoadedTick] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<MediaFolderTabValue>('all');
  const [uploading, setUploading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<string[]>([]);
  const [renderBatch, setRenderBatch] = useState<{
    folder: MediaFolderTabValue;
    limit: number;
  }>({ folder: 'all', limit: PICKER_RENDER_BATCH_SIZE });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { toast } = useToastStack();

  /**
   * ダイアログ開閉状態を更新し、閉じる際に複数選択状態をリセットする。
   *
   * @param nextOpen 新しい開閉状態
   */
  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setSelectedOrder([]);
        setError(null);
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    const forceRefresh = reloadTick > 0;
    const hasFreshCache =
      !forceRefresh &&
      cachedPickerList !== null &&
      Date.now() - cachedPickerList.fetchedAt < PICKER_CACHE_TTL_MS;

    if (hasFreshCache && cachedPickerList) {
      const snapshot = cachedPickerList;
      queueMicrotask(() => {
        setItems(snapshot.items);
        setNextCursor(snapshot.nextCursor);
        setIsTruncated(snapshot.isTruncated);
        setError(null);
        setLoadedTick(reloadTick);
      });
      return;
    }

    const controller = new AbortController();
    const targetTick = reloadTick;

    fetch('/api/media?limit=60', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as
          | (MediaListResult & { error?: string })
          | null;

        if (!response.ok || !data || !Array.isArray(data.items)) {
          setError(data?.error ?? '画像一覧の取得に失敗しました。');
          setLoadedTick(targetTick);
          return;
        }
        cachedPickerList = {
          items: data.items,
          nextCursor: data.nextCursor,
          isTruncated: data.isTruncated,
          fetchedAt: Date.now(),
        };
        setItems(data.items);
        setNextCursor(data.nextCursor);
        setIsTruncated(data.isTruncated);
        setError(null);
        setLoadedTick(targetTick);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setError('メディア API への接続に失敗しました。');
        setLoadedTick(targetTick);
      });

    return () => {
      controller.abort();
    };
  }, [open, reloadTick]);

  const loading = open && loadedTick !== reloadTick;

  /**
   * ページネーションカーソルを使って追加のメディア画像を読み込む。
   */
  async function handleLoadMore() {
    if (!nextCursor || loadingMore) {
      return;
    }
    setLoadingMore(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        limit: '60',
        cursor: nextCursor,
      });
      const response = await fetch(`/api/media?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = (await response.json().catch(() => null)) as
        | (MediaListResult & { error?: string })
        | null;

      if (!response.ok || !data || !Array.isArray(data.items)) {
        setError(data?.error ?? '追加画像の取得に失敗しました。');
        return;
      }

      setItems((prev) => {
        const merged = [...prev, ...data.items];
        cachedPickerList = {
          items: merged,
          nextCursor: data.nextCursor,
          isTruncated: data.isTruncated,
          fetchedAt: Date.now(),
        };
        return merged;
      });
      setNextCursor(data.nextCursor);
      setIsTruncated(data.isTruncated);
    } catch {
      setError('メディア API への接続に失敗しました。');
    } finally {
      setLoadingMore(false);
    }
  }

  /**
   * アップロードボタン経由で選択されたファイルを R2 へアップロードする。
   * 単一選択モードではそのまま確定して閉じ、複数選択モードでは一覧先頭へ追加して選択状態にする。
   *
   * @param event ファイル入力の change イベント
   */
  async function handleFileInputChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (selectedFiles.length === 0) {
      return;
    }

    const filesToUpload = multiple ? selectedFiles : selectedFiles.slice(0, 1);

    setUploading(true);
    setError(null);
    try {
      const uploadedItems: MediaObject[] = [];
      for (const file of filesToUpload) {
        const uploaded = await uploadMediaFile(file, folder);
        uploadedItems.push({
          key: uploaded.key,
          url: uploaded.url,
          size: uploaded.size,
          lastModified: new Date().toISOString(),
        });
      }

      const uploadedKeySet = new Set(uploadedItems.map((item) => item.key));
      setItems((prev) => {
        const merged = [
          ...uploadedItems,
          ...prev.filter((existing) => !uploadedKeySet.has(existing.key)),
        ];
        if (cachedPickerList) {
          cachedPickerList = {
            ...cachedPickerList,
            items: merged,
            fetchedAt: Date.now(),
          };
        }
        return merged;
      });

      toast({
        type: 'success',
        title:
          uploadedItems.length === 1
            ? '画像をアップロードしました'
            : `${uploadedItems.length} 件の画像をアップロードしました`,
        description:
          uploadedItems.length === 1 ? uploadedItems[0]?.key : undefined,
      });

      if (!multiple) {
        const first = uploadedItems[0];
        if (first) {
          onSelect(first.url, first.key);
          handleDialogOpenChange(false);
        }
        return;
      }

      setSelectedOrder((prev) => {
        const next = [...prev];
        for (const uploaded of uploadedItems) {
          if (!next.includes(uploaded.key)) {
            next.push(uploaded.key);
          }
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '画像のアップロードに失敗しました。',
      );
    } finally {
      setUploading(false);
    }
  }

  /**
   * グリッド上の画像タイルをクリックした際の選択処理を実行する。
   *
   * @param item クリックされたメディアオブジェクト
   */
  const handlePickItem = useCallback(
    (item: MediaObject) => {
      if (!multiple) {
        onSelect(item.url, item.key);
        handleDialogOpenChange(false);
        return;
      }

      setSelectedOrder((prev) =>
        prev.includes(item.key)
          ? prev.filter((key) => key !== item.key)
          : [...prev, item.key],
      );
    },
    [multiple, onSelect, handleDialogOpenChange],
  );

  /**
   * 複数選択された画像を選択順のまま確定して呼び出し元へ返す。
   */
  function handleConfirmMultiple() {
    const itemByKey = new Map(items.map((item) => [item.key, item]));
    const picked: SelectedMediaItem[] = [];
    for (const key of selectedOrder) {
      const found = itemByKey.get(key);
      if (found) {
        picked.push({ url: found.url, key: found.key });
      }
    }
    if (picked.length === 0) {
      return;
    }

    if (onSelectMultiple) {
      onSelectMultiple(picked);
    } else {
      for (const entry of picked) {
        onSelect(entry.url, entry.key);
      }
    }
    handleDialogOpenChange(false);
  }

  const tabs: ContentTabItem[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const prefix = resolveMediaFolder(item.key);
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
    return MEDIA_FOLDER_TABS.map((tab) => ({
      value: tab.value,
      label: tab.label,
      count: tab.value === 'all' ? items.length : (counts.get(tab.value) ?? 0),
    }));
  }, [items]);

  const filteredItems = useMemo(() => {
    if (activeFolder === 'all') {
      return items;
    }
    return items.filter((item) => resolveMediaFolder(item.key) === activeFolder);
  }, [items, activeFolder]);

  const visibleLimit =
    renderBatch.folder === activeFolder
      ? renderBatch.limit
      : PICKER_RENDER_BATCH_SIZE;

  const renderedItems = useMemo(
    () =>
      filteredItems.length > visibleLimit
        ? filteredItems.slice(0, visibleLimit)
        : filteredItems,
    [filteredItems, visibleLimit],
  );

  const hasMoreLocalItems = filteredItems.length > visibleLimit;

  useEffect(() => {
    if (!open || !hasMoreLocalItems) {
      return;
    }
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRenderBatch((prev) => ({
            folder: activeFolder,
            limit:
              (prev.folder === activeFolder
                ? prev.limit
                : PICKER_RENDER_BATCH_SIZE) + PICKER_RENDER_BATCH_SIZE,
          }));
        }
      },
      { rootMargin: '320px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, hasMoreLocalItems, activeFolder]);

  const selectedKeySet = useMemo(() => new Set(selectedOrder), [selectedOrder]);
  const uploadButtonVariant = multiple ? 'secondary' : 'primary';

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent
        className={styles.dialogWide}
        title={title}
        aria-describedby={undefined}
      >
        <div className={styles.layout}>
          <div className={styles.tabsBarWrap}>
            <ContentTabsBar
              tabs={tabs}
              activeTab={activeFolder}
              onTabChange={(nextTab) =>
                setActiveFolder(nextTab as MediaFolderTabValue)
              }
              ariaLabel="メディアプレフィックスタブ"
              trailing={
                <div className={styles.toolbarActions}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="画像一覧を更新"
                    loading={loading}
                    onClick={() => setReloadTick((prev) => prev + 1)}
                  >
                    <Refresh size={15} aria-hidden="true" />
                  </Button>

                  <span className={styles.uploadDesktop}>
                    <Button
                      type="button"
                      variant={uploadButtonVariant}
                      size="sm"
                      loading={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Upload size={14} aria-hidden="true" />
                        <span>アップロード</span>
                      </span>
                    </Button>
                  </span>

                  <span className={styles.uploadMobile}>
                    <Button
                      type="button"
                      variant={uploadButtonVariant}
                      size="icon-sm"
                      aria-label="画像をアップロード"
                      loading={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={15} aria-hidden="true" />
                    </Button>
                  </span>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={MEDIA_FILE_ACCEPT}
                    multiple={multiple}
                    className={styles.hiddenInput}
                    onChange={(event) => void handleFileInputChange(event)}
                  />
                </div>
              }
            />
          </div>

          {error ? (
            <Alert tone="danger" title="エラー">
              {error}
            </Alert>
          ) : null}

          <div className={styles.scrollArea}>
            {loading && items.length === 0 ? (
              <div className={styles.skeletonGrid} aria-label="画像を読み込み中">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div key={idx} className={styles.skeletonTile}>
                    <Skeleton label="画像を読み込み中" lines={2} />
                  </div>
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className={styles.emptyWrap}>
                <EmptyState
                  title="表示できる画像がありません"
                  description={
                    activeFolder !== 'all'
                      ? '別のプレフィックスタブに切り替えるか、新しい画像をアップロードしてください。'
                      : '右上のアップロードボタンから新しい画像をアップロードできます。'
                  }
                  icon={<Gallery size={22} aria-hidden="true" />}
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Upload size={14} aria-hidden="true" />
                        <span>画像をアップロード</span>
                      </span>
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3 pb-2">
                <MediaGrid
                  items={renderedItems}
                  mode="pick"
                  multiple={multiple}
                  selectedKeys={multiple ? selectedKeySet : undefined}
                  onPick={handlePickItem}
                  ariaLabel="選択可能なメディア画像一覧"
                />

                {hasMoreLocalItems ? (
                  <div ref={sentinelRef} className="h-px w-full" aria-hidden="true" />
                ) : null}

                {!hasMoreLocalItems && isTruncated && nextCursor ? (
                  <div className="flex justify-center pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={loadingMore}
                      onClick={() => void handleLoadMore()}
                    >
                      さらに読み込む
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {multiple ? (
            <div className={styles.pickerFooter}>
              <span className={styles.selectionStatus}>
                {selectedOrder.length > 0
                  ? `${selectedOrder.length} 件選択中`
                  : '画像をクリックして選択'}
              </span>
              <div className={styles.footerActions}>
                {selectedOrder.length > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedOrder([])}
                  >
                    選択を解除
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={selectedOrder.length === 0}
                  onClick={handleConfirmMultiple}
                >
                  {selectedOrder.length > 0
                    ? `${selectedOrder.length} 件を挿入`
                    : '画像を挿入'}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
