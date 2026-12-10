import type { Metadata } from 'next';
import { PostListView } from '@/components/features/posts/PostListView';
import { listCategories, listPostsByType } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Diary',
};

/**
 * Diary 記事一覧・検索・カテゴリタブ・ステータス管理ページ。
 *
 * @returns Diary 一覧ページ JSX 要素
 */
export default async function DiaryListPage() {
  const [posts, categories] = await Promise.all([
    listPostsByType('diary'),
    listCategories('diary'),
  ]);

  return (
    <PostListView type="diary" initialPosts={posts} categories={categories} />
  );
}
