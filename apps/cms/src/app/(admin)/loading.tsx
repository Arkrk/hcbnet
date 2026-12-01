import { Skeleton } from '@/components/arc/skeleton/skeleton';

/**
 * 管理画面ページ遷移時に表示される統一ローディングスケルトン。
 *
 * @returns Arc UI `Skeleton` を用いた読み込み画面 JSX 要素
 */
export default function AdminLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-(--border-subtle) pb-6">
        <Skeleton label="ページヘッダーを読み込み中" lines={2} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton label="サマリーを読み込み中" lines={2} />
        <Skeleton label="サマリーを読み込み中" lines={2} />
        <Skeleton label="サマリーを読み込み中" lines={2} />
        <Skeleton label="サマリーを読み込み中" lines={2} />
      </div>
      <Skeleton label="コンテンツを読み込み中" lines={5} />
    </div>
  );
}
