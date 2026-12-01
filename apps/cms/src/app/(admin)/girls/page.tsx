import type { Metadata } from 'next';
import { GirlsManager } from '@/components/features/gallery/GirlsManager';
import { PageHeader } from '@/components/layout/PageHeader';
import { listAnimeGirls } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Girls',
};

/**
 * Girls（アニメクール別キャラクター紹介）管理ページ。
 *
 * @returns Girls 管理ページ JSX 要素
 */
export default async function GirlsPage() {
  const items = await listAnimeGirls();

  return (
    <>
      <PageHeader
        title="Girls"
        description="アニメクールごとのお気に入りキャラクター（1クール最大4人）と表示順を管理します。"
      />
      <GirlsManager initialItems={items} />
    </>
  );
}
