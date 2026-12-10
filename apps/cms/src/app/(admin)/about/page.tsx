import type { Metadata } from 'next';
import { AboutEditor } from '@/components/features/about/AboutEditor';
import { getPageBySlug } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'About',
};

/**
 * 固定ページ `about` の編集ページ。
 *
 * @returns About 編集ページ JSX 要素
 */
export default async function AboutPage() {
  const page = await getPageBySlug('about');

  return <AboutEditor initialPage={page} />;
}
