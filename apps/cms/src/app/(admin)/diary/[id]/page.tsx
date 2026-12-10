import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PostForm } from '@/components/features/posts/PostForm';
import { getPostById, listCategories } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Diary を編集',
};

/**
 * 既存の Diary 記事を編集するページ。
 *
 * @param props 動的ルートパラメータ `id`
 * @returns Diary 編集ページ JSX 要素
 */
export default async function EditDiaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [post, categories] = await Promise.all([
    getPostById(id, 'diary'),
    listCategories('diary'),
  ]);

  if (!post) {
    notFound();
  }

  return <PostForm type="diary" initialPost={post} categories={categories} />;
}
