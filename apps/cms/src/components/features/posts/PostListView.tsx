'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Category, PostType, PostWithRelations } from '@hcbnet/types';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  DocumentText,
  Edit2,
  Eye,
  EyeSlash,
  Heart,
  MoreH,
  Plus,
  Trash,
} from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/arc/dropdown-menu/dropdown-menu';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  ContentPageShell,
  contentPageShellStyles,
  createListRowMotion,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import { DeleteConfirmDialog } from '@/components/layout/DeleteConfirmDialog';
import { deletePostAction, togglePostStatusAction } from '@/lib/cms/actions';
import { formatDateTimeJa, POST_TYPE_META } from '@/lib/cms/types';
import {
  CategoryAddTabButton,
  CategoryManageDialogs,
  renderCategoryTabMenuItems,
} from './CategoryManageDialogs';
import {
  PostStatusFilterMenu,
  type PostStatusFilterCounts,
  type PostStatusFilterValue,
} from './PostStatusFilterMenu';

export interface PostListViewProps {
  type: PostType;
  initialPosts: PostWithRelations[];
  categories?: Category[];
}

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
 * 指定されたカテゴリタブ条件に投稿が一致するかを判定する。
 *
 * @param post 判定対象の投稿レコード
 * @param tabValue 選択中のカテゴリタブ値（`'all' | 'uncategorized' | categoryId`）
 * @returns 一致する場合は `true`
 */
function matchesCategoryTab(
  post: PostWithRelations,
  tabValue: string,
): boolean {
  if (tabValue === 'all') {
    return true;
  }
  if (tabValue === 'uncategorized') {
    return !post.category_id;
  }
  return post.category_id === tabValue;
}

/**
 * Blog / Diary / Works 共通の投稿一覧・検索・カテゴリタブ切替・ステータス絞り込み・削除ビュー。
 * 記事エディタ共通のスリムヘッダー、件数ロール付きカテゴリタブ、右端のステータス絞り込みドロップダウン、
 * およびフラットなディバイダ行リストで構成する。
 *
 * @param props 投稿種別・初期投稿一覧・カテゴリ一覧
 * @returns 投稿一覧ビュー JSX 要素
 */
export function PostListView({
  type,
  initialPosts,
  categories = [],
}: PostListViewProps) {
  const router = useRouter();
  const [posts, setPosts] = useState<PostWithRelations[]>(initialPosts);
  const [categoryList, setCategoryList] = useState<Category[]>(categories);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<PostStatusFilterValue>('all');
  const [activeTab, setActiveTab] = useState<string>('all');
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PostWithRelations | null>(
    null,
  );
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [renameCategoryTarget, setRenameCategoryTarget] =
    useState<Category | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] =
    useState<Category | null>(null);
  const [, startTransition] = useTransition();
  const reduce = useReducedMotion() ?? false;
  const { toast } = useToastStack();

  const meta = POST_TYPE_META[type];
  const normalizedQuery = search.trim().toLowerCase();

  // 検索語のみ適用したベース配列（ステータス件数集計とカテゴリ件数集計の双方で利用）
  const queryMatchedPosts = useMemo(
    () => posts.filter((post) => matchesPostQuery(post, normalizedQuery)),
    [posts, normalizedQuery],
  );

  // タブ件数計算のベース（検索語およびステータス絞り込みを反映）
  const baseMatchedPosts = useMemo(
    () =>
      statusFilter === 'all'
        ? queryMatchedPosts
        : queryMatchedPosts.filter((post) => post.status === statusFilter),
    [queryMatchedPosts, statusFilter],
  );

  // 絞り込み前の全投稿からカテゴリ別の実紐づけ件数を集計（削除可否の判定に使用）
  const totalCountsByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      if (post.category_id) {
        counts.set(post.category_id, (counts.get(post.category_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [posts]);

  // Blog / Diary / Works 共通のカテゴリ切替タブを構築
  const tabs: ContentTabItem[] = useMemo(() => {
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
      ...categoryList.map((cat) => ({
        value: cat.id,
        label: cat.name,
        count: countsByCategory.get(cat.id) ?? 0,
        activeMenuContent: renderCategoryTabMenuItems({
          category: cat,
          usageCount: totalCountsByCategory.get(cat.id) ?? 0,
          onRequestRename: setRenameCategoryTarget,
          onRequestDelete: setDeleteCategoryTarget,
        }),
      })),
    ];

    if (categoryList.length > 0 && uncategorizedCount > 0) {
      items.push({
        value: 'uncategorized',
        label: '未分類',
        count: uncategorizedCount,
      });
    }

    return items;
  }, [baseMatchedPosts, categoryList, totalCountsByCategory]);

  // アクティブタブが存在しない場合（例: 未分類が 0 件になった場合）は `all` へフォールバック
  const resolvedActiveTab = tabs.some((tab) => tab.value === activeTab)
    ? activeTab
    : 'all';

  // 現在の検索語・カテゴリタブに一致する投稿のステータス別件数を集計
  const statusCounts: PostStatusFilterCounts = useMemo(() => {
    let all = 0;
    let published = 0;
    let draft = 0;
    for (const post of queryMatchedPosts) {
      if (!matchesCategoryTab(post, resolvedActiveTab)) {
        continue;
      }
      all += 1;
      if (post.status === 'published') {
        published += 1;
      } else {
        draft += 1;
      }
    }
    return { all, published, draft };
  }, [queryMatchedPosts, resolvedActiveTab]);

  const filteredPosts = useMemo(
    () =>
      resolvedActiveTab === 'all'
        ? baseMatchedPosts
        : baseMatchedPosts.filter((post) =>
            matchesCategoryTab(post, resolvedActiveTab),
          ),
    [baseMatchedPosts, resolvedActiveTab],
  );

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
      tabsAriaLabel={`${meta.label} カテゴリタブ`}
      tabsAppend={
        <CategoryAddTabButton onClick={() => setCreateCategoryOpen(true)} />
      }
      tabsTrailing={
        <PostStatusFilterMenu
          value={statusFilter}
          onValueChange={setStatusFilter}
          counts={statusCounts}
        />
      }
      alert={
        error ? (
          <Alert tone="danger" title="操作エラー" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        ) : null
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
              : '検索キーワードやカテゴリ・ステータス絞り込みを変更してお試しください。'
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

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`「${post.title}」の操作メニュー`}
                            title="操作メニュー"
                          >
                            <MoreH size={16} aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent sideOffset={6} align="end">
                          <DropdownMenuItem
                            icon={
                              isPublished ? (
                                <EyeSlash size={15} aria-hidden="true" />
                              ) : (
                                <Eye size={15} aria-hidden="true" />
                              )
                            }
                            disabled={togglingId === post.id}
                            onSelect={() => handleToggleStatus(post)}
                          >
                            {isPublished ? '下書きに戻す' : '公開する'}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            icon={<Edit2 size={15} aria-hidden="true" />}
                            onSelect={() =>
                              router.push(`${meta.basePath}/${post.id}`)
                            }
                          >
                            編集
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            icon={<Trash size={15} aria-hidden="true" />}
                            destructive
                            onSelect={() => setDeleteTarget(post)}
                          >
                            削除
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={
          deleteTarget
            ? `「${deleteTarget.title}」を削除しますか？`
            : '投稿を削除しますか？'
        }
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          await handleDelete(deleteTarget);
        }}
      />

      <CategoryManageDialogs
        type={type}
        createOpen={createCategoryOpen}
        onCloseCreate={() => setCreateCategoryOpen(false)}
        onCreated={(created) => {
          setCategoryList((prev) =>
            [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
          );
        }}
        renameTarget={renameCategoryTarget}
        onCloseRename={() => setRenameCategoryTarget(null)}
        onRenamed={(updated) => {
          setCategoryList((prev) =>
            prev.map((cat) => (cat.id === updated.id ? updated : cat)),
          );
          setPosts((prev) =>
            prev.map((post) =>
              post.category_id === updated.id
                ? { ...post, category: updated }
                : post,
            ),
          );
        }}
        deleteTarget={deleteCategoryTarget}
        onCloseDelete={() => setDeleteCategoryTarget(null)}
        onDeleted={(deletedId) => {
          setCategoryList((prev) => prev.filter((cat) => cat.id !== deletedId));
          if (activeTab === deletedId) {
            setActiveTab('all');
          }
        }}
      />
    </ContentPageShell>
  );
}
