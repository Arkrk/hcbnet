import type { Post, PostType, SeasonCour } from '@hcbnet/types';

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface ContentCountSummary {
  total: number;
  published: number;
  draft: number;
}

export interface DashboardSummary {
  blog: ContentCountSummary;
  diary: ContentCountSummary;
  works: ContentCountSummary;
  girlsCount: number;
  gadgetsCount: number;
  totalLikes: number;
  recentPosts: Post[];
  hasDeployHook: boolean;
}

export interface PostFormInput {
  id?: string;
  type: PostType;
  title: string;
  slug: string;
  content_md: string;
  excerpt: string;
  cover_image_url: string;
  category_id: string | null;
  status: 'draft' | 'published';
  demo_url: string;
  repo_url: string;
  tagNames: string[];
}

export interface AnimeGirlFormInput {
  id?: string;
  season_year: number;
  season_cour: SeasonCour;
  character_name: string;
  anime_title: string;
  image_url: string;
  description: string;
  sort_order: number;
}

export interface GadgetFormInput {
  id?: string;
  name: string;
  manufacturer: string;
  model: string;
  category_id: string | null;
  image_url: string;
  description: string;
  quantity: number;
  is_archived: boolean;
  sort_order: number;
}

export const SEASON_COUR_OPTIONS: Array<{ value: SeasonCour; label: string }> = [
  { value: 'winter', label: '冬（1〜3月）' },
  { value: 'spring', label: '春（4〜6月）' },
  { value: 'summer', label: '夏（7〜9月）' },
  { value: 'autumn', label: '秋（10〜12月）' },
];

export const SEASON_COUR_SHORT_LABEL: Record<SeasonCour, string> = {
  winter: '冬',
  spring: '春',
  summer: '夏',
  autumn: '秋',
};

export const POST_TYPE_META: Record<
  PostType,
  {
    label: string;
    basePath: string;
    newLabel: string;
    description: string;
  }
> = {
  blog: {
    label: 'Blog',
    basePath: '/blog',
    newLabel: '記事を作成',
    description: '技術記事・解説記事の作成と公開ステータスを管理します。',
  },
  diary: {
    label: 'Diary',
    basePath: '/diary',
    newLabel: '日記を作成',
    description: '日々の記録や雑記の作成・編集を管理します。',
  },
  work: {
    label: 'Works',
    basePath: '/works',
    newLabel: '制作物を追加',
    description: '制作実績・ポートフォリオ・使用技術タグを管理します。',
  },
};

/**
 * 指定された年とクールから「2026年秋」のような日本語表記を生成する。
 *
 * @param year 西暦年
 * @param cour クール識別子
 * @returns 表示用のクール文字列
 */
export function formatSeasonLabel(year: number, cour: SeasonCour): string {
  return `${year}年${SEASON_COUR_SHORT_LABEL[cour]}`;
}

/**
 * ISO 日時文字列を管理画面向けの簡潔な日本語日時表記へフォーマットする。
 *
 * @param iso ISO-8601 日時文字列または `null`
 * @returns フォーマット済み日時文字列（未設定時は `未設定`）
 */
export function formatDateTimeJa(iso: string | null | undefined): string {
  if (!iso) {
    return '未設定';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '未設定';
  }
  return new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
