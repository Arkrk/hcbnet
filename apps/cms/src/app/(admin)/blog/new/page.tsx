import type { Metadata } from 'next';
import { PostForm } from '@/components/features/posts/PostForm';
import { listCategories } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Blog 記事を作成',
};

/**
 * Blog 記事の新規作成ページ。
 *
 * @returns Blog 新規作成ページ JSX 要素
 */
export default async function NewBlogPage() {
  const categories = await listCategories('blog');

  return <PostForm type="blog" categories={categories} />;
}
