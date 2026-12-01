import type { Metadata } from 'next';
import { AboutEditor } from '@/components/features/about/AboutEditor';
import { PageHeader } from '@/components/layout/PageHeader';
import { getPageBySlug } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'About',
};

/**
 * 固定ページ `about` の編集・ライブプレビューページ。
 *
 * @returns About 編集ページ JSX 要素
 */
export default async function AboutPage() {
  const page = await getPageBySlug('about');

  return (
    <>
      <PageHeader
        title="About"
        description="公開サイトの自己紹介ページ（/about）の内容を編集します。"
      />
      <AboutEditor initialPage={page} />
    </>
  );
}
