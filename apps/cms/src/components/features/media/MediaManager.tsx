'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  MediaListResult,
  MediaObject,
  MediaUploadResult,
} from '@hcbnet/types';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  FolderMove,
  Gallery,
  Refresh,
  Trash,
  Upload,
  Xmark,
} from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { CopyButton } from '@/components/arc/copy-button/copy-button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import {
  FileDropzone,
  formatFileSize,
  type FileDropzoneItem,
} from '@/components/arc/file-dropzone/file-dropzone';
import { motionTokens } from '@/components/arc/lib/motion-tokens';
import { Select } from '@/components/arc/select/select';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  ContentPageShell,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import { formatDateTimeJa } from '@/lib/cms/types';
import {
  isKnownMediaFolder,
  MEDIA_FILE_ACCEPT,
  MEDIA_FOLDER_OPTIONS,
  MEDIA_FOLDER_TABS,
  resolveMediaFolder,
  type MediaFolder,
  type MediaFolderTabValue,
} from '@/lib/media/folders';
import { MediaGrid } from './MediaGrid';
import styles from './MediaManager.module.css';

export interface MediaManagerProps {
  initialData: MediaListResult | null;
  initialError?: string | null;
}

interface MoveApiResponse {
  moved?: Array<{ fromKey: string; key: string; url: string }>;
  skipped?: string[];
  error?: string;
}

/**
 * Cloudflare R2 バケットの画像をフォトグリッド形式で一覧表示し、
 * プレフィックス切替・検索・複数選択（PC ホバーチェックボックス／右クリック／モバイル長押し）・
 * 下部フローティングツールバーでの一括削除・保存先移動・URL コピー・アップロードを行うメディア管理コンポーネント。
 *
 * @param props サーバー側で初期取得したオブジェクト一覧および初期エラー
 * @returns メディアライブラリ管理 UI の JSX 要素
 */
export function MediaManager({ initialData, initialError }: MediaManagerProps) {
  const [items, setItems] = useState<MediaObject[]>(initialData?.items ?? []);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialData?.nextCursor ?? null,
  );
  const [isTruncated, setIsTruncated] = useState<boolean>(
    initialData?.isTruncated ?? false,
  );
  const [activeFolder, setActiveFolder] = useState<MediaFolderTabValue>('all');
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>('blog');
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  // 複数選択および一括操作用ダイアログ状態
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveTargetKeys, setMoveTargetKeys] = useState<string[]>([]);
  const [moveDestination, setMoveDestination] = useState<MediaFolder>('blog');
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteTargetKeys, setDeleteTargetKeys] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // 単一画像の詳細プレビューダイアログ
  const [inspectedItem, setInspectedItem] = useState<MediaObject | null>(null);

  const reduce = useReducedMotion() ?? false;
  const { toast } = useToastStack();

  // Escape キーで選択状態を解除する（ダイアログ表示中はダイアログ側を優先）
  useEffect(() => {
    if (
      selectedKeys.size === 0 ||
      uploadDialogOpen ||
      moveDialogOpen ||
      deleteDialogOpen ||
      inspectedItem !== null
    ) {
      return;
    }

    /**
     * Escape キー押下時に複数選択をすべて解除する。
     *
     * @param event キーボードイベント
     */
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setSelectedKeys(new Set());
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedKeys.size,
    uploadDialogOpen,
    moveDialogOpen,
    deleteDialogOpen,
    inspectedItem,
  ]);

  /**
   * `/api/media` からオブジェクト一覧を再取得または追加読み込みする。
   *
   * @param cursor ページネーション用カーソル（先頭から再取得する場合は省略）
   */
  const fetchList = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '60' });
      if (cursor) {
        params.set('cursor', cursor);
      }
      const response = await fetch(`/api/media?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = (await response.json().catch(() => null)) as
        | (MediaListResult & { error?: string })
        | null;

      if (!response.ok || !data || !Array.isArray(data.items)) {
        setError(data?.error ?? 'メディア一覧の取得に失敗しました。');
        return;
      }

      setItems((prev) => (cursor ? [...prev, ...data.items] : data.items));
      setNextCursor(data.nextCursor);
      setIsTruncated(data.isTruncated);
      if (!cursor) {
        setSelectedKeys(new Set());
      }
    } catch {
      setError('メディア API への接続に失敗しました。');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * `FileDropzone` からのファイルを `/api/media` へアップロードし、一覧の先頭に追加する。
   *
   * @param item アップロードアイテム
   * @param options 進捗ハンドラ・中断シグナル
   */
  async function handleUpload(
    item: FileDropzoneItem,
    options: { onProgress: (percent: number) => void; signal: AbortSignal },
  ) {
    if (!item.file) {
      throw new Error('ファイルが見つかりません。');
    }

    options.onProgress(20);
    const formData = new FormData();
    formData.append('file', item.file);
    formData.append('folder', uploadFolder);

    const response = await fetch('/api/media', {
      method: 'POST',
      body: formData,
      signal: options.signal,
    });

    const data = (await response.json().catch(() => null)) as
      | (MediaUploadResult & { error?: string })
      | null;

    if (!response.ok || !data?.url) {
      throw new Error(data?.error ?? 'アップロードに失敗しました。');
    }

    options.onProgress(100);
    setItems((prev) => [
      {
        key: data.key,
        url: data.url,
        size: data.size,
        lastModified: new Date().toISOString(),
      },
      ...prev.filter((existing) => existing.key !== data.key),
    ]);
    toast({
      type: 'success',
      title: '画像をアップロードしました',
      description: data.key,
    });
  }

  /**
   * 対象画像の公開 URL をクリップボードへコピーしてトースト通知を表示する。
   *
   * @param item コピー対象のメディアオブジェクト
   */
  async function handleCopyUrl(item: MediaObject) {
    try {
      await navigator.clipboard.writeText(item.url);
      toast({
        type: 'success',
        title: '画像 URL をコピーしました',
        description: item.key,
      });
    } catch {
      toast({
        type: 'error',
        title: 'クリップボードへのコピーに失敗しました',
      });
    }
  }

  /**
   * 指定キーの選択状態を切り替える。
   *
   * @param key 選択を切り替えるオブジェクトキー
   */
  function handleToggleSelect(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  /**
   * 保存先移動ダイアログを開く。
   *
   * @param keys 移動対象のオブジェクトキー配列
   */
  function openMoveDialog(keys: string[]) {
    if (keys.length === 0) {
      return;
    }
    const firstFolder = resolveMediaFolder(keys[0]);
    const defaultDest: MediaFolder =
      firstFolder !== 'other' && firstFolder !== 'blog' ? 'blog' : 'diary';
    setMoveTargetKeys(keys);
    setMoveDestination(
      isKnownMediaFolder(activeFolder) && activeFolder !== firstFolder
        ? activeFolder
        : defaultDest,
    );
    setMoveError(null);
    setMoveDialogOpen(true);
  }

  /**
   * 一括または単一の削除確認ダイアログを開く。
   *
   * @param keys 削除対象のオブジェクトキー配列
   */
  function openDeleteDialog(keys: string[]) {
    if (keys.length === 0) {
      return;
    }
    setDeleteTargetKeys(keys);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  }

  /**
   * 指定キー群の保存先プレフィックスを `/api/media` (`PATCH`) 経由で移動する。
   */
  async function handleConfirmMove() {
    if (moveTargetKeys.length === 0) {
      return;
    }
    setMoving(true);
    setMoveError(null);

    try {
      const response = await fetch('/api/media', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keys: moveTargetKeys,
          targetFolder: moveDestination,
        }),
      });
      const data = (await response.json().catch(() => null)) as MoveApiResponse | null;

      if (!response.ok || !data) {
        setMoveError(data?.error ?? '保存先の移動に失敗しました。');
        return;
      }

      const movedMap = new Map(
        (data.moved ?? []).map((entry) => [entry.fromKey, entry]),
      );

      if (movedMap.size > 0) {
        setItems((prev) =>
          prev.map((item) => {
            const updated = movedMap.get(item.key);
            if (!updated) {
              return item;
            }
            return {
              ...item,
              key: updated.key,
              url: updated.url,
            };
          }),
        );
        setInspectedItem((prev) => {
          if (!prev) return null;
          const updated = movedMap.get(prev.key);
          return updated ? { ...prev, key: updated.key, url: updated.url } : prev;
        });
      }

      setSelectedKeys((prev) => {
        const next = new Set(prev);
        for (const key of moveTargetKeys) {
          next.delete(key);
        }
        return next;
      });
      setMoveDialogOpen(false);

      const movedCount = movedMap.size;
      const skippedCount = data.skipped?.length ?? 0;
      toast({
        type: 'success',
        title:
          movedCount > 0
            ? `${movedCount} 件の画像を ${moveDestination}/ へ移動しました`
            : '移動対象の画像はすでに指定フォルダにあります',
        description:
          movedCount > 0 && skippedCount > 0
            ? `${skippedCount} 件はすでに ${moveDestination}/ にあったためスキップしました`
            : undefined,
      });
    } catch {
      setMoveError('メディア API への接続に失敗しました。');
    } finally {
      setMoving(false);
    }
  }

  /**
   * 指定キー群の画像を `/api/media` (`DELETE`) 経由で一括削除する。
   */
  async function handleConfirmDelete() {
    if (deleteTargetKeys.length === 0) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch('/api/media', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: deleteTargetKeys }),
      });
      const data = (await response.json().catch(() => null)) as {
        deleted?: boolean;
        keys?: string[];
        error?: string;
      } | null;

      if (!response.ok || !data?.deleted) {
        setDeleteError(data?.error ?? '画像の削除に失敗しました。');
        return;
      }

      const deletedSet = new Set(data.keys ?? deleteTargetKeys);
      setItems((prev) => prev.filter((item) => !deletedSet.has(item.key)));
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        for (const key of deletedSet) {
          next.delete(key);
        }
        return next;
      });
      setInspectedItem((prev) => (prev && deletedSet.has(prev.key) ? null : prev));
      setDeleteDialogOpen(false);
      toast({
        type: 'success',
        title: `${deletedSet.size} 件の画像を削除しました`,
      });
    } catch {
      setDeleteError('メディア API への接続に失敗しました。');
    } finally {
      setDeleting(false);
    }
  }

  /**
   * アップロードダイアログを開く（現在表示中の標準フォルダタブがあれば保存先へ自動選択する）。
   */
  function openUploadDialog() {
    if (isKnownMediaFolder(activeFolder)) {
      setUploadFolder(activeFolder);
    }
    setUploadDialogOpen(true);
  }

  const normalizedQuery = query.trim().toLowerCase();

  const queryMatchedItems = useMemo(() => {
    if (!normalizedQuery) {
      return items;
    }
    return items.filter(
      (item) =>
        item.key.toLowerCase().includes(normalizedQuery) ||
        item.url.toLowerCase().includes(normalizedQuery),
    );
  }, [items, normalizedQuery]);

  // 8 種のプレフィックス切替タブ一覧（すべて・blog・diary・works・girls・gadgets・about・その他）
  const tabs: ContentTabItem[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of queryMatchedItems) {
      const folder = resolveMediaFolder(item.key);
      counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }

    return MEDIA_FOLDER_TABS.map((tab) => ({
      value: tab.value,
      label: tab.label,
      count:
        tab.value === 'all'
          ? queryMatchedItems.length
          : (counts.get(tab.value) ?? 0),
    }));
  }, [queryMatchedItems]);

  const filteredItems = useMemo(() => {
    if (activeFolder === 'all') {
      return queryMatchedItems;
    }
    return queryMatchedItems.filter(
      (item) => resolveMediaFolder(item.key) === activeFolder,
    );
  }, [queryMatchedItems, activeFolder]);

  const existingKeys = useMemo(() => new Set(items.map((item) => item.key)), [items]);
  const activeSelectedKeys = useMemo(() => {
    const result = new Set<string>();
    for (const key of selectedKeys) {
      if (existingKeys.has(key)) {
        result.add(key);
      }
    }
    return result;
  }, [selectedKeys, existingKeys]);

  const selectionBarTransition = reduce
    ? { duration: 0 }
    : {
        opacity: {
          duration: motionTokens.duration.fast,
          ease: [...motionTokens.ease.enter],
        },
        y: motionTokens.spring.snappy,
      };

  const floatingSelectionBar = (
    <div className={styles.floatingBarAnchor}>
      <AnimatePresence initial={false}>
        {activeSelectedKeys.size > 0 ? (
          <motion.div
            key="media-selection-bar"
            className={styles.selectionBar}
            role="region"
            aria-label="選択中のメディア一括操作"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={selectionBarTransition}
          >
            <div className={styles.selectionSummary}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="選択をすべて解除"
                onClick={() => setSelectedKeys(new Set())}
              >
                <Xmark size={15} aria-hidden="true" />
              </Button>
              <span className={styles.selectionCount}>
                {activeSelectedKeys.size} 件選択中
              </span>
            </div>

            <div className={styles.selectionActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => openMoveDialog(Array.from(activeSelectedKeys))}
              >
                <span className="inline-flex items-center gap-1.5">
                  <FolderMove size={14} aria-hidden="true" />
                  <span>保存先を移動</span>
                </span>
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => openDeleteDialog(Array.from(activeSelectedKeys))}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Trash size={14} aria-hidden="true" />
                  <span>まとめて削除</span>
                </span>
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      <ContentPageShell
        title="Media"
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="ファイル名・キーで検索..."
        searchAriaLabel="メディアを検索"
        secondaryAction={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="一覧を再読み込み"
            loading={loading}
            onClick={() => void fetchList()}
          >
            <Refresh size={15} aria-hidden="true" />
          </Button>
        }
        primaryAction={{
          label: '画像をアップロード',
          icon: <Upload size={15} aria-hidden="true" />,
          onClick: openUploadDialog,
        }}
        tabs={tabs}
        activeTab={activeFolder}
        onTabChange={(nextTab) => setActiveFolder(nextTab as MediaFolderTabValue)}
        tabsAriaLabel="メディアプレフィックスタブ"
        alert={
          error ? (
            <Alert tone="danger" title="Cloudflare R2 接続エラー">
              {error}
            </Alert>
          ) : null
        }
        floatingOverlay={floatingSelectionBar}
      >
        {filteredItems.length === 0 ? (
          <EmptyState
            title="表示できる画像がありません"
            description={
              query || activeFolder !== 'all'
                ? '検索キーワードや選択中のプレフィックスタブを変更してお試しください。'
                : '右上のアップロードボタンから最初の画像をアップロードできます。'
            }
            icon={<Gallery size={24} aria-hidden="true" />}
            action={
              items.length === 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openUploadDialog}
                >
                  <Upload size={15} aria-hidden="true" />
                  <span>画像をアップロード</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div
            className={`${styles.gridSection} ${
              activeSelectedKeys.size > 0 ? styles.gridSectionWithBar : ''
            }`}
          >
            <MediaGrid
              items={filteredItems}
              mode="manage"
              selectedKeys={activeSelectedKeys}
              onToggleSelect={handleToggleSelect}
              onCopyUrl={handleCopyUrl}
              onInspect={setInspectedItem}
              ariaLabel="メディアファイル一覧"
            />

            {isTruncated && nextCursor ? (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={loading}
                  onClick={() => void fetchList(nextCursor)}
                >
                  さらに読み込む
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </ContentPageShell>

      {/* 画像アップロードダイアログ */}
      <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
        <DialogContent
          title="画像をアップロード"
          description="アップロードした画像は Cloudflare R2 に保存され、カスタムドメイン URL で配信されます。"
        >
          <div className="mt-4 flex flex-col gap-4">
            <Select
              label="保存先フォルダ"
              value={uploadFolder}
              onValueChange={(next) => {
                if (isKnownMediaFolder(next)) {
                  setUploadFolder(next);
                }
              }}
              options={MEDIA_FOLDER_OPTIONS}
            />

            <FileDropzone
              accept={MEDIA_FILE_ACCEPT}
              multiple
              maxFiles={10}
              maxSize={10 * 1024 * 1024}
              label="画像ファイルをドラッグ＆ドロップ、またはクリックして選択"
              description="JPEG / PNG / WebP / GIF / AVIF に対応（1ファイル最大 10MB）"
              note={`現在の保存先: ${uploadFolder}/YYYY/MM/`}
              dropLabel="ここにドロップして R2 へアップロード"
              compactAt={3}
              onUpload={handleUpload}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* 保存先フォルダ移動ダイアログ */}
      <Dialog open={moveDialogOpen} onOpenChange={setMoveDialogOpen}>
        <DialogContent
          title="保存先を移動"
          description={`選択した ${moveTargetKeys.length} 件の画像を別のプレフィックスへ移動します。移動すると公開 URL も変更されます。`}
        >
          <div className="mt-4 flex flex-col gap-4">
            {moveError ? (
              <Alert tone="danger" title="移動エラー">
                {moveError}
              </Alert>
            ) : null}

            <Select
              label="移動先プレフィックス"
              value={moveDestination}
              onValueChange={(next) => {
                if (isKnownMediaFolder(next)) {
                  setMoveDestination(next);
                }
              }}
              options={MEDIA_FOLDER_OPTIONS}
            />

            <div className={styles.dialogFooter}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={moving}
                onClick={() => setMoveDialogOpen(false)}
              >
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={moving}
                onClick={() => void handleConfirmMove()}
              >
                {moveDestination}/ へ移動
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 一括・単一削除確認ダイアログ */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent
          title={`${deleteTargetKeys.length} 件の画像を R2 から削除しますか？`}
          description="Cloudflare R2 バケットから画像ファイルを完全に削除します。記事内で参照している場合は表示されなくなります。"
        >
          <div className="mt-4 flex flex-col gap-4">
            {deleteError ? (
              <Alert tone="danger" title="削除エラー">
                {deleteError}
              </Alert>
            ) : null}

            <div className={styles.dialogFooter}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={deleting}
                onClick={() => setDeleteDialogOpen(false)}
              >
                キャンセル
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                画像を削除
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 画像詳細プレビューダイアログ */}
      <Dialog
        open={inspectedItem !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setInspectedItem(null);
          }
        }}
      >
        <DialogContent
          className={styles.detailDialog}
          title={inspectedItem?.key.split('/').pop() ?? '画像の詳細'}
          description="画像のプレビューと保存先・サイズ情報を確認できます。"
        >
          {inspectedItem ? (
            <div className="mt-4 flex flex-col gap-4">
              <div className={styles.detailPreviewFrame}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={inspectedItem.url}
                  alt={inspectedItem.key}
                  className={styles.detailPreviewImg}
                />
              </div>

              <dl className={styles.detailMetaList}>
                <dt className={styles.detailMetaLabel}>オブジェクトキー</dt>
                <dd className={`${styles.detailMetaValue} font-mono`}>
                  {inspectedItem.key}
                </dd>
                <dt className={styles.detailMetaLabel}>サイズ</dt>
                <dd className={styles.detailMetaValue}>
                  {formatFileSize(inspectedItem.size)}
                </dd>
                <dt className={styles.detailMetaLabel}>更新日時</dt>
                <dd className={styles.detailMetaValue}>
                  {formatDateTimeJa(inspectedItem.lastModified)}
                </dd>
              </dl>

              <div className={styles.detailFooter}>
                <CopyButton
                  value={inspectedItem.url}
                  label="URLをコピー"
                  variant="outline"
                  onCopied={() =>
                    toast({
                      type: 'success',
                      title: '画像 URL をコピーしました',
                    })
                  }
                />

                <div className={styles.detailFooterGroup}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openMoveDialog([inspectedItem.key])}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <FolderMove size={14} aria-hidden="true" />
                      <span>保存先を移動</span>
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => openDeleteDialog([inspectedItem.key])}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Trash size={14} aria-hidden="true" />
                      <span>削除</span>
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
