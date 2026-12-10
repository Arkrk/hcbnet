import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PostForm } from '@/components/features/posts/PostForm';
import { getPostById, listCategories } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Blog 記事を編集',
};

/**
 * 既存の Blog 記事を編集するページ。
 *
 * @param props 動的ルートパラメータ `id`
 * @returns Blog 編集ページ JSX 要素
 */
export default async function EditBlogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [post, categories] = await Promise.all([
    getPostById(id, 'blog'),
    listCategories('blog'),
  ]);

  if (!post) {
    notFound();
  }

  return <PostForm type="blog" initialPost={post} categories={categories} />;
}
