import { Skeleton } from '@/components/arc/skeleton/skeleton';
import headerStyles from '@/components/layout/CmsPageHeader.module.css';

/**
 * 管理画面ページ遷移時に表示される統一ローディングスケルトン。
 *
 * @returns Arc UI `Skeleton` を用いた読み込み画面 JSX 要素
 */
export default function AdminLoading() {
  return (
    <div className={headerStyles.pageFrame}>
      <div className={headerStyles.topBar}>
        <div className={headerStyles.bar}>
          <div className="w-32">
            <Skeleton label="ページヘッダーを読み込み中" lines={1} />
          </div>
        </div>
      </div>

      <div className={headerStyles.pageScroll}>
        <div className={headerStyles.pageContainer}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton label="サマリーを読み込み中" lines={2} />
            <Skeleton label="サマリーを読み込み中" lines={2} />
            <Skeleton label="サマリーを読み込み中" lines={2} />
            <Skeleton label="サマリーを読み込み中" lines={2} />
          </div>
          <Skeleton label="コンテンツを読み込み中" lines={5} />
        </div>
      </div>
    </div>
  );
}
