import type { Metadata } from 'next';
import type { MediaListResult } from '@hcbnet/types';
import { MediaManager } from '@/components/features/media/MediaManager';
import { PageHeader } from '@/components/layout/PageHeader';
import { listR2Objects } from '@/lib/r2/client';

export const metadata: Metadata = {
  title: 'Media',
};

/**
 * Cloudflare R2 の画像ライブラリ管理ページ。
 * サーバー側で初回オブジェクト一覧を取得し、未設定・接続失敗時はエラーメッセージを画面へ渡す。
 *
 * @returns Media 管理ページ JSX 要素
 */
export default async function MediaPage() {
  let initialData: MediaListResult | null = null;
  let initialError: string | null = null;

  try {
    initialData = await listR2Objects({ maxKeys: 48 });
  } catch (error) {
    initialError =
      error instanceof Error
        ? error.message
        : 'Cloudflare R2 から画像一覧を取得できませんでした。';
  }

  return (
    <>
      <PageHeader
        title="Media"
        description="Cloudflare R2 バケットの画像を直接アップロード・一覧管理し、カスタムドメイン URL をコピーできます。"
      />
      <MediaManager initialData={initialData} initialError={initialError} />
    </>
  );
}
