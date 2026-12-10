import type { Metadata } from 'next';
import { DashboardOverview } from '@/components/features/dashboard/DashboardOverview';
import { getDashboardSummary } from '@/lib/cms/queries';

export const metadata: Metadata = {
  title: 'Dashboard',
};

/**
 * CMS トップのダッシュボード画面。
 * コンテンツ種別ごとの公開状況、累計いいね数、最近更新された投稿を表示する。
 *
 * @returns ダッシュボードページ JSX 要素
 */
export default async function DashboardPage() {
  const summary = await getDashboardSummary();

  return <DashboardOverview summary={summary} />;
}
