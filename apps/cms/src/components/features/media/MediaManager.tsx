'use client';

import { useCallback, useMemo, useState } from 'react';
import type {
  MediaListResult,
  MediaObject,
  MediaUploadResult,
} from '@hcbnet/types';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Gallery, Refresh, Upload } from 'reicon-react';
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
import { Select } from '@/components/arc/select/select';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  ContentPageShell,
  contentPageShellStyles,
  createListRowMotion,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import { DeleteConfirmButton } from '@/components/layout/DeleteConfirmButton';
import { formatDateTimeJa } from '@/lib/cms/types';

export interface MediaManagerProps {
  initialData: MediaListResult | null;
  initialError?: string | null;
}

const FOLDER_OPTIONS = [
  { value: 'uploads', label: 'uploads（一般・記事）' },
  { value: 'covers', label: 'covers（アイキャッチ）' },
  { value: 'girls', label: 'girls（Girls ギャラリー）' },
  { value: 'gadgets', label: 'gadgets（Gadgets ギャラリー）' },
];

const FOLDER_TAB_META = [
  { value: 'uploads', label: 'uploads' },
  { value: 'covers', label: 'covers' },
  { value: 'girls', label: 'girls' },
  { value: 'gadgets', label: 'gadgets' },
];

/**
 * オブジェクトキーの先頭プレフィックスから所属フォルダ名を抽出する。
 *
 * @param key Cloudflare R2 のオブジェクトキー
 * @returns フォルダ識別子（既知フォルダ外の場合は `'other'`）
 */
function resolveMediaFolder(key: string): string {
  const prefix = key.split('/')[0] ?? '';
  if (FOLDER_TAB_META.some((folder) => folder.value === prefix)) {
    return prefix;
  }
  return 'other';
}

/**
 * Cloudflare R2 バケットの画像を直接一覧表示・フォルダタブ切替・検索・アップロード・
 * URL コピー・削除するメディア管理コンポーネント。
 * 全ページ共通のスリムヘッダーとフラットなディバイダ行リストで構成する。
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
  const [activeFolder, setActiveFolder] = useState<string>('all');
  const [uploadFolder, setUploadFolder] = useState('uploads');
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const reduce = useReducedMotion() ?? false;
  const { toast } = useToastStack();

  /**
   * `/api/media` からオブジェクト一覧を再取得または追加読み込みする。
   *
   * @param cursor ページネーション用カーソル（先頭から再取得する場合は省略）
   */
  const fetchList = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '48' });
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
   * 指定キーのオブジェクトを Cloudflare R2 から削除する。
   *
   * @param key 削除対象のオブジェクトキー
   */
  async function handleDelete(key: string) {
    const response = await fetch('/api/media', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    const data = (await response.json().catch(() => null)) as
      | { deleted?: boolean; error?: string }
      | null;

    if (!response.ok || !data?.deleted) {
      throw new Error(data?.error ?? '削除に失敗しました。');
    }

    setItems((prev) => prev.filter((item) => item.key !== key));
    toast({
      type: 'success',
      title: '画像を削除しました',
      description: key,
    });
  }

  /**
   * アップロードダイアログを開く（現在表示中のフォルダタブがあれば保存先へ自動選択する）。
   */
  function openUploadDialog() {
    if (FOLDER_TAB_META.some((folder) => folder.value === activeFolder)) {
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

  // フォルダタブ一覧
  const tabs: ContentTabItem[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of queryMatchedItems) {
      const folder = resolveMediaFolder(item.key);
      counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }

    const list: ContentTabItem[] = [
      { value: 'all', label: 'すべて', count: queryMatchedItems.length },
      ...FOLDER_TAB_META.map((folder) => ({
        value: folder.value,
        label: folder.label,
        count: counts.get(folder.value) ?? 0,
      })),
    ];

    const otherCount = counts.get('other') ?? 0;
    if (otherCount > 0) {
      list.push({ value: 'other', label: 'その他', count: otherCount });
    }

    return list;
  }, [queryMatchedItems]);

  const resolvedFolder = tabs.some((tab) => tab.value === activeFolder)
    ? activeFolder
    : 'all';

  const filteredItems = useMemo(() => {
    if (resolvedFolder === 'all') {
      return queryMatchedItems;
    }
    return queryMatchedItems.filter(
      (item) => resolveMediaFolder(item.key) === resolvedFolder,
    );
  }, [queryMatchedItems, resolvedFolder]);

  const rowMotion = createListRowMotion(reduce);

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
        activeTab={resolvedFolder}
        onTabChange={setActiveFolder}
        tabsAriaLabel="メディアフォルダタブ"
        alert={
          error ? (
            <Alert tone="danger" title="Cloudflare R2 接続エラー">
              {error}
            </Alert>
          ) : null
        }
      >
        {filteredItems.length === 0 ? (
          <EmptyState
            title="表示できる画像がありません"
            description={
              query || resolvedFolder !== 'all'
                ? '検索キーワードや選択中のフォルダタブを変更してお試しください。'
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
          <div className="flex flex-col gap-4">
            <ul
              className={contentPageShellStyles.list}
              aria-label="メディアファイル一覧"
            >
              <AnimatePresence initial={false}>
                {filteredItems.map((item) => {
                  const fileName = item.key.split('/').pop() ?? item.key;
                  return (
                    <motion.li
                      key={item.key}
                      className={contentPageShellStyles.listRow}
                      {...rowMotion}
                    >
                      <div className={contentPageShellStyles.listRowMediaInner}>
                        <div className="h-10 w-14 shrink-0 overflow-hidden rounded-[6px] border border-(--border-subtle) bg-(--surface-muted)">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.url}
                            alt={item.key}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <p
                            className="truncate text-(--foreground)"
                            title={item.key}
                            style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}
                          >
                            {fileName}
                          </p>
                          <div className={contentPageShellStyles.rowMeta}>
                            <span className="truncate font-mono" title={item.key}>
                              {item.key}
                            </span>
                            <span>{formatFileSize(item.size)}</span>
                            <span>{formatDateTimeJa(item.lastModified)}</span>
                          </div>
                        </div>

                        <div className={contentPageShellStyles.rowActions}>
                          <CopyButton
                            value={item.url}
                            label="URLをコピー"
                            variant="outline"
                            onCopied={() =>
                              toast({
                                type: 'success',
                                title: '画像 URL をコピーしました',
                              })
                            }
                          />
                          <DeleteConfirmButton
                            confirmTitle={`「${fileName}」を R2 から削除しますか？`}
                            confirmDescription="R2 バケットから画像ファイルを完全に削除します。記事内で参照している場合は表示されなくなります。"
                            onConfirm={() => handleDelete(item.key)}
                          />
                        </div>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>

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
              onValueChange={setUploadFolder}
              options={FOLDER_OPTIONS}
            />

            <FileDropzone
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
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
    </>
  );
}
