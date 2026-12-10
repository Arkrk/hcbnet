import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CodeSquare,
  Devices,
  DocumentText,
  Gallery,
  Heart,
  Notebook,
  Plus,
  UserSquare,
} from 'reicon-react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { MetricCard } from '@/components/arc/metric-card/metric-card';
import { CmsPageHeader } from '@/components/layout/CmsPageHeader';
import headerStyles from '@/components/layout/CmsPageHeader.module.css';
import { DeployButton } from '@/components/layout/DeployButton';
import {
  formatDateTimeJa,
  POST_TYPE_META,
  type DashboardSummary,
} from '@/lib/cms/types';

export interface DashboardOverviewProps {
  summary: DashboardSummary;
}

/**
 * CMS ダッシュボードのメインコンテンツコンポーネント。
 * 全ページ共通のスリムヘッダーバー、各コンテンツ種別の公開・下書き件数、
 * 合計いいね数、最近の更新記事、およびサイト再ビルド操作を表示する。
 *
 * @param props サーバー側で並列取得したダッシュボード集計情報
 * @returns ダッシュボード概要 JSX 要素
 */
export function DashboardOverview({ summary }: DashboardOverviewProps) {
  return (
    <div className={headerStyles.pageFrame}>
      <CmsPageHeader
        title="Dashboard"
        actions={
          <Link href="/blog/new" className="no-underline">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={headerStyles.responsiveIconButton}
              aria-label="記事を作成"
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus size={15} aria-hidden="true" />
                <span className={headerStyles.actionLabel}>記事を作成</span>
              </span>
            </Button>
          </Link>
        }
      />

      <div className={headerStyles.pageScroll}>
        <div className={headerStyles.pageContainer}>
          {/* KPI サマリー（Arc MetricCard） */}
          <section
            aria-label="コンテンツ統計"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <MetricCard
              label="Blog"
              value={summary.blog.published}
              suffix="件"
              context={`下書き ${summary.blog.draft} 件 / 合計 ${summary.blog.total} 件`}
            />
            <MetricCard
              label="Diary"
              value={summary.diary.published}
              suffix="件"
              context={`下書き ${summary.diary.draft} 件 / 合計 ${summary.diary.total} 件`}
            />
            <MetricCard
              label="Works"
              value={summary.works.published}
              suffix="件"
              context={`下書き ${summary.works.draft} 件 / 合計 ${summary.works.total} 件`}
            />
            <MetricCard
              label="累計いいね"
              value={summary.totalLikes}
              context={`Girls ${summary.girlsCount} 件 / Gadgets ${summary.gadgetsCount} 件`}
            />
          </section>

          {/* クイックアクセス・公開デプロイ */}
          <section className="grid gap-4 lg:grid-cols-3">
            <div className="flex flex-col justify-between gap-4 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-5 lg:col-span-2">
              <div className="space-y-1">
                <h2
                  className="text-(--foreground)"
                  style={{ fontSize: 'var(--text-lg)', fontWeight: 500 }}
                >
                  クイック作成・管理
                </h2>
                <p
                  className="text-(--text-secondary)"
                  style={{ fontSize: 'var(--text-sm)' }}
                >
                  よく使うコンテンツの作成画面や管理セクションへ直接移動できます。
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                <Link href="/blog/new" className="no-underline">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    className="w-full"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <DocumentText size={15} aria-hidden="true" />
                      <span>Blog を書く</span>
                    </span>
                  </Button>
                </Link>
                <Link href="/diary/new" className="no-underline">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    className="w-full"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Notebook size={15} aria-hidden="true" />
                      <span>Diary を書く</span>
                    </span>
                  </Button>
                </Link>
                <Link href="/works/new" className="no-underline">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    className="w-full"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CodeSquare size={15} aria-hidden="true" />
                      <span>Works を追加</span>
                    </span>
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-(--border-subtle) pt-4">
                <Link href="/girls" className="no-underline">
                  <Button type="button" variant="ghost" size="sm">
                    <span className="inline-flex items-center gap-1.5">
                      <Award size={14} aria-hidden="true" />
                      <span>Girls ({summary.girlsCount})</span>
                    </span>
                  </Button>
                </Link>
                <Link href="/gadgets" className="no-underline">
                  <Button type="button" variant="ghost" size="sm">
                    <span className="inline-flex items-center gap-1.5">
                      <Devices size={14} aria-hidden="true" />
                      <span>Gadgets ({summary.gadgetsCount})</span>
                    </span>
                  </Button>
                </Link>
                <Link href="/about" className="no-underline">
                  <Button type="button" variant="ghost" size="sm">
                    <span className="inline-flex items-center gap-1.5">
                      <UserSquare size={14} aria-hidden="true" />
                      <span>About を編集</span>
                    </span>
                  </Button>
                </Link>
                <Link href="/media" className="no-underline">
                  <Button type="button" variant="ghost" size="sm">
                    <span className="inline-flex items-center gap-1.5">
                      <Gallery size={14} aria-hidden="true" />
                      <span>R2 メディア</span>
                    </span>
                  </Button>
                </Link>
              </div>
            </div>

            {/* 公開サイト Deploy Hook パネル */}
            <div className="flex flex-col justify-between gap-4 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2
                    className="text-(--foreground)"
                    style={{ fontSize: 'var(--text-lg)', fontWeight: 500 }}
                  >
                    公開サイト反映
                  </h2>
                  <Badge tone={summary.hasDeployHook ? 'success' : 'warning'} dot>
                    {summary.hasDeployHook ? '連携済み' : '未設定'}
                  </Badge>
                </div>
                <p
                  className="text-(--text-secondary)"
                  style={{ fontSize: 'var(--text-sm)' }}
                >
                  公開記事やギャラリーを更新したあと、Astro 静的サイトの再ビルドを手動トリガーできます。
                </p>
              </div>
              <DeployButton variant="primary" size="md" fullWidth />
            </div>
          </section>

          {/* 最近の更新記事 */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2
                className="text-(--foreground)"
                style={{ fontSize: 'var(--text-xl)', fontWeight: 500 }}
              >
                最近更新した投稿
              </h2>
              <Link href="/blog" className="no-underline">
                <Button type="button" variant="ghost" size="sm">
                  <span className="inline-flex items-center gap-1">
                    <span>記事一覧へ</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </Button>
              </Link>
            </div>

            {summary.recentPosts.length === 0 ? (
              <EmptyState
                title="まだ投稿がありません"
                description="最初の Blog / Diary / Works 記事を作成してみましょう。"
                icon={<DocumentText size={24} aria-hidden="true" />}
                action={
                  <Link href="/blog/new" className="no-underline">
                    <Button type="button" variant="secondary" size="sm">
                      <span className="inline-flex items-center gap-1.5">
                        <Plus size={15} aria-hidden="true" />
                        <span>最初の記事を作成</span>
                      </span>
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="overflow-hidden rounded-[var(--radius-surface)] border border-(--border) bg-(--surface)">
                <ul className="divide-y divide-(--border-subtle)">
                  {summary.recentPosts.map((post) => {
                    const meta = POST_TYPE_META[post.type];
                    const isPublished = post.status === 'published';
                    return (
                      <li key={post.id}>
                        <Link
                          href={`${meta.basePath}/${post.id}`}
                          className="flex flex-col gap-2 px-4 py-3.5 no-underline transition-colors hover:bg-(--surface-muted) sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="neutral" outline>
                                {meta.label}
                              </Badge>
                              <Badge
                                tone={isPublished ? 'success' : 'neutral'}
                                dot
                              >
                                {isPublished ? '公開' : '下書き'}
                              </Badge>
                            </div>
                            <p
                              className="truncate text-(--foreground)"
                              style={{
                                fontSize: 'var(--text-base)',
                                fontWeight: 500,
                              }}
                            >
                              {post.title}
                            </p>
                          </div>

                          <div
                            className="flex shrink-0 items-center gap-4 tabular-nums text-(--text-muted)"
                            style={{ fontSize: 'var(--text-xs)' }}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Heart size={12} aria-hidden="true" />
                              <span>{post.likes_count}</span>
                            </span>
                            <span>{formatDateTimeJa(post.updated_at)}</span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
