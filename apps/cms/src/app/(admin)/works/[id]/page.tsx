import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PostForm } from '@/components/features/posts/PostForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { getPostById, listAllTags } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Works 制作物を編集',
};

/**
 * 既存の Works（制作実績）を編集するページ。
 *
 * @param props 動的ルートパラメータ `id`
 * @returns Works 編集ページ JSX 要素
 */
export default async function EditWorkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [post, existingTags] = await Promise.all([
    getPostById(id, 'work'),
    listAllTags(),
  ]);

  if (!post) {
    notFound();
  }

  return (
    <>
      <PageHeader
        title="Works 制作物を編集"
        description={`「${post.title}」の使用技術・URL・解説記事・公開ステータスを編集します。`}
      />
      <PostForm type="work" initialPost={post} existingTags={existingTags} />
    </>
  );
}
