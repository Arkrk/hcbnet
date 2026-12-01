'use client';

import { useCallback, useMemo, useState } from 'react';
import type { MediaListResult, MediaObject, MediaUploadResult } from '@hcbnet/types';
import { Gallery, Refresh, Trash } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph';
import { CopyButton } from '@/components/arc/copy-button/copy-button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import {
  FileDropzone,
  formatFileSize,
  type FileDropzoneItem,
} from '@/components/arc/file-dropzone/file-dropzone';
import { SearchField } from '@/components/arc/search-field/search-field';
import { Select } from '@/components/arc/select/select';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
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

/**
 * Cloudflare R2 バケットの画像を直接一覧表示・アップロード・URLコピー・削除する
 * メディア管理コンポーネント。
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
  const [uploadFolder, setUploadFolder] = useState('uploads');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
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

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return items;
    }
    return items.filter(
      (item) =>
        item.key.toLowerCase().includes(normalized) ||
        item.url.toLowerCase().includes(normalized),
    );
  }, [items, query]);

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <Alert tone="danger" title="Cloudflare R2 接続エラー">
          {error}
        </Alert>
      ) : null}

      {/* アップロード領域 */}
      <section className="flex flex-col gap-4 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2
              className="text-(--foreground)"
              style={{ fontSize: 'var(--text-lg)', fontWeight: 500 }}
            >
              画像をアップロード
            </h2>
            <p
              className="text-(--text-secondary)"
              style={{ fontSize: 'var(--text-sm)' }}
            >
              アップロードした画像は Cloudflare R2 に保存され、カスタムドメイン URL で配信されます。
            </p>
          </div>
          <div className="w-full sm:w-64">
            <Select
              label="保存先フォルダ"
              value={uploadFolder}
              onValueChange={setUploadFolder}
              options={FOLDER_OPTIONS}
            />
          </div>
        </div>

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
      </section>

      {/* 検索・一覧ツールバー */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <SearchField
              label="ファイルキーで絞り込み"
              placeholder="uploads/2026 やファイル名を入力"
              value={query}
              onValueChange={setQuery}
            />
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="neutral">
              <span className="tabular-nums">{filteredItems.length} 件表示</span>
            </Badge>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={loading}
              onClick={() => void fetchList()}
            >
              <span className="inline-flex items-center gap-1.5">
                <Refresh size={15} aria-hidden="true" />
                <span>再読み込み</span>
              </span>
            </Button>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            title="表示できる画像がありません"
            description={
              query
                ? '検索キーワードに一致する画像が見つかりませんでした。'
                : '上のドロップゾーンから最初の画像をアップロードしてください。'
            }
            icon={<Gallery size={24} aria-hidden="true" />}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => (
              <article
                key={item.key}
                className="flex flex-col overflow-hidden rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-2"
              >
                <div className="aspect-[16/10] w-full overflow-hidden rounded-[calc(var(--radius-surface)-8px)] bg-(--surface-muted)">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.url}
                    alt={item.key}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3">
                  <div className="space-y-1">
                    <p
                      className="truncate text-(--foreground)"
                      title={item.key}
                      style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}
                    >
                      {item.key.split('/').pop() ?? item.key}
                    </p>
                    <p
                      className="truncate text-(--text-muted)"
                      title={item.key}
                      style={{ fontSize: 'var(--text-xs)' }}
                    >
                      {item.key}
                    </p>
                    <div
                      className="flex flex-wrap items-center gap-2 pt-1 tabular-nums text-(--text-secondary)"
                      style={{ fontSize: 'var(--text-xs)' }}
                    >
                      <span>{formatFileSize(item.size)}</span>
                      <span>{formatDateTimeJa(item.lastModified)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border-subtle) pt-3">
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
                    <ConfirmMorph
                      label="削除"
                      icon={<Trash size={14} aria-hidden="true" />}
                      prompt="R2 から削除しますか？"
                      confirmLabel="削除する"
                      cancelLabel="やめる"
                      pendingLabel="削除中"
                      doneLabel="削除済み"
                      errorLabel="失敗"
                      onConfirm={() => handleDelete(item.key)}
                    />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {isTruncated && nextCursor ? (
          <div className="flex justify-center pt-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={loading}
              onClick={() => void fetchList(nextCursor)}
            >
              さらに読み込む
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
