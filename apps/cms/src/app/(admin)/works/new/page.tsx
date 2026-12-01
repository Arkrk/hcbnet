import type { Metadata } from 'next';
import { PostForm } from '@/components/features/posts/PostForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { listAllTags } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Works 制作物を追加',
};

/**
 * Works（制作実績）の新規追加ページ。
 *
 * @returns Works 新規追加ページ JSX 要素
 */
export default async function NewWorkPage() {
  const existingTags = await listAllTags();

  return (
    <>
      <PageHeader
        title="Works 制作物を追加"
        description="制作物の概要・使用技術タグ・デモ URL・リポジトリ URL・詳細解説を登録します。"
      />
      <PostForm type="work" existingTags={existingTags} />
    </>
  );
}
