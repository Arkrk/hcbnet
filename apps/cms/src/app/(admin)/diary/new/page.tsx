import type { Metadata } from 'next';
import { PostForm } from '@/components/features/posts/PostForm';
import { listCategories } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Diary を作成',
};

/**
 * Diary 記事の新規作成ページ。
 *
 * @returns Diary 新規作成ページ JSX 要素
 */
export default async function NewDiaryPage() {
  const categories = await listCategories('diary');

  return <PostForm type="diary" categories={categories} />;
}
