import type { Metadata } from 'next';
import { GirlsManager } from '@/components/features/gallery/GirlsManager';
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

  return <GirlsManager initialItems={items} />;
}
