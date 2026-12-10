import type { Metadata } from 'next';
import { PostForm } from '@/components/features/posts/PostForm';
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

  return <PostForm type="work" existingTags={existingTags} />;
}
