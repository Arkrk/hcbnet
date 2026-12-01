'use client';

import { useEffect, useState } from 'react';
import type { MediaListResult, MediaObject, MediaUploadResult } from '@hcbnet/types';
import { Gallery, Refresh } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import {
  FileDropzone,
  formatFileSize,
  type FileDropzoneItem,
} from '@/components/arc/file-dropzone/file-dropzone';
import { Skeleton } from '@/components/arc/skeleton/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs';

export interface MediaPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (url: string, key?: string) => void;
  folder?: string;
  title?: string;
}

/**
 * Cloudflare R2 のメディアライブラリから画像を選択、またはその場で新規アップロードして
 * カスタムドメイン公開 URL を取得するための共通ダイアログコンポーネント。
 *
 * @param props 開閉状態・選択時コールバック・保存フォルダ名・ダイアログタイトル
 * @returns メディアピッカーダイアログ JSX 要素
 */
export function MediaPickerDialog({
  open,
  onOpenChange,
  onSelect,
  folder = 'uploads',
  title = '画像を選択・アップロード',
}: MediaPickerDialogProps) {
  const [items, setItems] = useState<MediaObject[]>([]);
  const [reloadTick, setReloadTick] = useState(0);
  const [loadedTick, setLoadedTick] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('library');

  useEffect(() => {
    if (!open) {
      return;
    }

    const controller = new AbortController();
    const targetTick = reloadTick;

    fetch('/api/media?limit=48', {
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
        setItems(data.items);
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
   * `FileDropzone` から渡された画像ファイルを `/api/media` 経由で R2 へアップロードし、
   * 成功後ただちに呼び出し元へ URL を返却する。
   *
   * @param item アップロード対象アイテム
   * @param options 進捗通知コールバックおよび AbortSignal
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
    formData.append('folder', folder);

    const response = await fetch('/api/media', {
      method: 'POST',
      body: formData,
      signal: options.signal,
    });

    const data = (await response.json().catch(() => null)) as
      | (MediaUploadResult & { error?: string })
      | null;

    if (!response.ok || !data?.url) {
      throw new Error(data?.error ?? '画像のアップロードに失敗しました。');
    }

    options.onProgress(100);
    onSelect(data.url, data.key);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={title}
        description="Cloudflare R2 に保存された画像を選ぶか、新しい画像をアップロードできます。"
      >
        <div className="mt-4 flex flex-col gap-4">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList aria-label="画像取得方法">
              <TabsTrigger value="library">ライブラリから選択</TabsTrigger>
              <TabsTrigger value="upload">新規アップロード</TabsTrigger>
            </TabsList>

            <TabsContent value="library">
              <div className="mt-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className="text-(--text-secondary)"
                    style={{ fontSize: 'var(--text-xs)' }}
                  >
                    クリックすると画像 URL を設定します
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setReloadTick((prev) => prev + 1)}
                    loading={loading}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Refresh size={14} aria-hidden="true" />
                      <span>更新</span>
                    </span>
                  </Button>
                </div>

                {error ? (
                  <Alert tone="danger" title="読み込みエラー">
                    {error}
                  </Alert>
                ) : null}

                {loading && items.length === 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Skeleton label="画像を読み込み中" lines={2} />
                    <Skeleton label="画像を読み込み中" lines={2} />
                    <Skeleton label="画像を読み込み中" lines={2} />
                  </div>
                ) : items.length === 0 ? (
                  <EmptyState
                    title="保存済みの画像がありません"
                    description="「新規アップロード」タブから画像をアップロードしてください。"
                    icon={<Gallery size={22} aria-hidden="true" />}
                    action={
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveTab('upload')}
                      >
                        アップロードへ移動
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid max-h-[360px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
                    {items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          onSelect(item.url, item.key);
                          onOpenChange(false);
                        }}
                        className="group flex flex-col overflow-hidden rounded-[var(--radius-control)] border border-(--border) bg-(--surface) text-left transition-colors hover:border-(--border-strong)"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-(--surface-muted)">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.url}
                            alt={item.key}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex flex-col gap-0.5 p-2">
                          <span
                            className="truncate text-(--foreground)"
                            style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}
                          >
                            {item.key.split('/').pop() ?? item.key}
                          </span>
                          <span
                            className="tabular-nums text-(--text-muted)"
                            style={{ fontSize: 'var(--text-xs)' }}
                          >
                            {formatFileSize(item.size)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="upload">
              <div className="mt-4">
                <FileDropzone
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  multiple={false}
                  maxFiles={1}
                  maxSize={10 * 1024 * 1024}
                  label="画像をドラッグ＆ドロップ、またはクリックして選択"
                  description="JPEG / PNG / WebP / GIF / AVIF（最大 10MB）"
                  note={`保存先プレフィックス: ${folder}/`}
                  dropLabel="ここにドロップしてアップロード"
                  onUpload={handleUpload}
                />
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
