'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import type { Category, PostType, PostWithRelations } from '@hcbnet/types';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DocumentText, Edit2, Heart, Plus } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  ContentPageShell,
  contentPageShellStyles,
  createListRowMotion,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import { DeleteConfirmButton } from '@/components/layout/DeleteConfirmButton';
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
 * 検索キーワードが対象投稿のタイトル・スラッグ・タグ・カテゴリに一致するかを判定する。
 *
 * @param post 判定対象の投稿レコード
 * @param normalizedQuery 小文字化・前後空白除去済みの検索語
 * @returns 一致する場合は `true`
 */
function matchesPostQuery(
  post: PostWithRelations,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) {
    return true;
  }
  const inTitle = post.title.toLowerCase().includes(normalizedQuery);
  const inSlug = post.slug.toLowerCase().includes(normalizedQuery);
  const inTags = post.tags.some((t) =>
    t.name.toLowerCase().includes(normalizedQuery),
  );
  const inCategory =
    post.category?.name.toLowerCase().includes(normalizedQuery) ?? false;
  return inTitle || inSlug || inTags || inCategory;
}

/**
 * Blog / Diary / Works 共通の投稿一覧・検索・カテゴリタブ切替・ステータス管理・削除ビュー。
 * 記事エディタ共通のスリムヘッダー、件数ロール付きタブ、およびフラットなディバイダ行リストで構成する。
 *
 * @param props 投稿種別・初期投稿一覧・カテゴリ一覧（Blog / Diary のみ）
 * @returns 投稿一覧ビュー JSX 要素
 */
export function PostListView({
  type,
  initialPosts,
  categories = [],
}: PostListViewProps) {
  const [posts, setPosts] = useState<PostWithRelations[]>(initialPosts);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>(
    'all',
  );
  const [activeTab, setActiveTab] = useState<string>('all');
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const reduce = useReducedMotion() ?? false;
  const { toast } = useToastStack();

  const meta = POST_TYPE_META[type];
  const normalizedQuery = search.trim().toLowerCase();

  // タブ件数計算のベース（検索語および Blog/Diary のステータス条件を反映）
  const baseMatchedPosts = useMemo(
    () =>
      posts.filter((post) => {
        if (type !== 'work' && statusFilter !== 'all' && post.status !== statusFilter) {
          return false;
        }
        return matchesPostQuery(post, normalizedQuery);
      }),
    [posts, type, statusFilter, normalizedQuery],
  );

  // カテゴリタブ（Blog / Diary）またはステータスタブ（Works）を構築
  const tabs: ContentTabItem[] = useMemo(() => {
    if (type === 'work') {
      const publishedCount = baseMatchedPosts.filter(
        (post) => post.status === 'published',
      ).length;
      const draftCount = baseMatchedPosts.length - publishedCount;
      return [
        { value: 'all', label: 'すべて', count: baseMatchedPosts.length },
        { value: 'published', label: '公開済み', count: publishedCount },
        { value: 'draft', label: '下書き', count: draftCount },
      ];
    }

    const countsByCategory = new Map<string, number>();
    let uncategorizedCount = 0;
    for (const post of baseMatchedPosts) {
      if (post.category_id) {
        countsByCategory.set(
          post.category_id,
          (countsByCategory.get(post.category_id) ?? 0) + 1,
        );
      } else {
        uncategorizedCount += 1;
      }
    }

    const items: ContentTabItem[] = [
      { value: 'all', label: 'すべて', count: baseMatchedPosts.length },
      ...categories.map((cat) => ({
        value: cat.id,
        label: cat.name,
        count: countsByCategory.get(cat.id) ?? 0,
      })),
    ];

    if (categories.length > 0 && uncategorizedCount > 0) {
      items.push({
        value: 'uncategorized',
        label: '未分類',
        count: uncategorizedCount,
      });
    }

    return items;
  }, [type, baseMatchedPosts, categories]);

  // アクティブタブが存在しない場合（例: 未分類が 0 件になった場合）は `all` へフォールバック
  const resolvedActiveTab = tabs.some((tab) => tab.value === activeTab)
    ? activeTab
    : 'all';

  const filteredPosts = useMemo(() => {
    if (resolvedActiveTab === 'all') {
      return baseMatchedPosts;
    }
    if (type === 'work') {
      return baseMatchedPosts.filter((post) => post.status === resolvedActiveTab);
    }
    if (resolvedActiveTab === 'uncategorized') {
      return baseMatchedPosts.filter((post) => !post.category_id);
    }
    return baseMatchedPosts.filter(
      (post) => post.category_id === resolvedActiveTab,
    );
  }, [baseMatchedPosts, resolvedActiveTab, type]);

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

  const rowMotion = createListRowMotion(reduce);

  return (
    <ContentPageShell
      title={meta.label}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="タイトル・スラッグで検索..."
      searchAriaLabel={`${meta.label} を検索`}
      primaryAction={{
        label: meta.newLabel,
        icon: <Plus size={15} aria-hidden="true" />,
        href: `${meta.basePath}/new`,
      }}
      tabs={tabs}
      activeTab={resolvedActiveTab}
      onTabChange={setActiveTab}
      tabsAriaLabel={
        type === 'work'
          ? `${meta.label} ステータスタブ`
          : `${meta.label} カテゴリタブ`
      }
      alert={
        error ? (
          <Alert tone="danger" title="操作エラー" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        ) : null
      }
      subBar={
        type !== 'work' ? (
          <SegmentedControl
            label="ステータス絞り込み"
            options={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onValueChange={(next) =>
              setStatusFilter(next as 'all' | 'published' | 'draft')
            }
          />
        ) : undefined
      }
    >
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
              : '検索キーワードや選択中のタブを変更してお試しください。'
          }
          icon={<DocumentText size={24} aria-hidden="true" />}
          action={
            posts.length === 0 ? (
              <Link href={`${meta.basePath}/new`} className="no-underline">
                <Button type="button" variant="secondary" size="sm">
                  <Plus size={15} aria-hidden="true" />
                  <span>{meta.newLabel}</span>
                </Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul
          className={contentPageShellStyles.list}
          aria-label={`${meta.label} 一覧`}
        >
          <AnimatePresence initial={false}>
            {filteredPosts.map((post) => {
              const isPublished = post.status === 'published';
              return (
                <motion.li
                  key={post.id}
                  className={contentPageShellStyles.listRow}
                  {...rowMotion}
                >
                  <div className={contentPageShellStyles.listRowInner}>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`${meta.basePath}/${post.id}`}
                          className={contentPageShellStyles.rowTitleLink}
                        >
                          {post.title}
                        </Link>
                        <Badge
                          size="sm"
                          tone={isPublished ? 'success' : 'neutral'}
                          dot
                        >
                          {isPublished ? '公開' : '下書き'}
                        </Badge>
                        {post.category ? (
                          <span
                            className="text-(--text-muted)"
                            style={{ fontSize: 'var(--text-xs)' }}
                          >
                            {post.category.name}
                          </span>
                        ) : null}
                      </div>

                      <div className={contentPageShellStyles.rowMeta}>
                        <span className="font-mono">/{post.slug}</span>
                        <span>更新: {formatDateTimeJa(post.updated_at)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Heart size={12} aria-hidden="true" />
                          <span>{post.likes_count}</span>
                        </span>
                        {post.tags.slice(0, 4).map((tag) => (
                          <span key={tag.id}>#{tag.name}</span>
                        ))}
                      </div>
                    </div>

                    <div className={contentPageShellStyles.rowActions}>
                      {post.cover_image_url ? (
                        <div className="hidden h-8 w-12 shrink-0 overflow-hidden rounded-[6px] border border-(--border-subtle) bg-(--surface-muted) md:block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={post.cover_image_url}
                            alt={post.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : null}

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
                          <Edit2 size={14} aria-hidden="true" />
                          <span>編集</span>
                        </Button>
                      </Link>

                      <DeleteConfirmButton
                        confirmTitle={`「${post.title}」を削除しますか？`}
                        onConfirm={() => handleDelete(post)}
                      />
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </ContentPageShell>
  );
}
