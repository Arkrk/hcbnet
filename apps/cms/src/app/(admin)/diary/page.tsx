import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { PostListView } from '@/components/features/posts/PostListView';
import { PageHeader } from '@/components/layout/PageHeader';
import { listCategories, listPostsByType } from '@/lib/cms/queries';
import { POST_TYPE_META } from '@/lib/cms/types';

export const metadata: Metadata = {
  title: 'Diary',
};

/**
 * Diary 記事一覧・検索・フィルタ・ステータス管理ページ。
 *
 * @returns Diary 一覧ページ JSX 要素
 */
export default async function DiaryListPage() {
  const [posts, categories] = await Promise.all([
    listPostsByType('diary'),
    listCategories('diary'),
  ]);
  const meta = POST_TYPE_META.diary;

  return (
    <>
      <PageHeader
        title={meta.label}
        description={meta.description}
        action={
          <Link href="/diary/new" className="no-underline">
            <Button type="button" variant="primary" size="md">
              <span className="inline-flex items-center gap-1.5">
                <Plus size={16} aria-hidden="true" />
                <span>{meta.newLabel}</span>
              </span>
            </Button>
          </Link>
        }
      />
      <PostListView type="diary" initialPosts={posts} categories={categories} />
    </>
  );
}
