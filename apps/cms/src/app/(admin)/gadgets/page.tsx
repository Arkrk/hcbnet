import type { Metadata } from 'next';
import { GadgetsManager } from '@/components/features/gallery/GadgetsManager';
import { PageHeader } from '@/components/layout/PageHeader';
import { listGadgets } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Gadgets',
};

/**
 * Gadgets（愛用ガジェット紹介）管理ページ。
 *
 * @returns Gadgets 管理ページ JSX 要素
 */
export default async function GadgetsPage() {
  const items = await listGadgets();

  return (
    <>
      <PageHeader
        title="Gadgets"
        description="愛用ガジェットの写真・カテゴリ・製品リンク・紹介文・表示順を管理します。"
      />
      <GadgetsManager initialItems={items} />
    </>
  );
}
