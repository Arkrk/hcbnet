import type { Metadata } from 'next';
import { PostListView } from '@/components/features/posts/PostListView';
import { listCategories, listPostsByType } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Blog',
};

/**
 * Blog 記事一覧・検索・カテゴリタブ・ステータス管理ページ。
 *
 * @returns Blog 一覧ページ JSX 要素
 */
export default async function BlogListPage() {
  const [posts, categories] = await Promise.all([
    listPostsByType('blog'),
    listCategories('blog'),
  ]);

  return <PostListView type="blog" initialPosts={posts} categories={categories} />;
}
