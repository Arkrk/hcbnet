import type { Metadata } from 'next';
import { GadgetsManager } from '@/components/features/gallery/GadgetsManager';
import { listCategories, listGadgets } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Gadgets',
};

/**
 * Gadgets（愛用ガジェット紹介）管理ページ。
 *
 * @returns Gadgets 管理ページ JSX 要素
 */
export default async function GadgetsPage() {
  const [items, categories] = await Promise.all([
    listGadgets(),
    listCategories('gadget'),
  ]);

  return (
    <GadgetsManager initialItems={items} initialCategories={categories} />
  );
}
