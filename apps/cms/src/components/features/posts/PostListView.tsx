'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import type { Category, PostType, PostWithRelations } from '@hcbnet/types';
import { DocumentText, Edit2, Heart, Plus, Trash } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { SearchField } from '@/components/arc/search-field/search-field';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { Select } from '@/components/arc/select/select';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { deletePostAction, togglePostStatusAction } from '@/lib/cms/actions';
import { formatDateTimeJa, POST_TYPE_META } from '@/lib/cms/types';

export interface PostListViewProps {
  type: PostType;
  initialPosts: PostWithRelations[];
  categories?: Category[];
}

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'すべて' },
  { value: 'published', label: '公開済み' },
  { value: 'draft', label: '下書き' },
];

/**
 * Blog / Diary / Works 共通の投稿一覧・検索・フィルタ・公開切替・削除ビュー。
 *
 * @param props 投稿種別・初期投稿一覧・カテゴリ一覧（Blog/Diary のみ）
 * @returns 投稿一覧ビュー JSX 要素
 */
export function PostListView({
  type,
  initialPosts,
  categories = [],
}: PostListViewProps) {
  const [posts, setPosts] = useState<PostWithRelations[]>(initialPosts);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const { toast } = useToastStack();

  const meta = POST_TYPE_META[type];

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((post) => {
      if (statusFilter !== 'all' && post.status !== statusFilter) {
        return false;
      }
      if (
        type !== 'work' &&
        categoryFilter !== 'all' &&
        post.category_id !== categoryFilter
      ) {
        return false;
      }
      if (!q) {
        return true;
      }
      const inTitle = post.title.toLowerCase().includes(q);
      const inSlug = post.slug.toLowerCase().includes(q);
      const inTags = post.tags.some((t) => t.name.toLowerCase().includes(q));
      const inCategory = post.category?.name.toLowerCase().includes(q) ?? false;
      return inTitle || inSlug || inTags || inCategory;
    });
  }, [posts, search, statusFilter, categoryFilter, type]);

  /**
   * 投稿の公開・下書きステータスを即座に切り替える。
   *
   * @param post 対象投稿レコード
   */
  function handleToggleStatus(post: PostWithRelations) {
    const nextStatus = post.status === 'published' ? 'draft' : 'published';
    setError(null);
    setTogglingId(post.id);

    startTransition(async () => {
      const result = await togglePostStatusAction(post.id, type, nextStatus);
      setTogglingId(null);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id
            ? {
                ...item,
                status: result.data.status,
                published_at: result.data.published_at,
                updated_at: result.data.updated_at,
              }
            : item,
        ),
      );
      toast({
        type: 'success',
        title:
          nextStatus === 'published'
            ? `「${post.title}」を公開にしました`
            : `「${post.title}」を下書きに戻しました`,
      });
    });
  }

  /**
   * 投稿を削除し、一覧から取り除く。
   *
   * @param post 削除対象投稿
   */
  async function handleDelete(post: PostWithRelations) {
    setError(null);
    const result = await deletePostAction(post.id, type);
    if (!result.ok) {
      setError(result.error);
      throw new Error(result.error);
    }
    setPosts((prev) => prev.filter((item) => item.id !== post.id));
    toast({
      type: 'success',
      title: `「${post.title}」を削除しました`,
    });
  }

  const categoryOptions = [
    { value: 'all', label: 'すべてのカテゴリ' },
    ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
  ];

  return (
    <div className="flex flex-col gap-5">
      {error ? (
        <Alert tone="danger" title="操作エラー" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {/* 検索・フィルタバー */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 sm:max-w-sm">
            <SearchField
              label="タイトル・スラッグで検索"
              placeholder="キーワードを入力"
              value={search}
              onValueChange={setSearch}
            />
          </div>

          {type !== 'work' && categories.length > 0 ? (
            <div className="w-full sm:w-52">
              <Select
                label="カテゴリ"
                value={categoryFilter}
                onValueChange={setCategoryFilter}
                options={categoryOptions}
              />
            </div>
          ) : null}
        </div>

        <SegmentedControl
          label="ステータス絞り込み"
          options={STATUS_FILTER_OPTIONS}
          value={statusFilter}
          onValueChange={(next) =>
            setStatusFilter(next as 'all' | 'published' | 'draft')
          }
        />
      </div>

      {/* 一覧または空状態 */}
      {filteredPosts.length === 0 ? (
        <EmptyState
          title={
            posts.length === 0
              ? `${meta.label} の投稿はまだありません`
              : '条件に一致する投稿がありません'
          }
          description={
            posts.length === 0
              ? '最初の記事を作成して公開準備を始めましょう。'
              : '検索条件やステータスフィルタを変更してお試しください。'
          }
          icon={<DocumentText size={24} aria-hidden="true" />}
          action={
            posts.length === 0 ? (
              <Link href={`${meta.basePath}/new`} className="no-underline">
                <Button type="button" variant="secondary" size="sm">
                  <span className="inline-flex items-center gap-1.5">
                    <Plus size={15} aria-hidden="true" />
                    <span>{meta.newLabel}</span>
                  </span>
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-surface)] border border-(--border) bg-(--surface)">
          <ul className="divide-y divide-(--border-subtle)">
            {filteredPosts.map((post) => {
              const isPublished = post.status === 'published';
              return (
                <li
                  key={post.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {post.cover_image_url ? (
                      <div className="hidden h-14 w-24 shrink-0 overflow-hidden rounded-[10px] border border-(--border-subtle) bg-(--surface-muted) sm:block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={post.cover_image_url}
                          alt={post.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : null}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={isPublished ? 'success' : 'neutral'} dot>
                          {isPublished ? '公開' : '下書き'}
                        </Badge>
                        {post.category ? (
                          <Badge tone="info" outline>
                            {post.category.name}
                          </Badge>
                        ) : null}
                        {post.tags.slice(0, 4).map((tag) => (
                          <Badge key={tag.id} tone="neutral" outline>
                            {tag.name}
                          </Badge>
                        ))}
                      </div>

                      <Link
                        href={`${meta.basePath}/${post.id}`}
                        className="block truncate text-(--foreground) no-underline hover:text-(--accent)"
                        style={{ fontSize: 'var(--text-base)', fontWeight: 500 }}
                      >
                        {post.title}
                      </Link>

                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-(--text-muted)"
                        style={{ fontSize: 'var(--text-xs)' }}
                      >
                        <span className="font-mono">/{post.slug}</span>
                        <span className="tabular-nums">
                          更新: {formatDateTimeJa(post.updated_at)}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Heart size={12} aria-hidden="true" />
                          <span>{post.likes_count}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      loading={togglingId === post.id}
                      onClick={() => handleToggleStatus(post)}
                    >
                      {isPublished ? '下書きに戻す' : '公開する'}
                    </Button>
                    <Link
                      href={`${meta.basePath}/${post.id}`}
                      className="no-underline"
                    >
                      <Button type="button" variant="secondary" size="sm">
                        <span className="inline-flex items-center gap-1.5">
                          <Edit2 size={14} aria-hidden="true" />
                          <span>編集</span>
                        </span>
                      </Button>
                    </Link>
                    <ConfirmMorph
                      label="削除"
                      icon={<Trash size={14} aria-hidden="true" />}
                      prompt="削除しますか？"
                      confirmLabel="削除"
                      cancelLabel="やめる"
                      pendingLabel="削除中"
                      doneLabel="削除済み"
                      errorLabel="失敗"
                      onConfirm={() => handleDelete(post)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
