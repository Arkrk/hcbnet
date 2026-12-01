import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { PostListView } from '@/components/features/posts/PostListView';
import { PageHeader } from '@/components/layout/PageHeader';
import { listCategories, listPostsByType } from '@/lib/cms/queries';
import { POST_TYPE_META } from '@/lib/cms/types';

export const metadata: Metadata = {
  title: 'Blog',
};

/**
 * Blog 記事一覧・検索・フィルタ・ステータス管理ページ。
 *
 * @returns Blog 一覧ページ JSX 要素
 */
export default async function BlogListPage() {
  const [posts, categories] = await Promise.all([
    listPostsByType('blog'),
    listCategories('blog'),
  ]);
  const meta = POST_TYPE_META.blog;

  return (
    <>
      <PageHeader
        title={meta.label}
        description={meta.description}
        action={
          <Link href="/blog/new" className="no-underline">
            <Button type="button" variant="primary" size="md">
              <span className="inline-flex items-center gap-1.5">
                <Plus size={16} aria-hidden="true" />
                <span>{meta.newLabel}</span>
              </span>
            </Button>
          </Link>
        }
      />
      <PostListView type="blog" initialPosts={posts} categories={categories} />
    </>
  );
}
