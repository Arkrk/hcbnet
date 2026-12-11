import type { Metadata } from 'next';
import { PostListView } from '@/components/features/posts/PostListView';
import { listCategories, listPostsByType } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Works',
};

/**
 * Works（制作実績）一覧・検索・カテゴリタブ・ステータス管理ページ。
 *
 * @returns Works 一覧ページ JSX 要素
 */
export default async function WorksListPage() {
  const [posts, categories] = await Promise.all([
    listPostsByType('work'),
    listCategories('work'),
  ]);

  return (
    <PostListView type="work" initialPosts={posts} categories={categories} />
  );
}
