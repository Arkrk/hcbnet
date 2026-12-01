import type {
  AnimeGirl,
  Category,
  CategoryType,
  Gadget,
  Page,
  Post,
  PostType,
  PostWithRelations,
  Tag,
} from '@hcbnet/types';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { ContentCountSummary, DashboardSummary } from './types';

/**
 * 投稿配列から指定種別の総数・公開数・下書き数を集計する。
 *
 * @param posts 投稿レコード一覧
 * @param type 集計対象の投稿種別
 * @returns 総数・公開数・下書き数のサマリー
 */
function summarizeByType(
  posts: Array<Pick<Post, 'type' | 'status'>>,
  type: PostType,
): ContentCountSummary {
  let total = 0;
  let published = 0;
  let draft = 0;

  for (const post of posts) {
    if (post.type !== type) {
      continue;
    }
    total += 1;
    if (post.status === 'published') {
      published += 1;
    } else {
      draft += 1;
    }
  }

  return { total, published, draft };
}

/**
 * ダッシュボード表示用の集計情報と最近の投稿一覧を並列クエリで取得する。
 *
 * @returns コンテンツ別件数・合計いいね数・最近の投稿・Deploy Hook 設定状況
 */
export async function getDashboardSummary(): Promise<DashboardSummary> {
  const supabase = await createSupabaseServerClient();

  const [postsResult, recentResult, girlsResult, gadgetsResult] = await Promise.all([
    supabase.from('posts').select('type, status, likes_count'),
    supabase
      .from('posts')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(8),
    supabase.from('anime_girls').select('id', { count: 'exact', head: true }),
    supabase.from('gadgets').select('id', { count: 'exact', head: true }),
  ]);

  const allPosts = postsResult.data ?? [];
  const totalLikes = allPosts.reduce((sum, item) => sum + (item.likes_count ?? 0), 0);

  return {
    blog: summarizeByType(allPosts, 'blog'),
    diary: summarizeByType(allPosts, 'diary'),
    works: summarizeByType(allPosts, 'work'),
    girlsCount: girlsResult.count ?? 0,
    gadgetsCount: gadgetsResult.count ?? 0,
    totalLikes,
    recentPosts: recentResult.data ?? [],
    hasDeployHook: Boolean(process.env.WEBSITE_DEPLOY_HOOK_URL?.trim()),
  };
}

/**
 * 指定種別の投稿一覧をカテゴリおよびタグ情報付きで取得する。
 *
 * @param type 取得する投稿種別（`'blog' | 'diary' | 'work'`）
 * @returns リレーション解決済みの投稿配列（更新日時降順）
 */
export async function listPostsByType(type: PostType): Promise<PostWithRelations[]> {
  const supabase = await createSupabaseServerClient();

  const [postsRes, categoriesRes, postTagsRes, tagsRes] = await Promise.all([
    supabase
      .from('posts')
      .select('*')
      .eq('type', type)
      .order('updated_at', { ascending: false }),
    type === 'work'
      ? Promise.resolve({ data: [] as Category[], error: null })
      : supabase
          .from('categories')
          .select('*')
          .eq('type', type)
          .order('name', { ascending: true }),
    type === 'work'
      ? supabase.from('post_tags').select('*')
      : Promise.resolve({ data: [] as Array<{ post_id: string; tag_id: string }>, error: null }),
    type === 'work'
      ? supabase.from('tags').select('*').order('name', { ascending: true })
      : Promise.resolve({ data: [] as Tag[], error: null }),
  ]);

  const posts = postsRes.data ?? [];
  const categoryMap = new Map((categoriesRes.data ?? []).map((cat) => [cat.id, cat]));
  const tagMap = new Map((tagsRes.data ?? []).map((tag) => [tag.id, tag]));

  const tagsByPostId = new Map<string, Tag[]>();
  for (const relation of postTagsRes.data ?? []) {
    const tag = tagMap.get(relation.tag_id);
    if (!tag) {
      continue;
    }
    const list = tagsByPostId.get(relation.post_id) ?? [];
    list.push(tag);
    tagsByPostId.set(relation.post_id, list);
  }

  return posts.map((post) => ({
    ...post,
    category: post.category_id ? (categoryMap.get(post.category_id) ?? null) : null,
    tags: tagsByPostId.get(post.id) ?? [],
  }));
}

/**
 * ID と投稿種別から単一の投稿をカテゴリ・タグ付きで取得する。
 *
 * @param id 投稿の UUID
 * @param expectedType 想定する投稿種別
 * @returns リレーション付き投稿データ。存在しないか種別不一致の場合は `null`
 */
export async function getPostById(
  id: string,
  expectedType: PostType,
): Promise<PostWithRelations | null> {
  const supabase = await createSupabaseServerClient();

  const { data: post, error } = await supabase
    .from('posts')
    .select('*')
    .eq('id', id)
    .eq('type', expectedType)
    .maybeSingle();

  if (error || !post) {
    return null;
  }

  const [categoryRes, postTagsRes] = await Promise.all([
    post.category_id
      ? supabase
          .from('categories')
          .select('*')
          .eq('id', post.category_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from('post_tags').select('tag_id').eq('post_id', post.id),
  ]);

  const tagIds = (postTagsRes.data ?? []).map((item) => item.tag_id);
  let tags: Tag[] = [];
  if (tagIds.length > 0) {
    const { data: tagRows } = await supabase
      .from('tags')
      .select('*')
      .in('id', tagIds)
      .order('name', { ascending: true });
    tags = tagRows ?? [];
  }

  return {
    ...post,
    category: categoryRes.data ?? null,
    tags,
  };
}

/**
 * 指定種別（Blog / Diary）のカテゴリ一覧を取得する。
 *
 * @param type カテゴリ種別（`'blog' | 'diary'`）
 * @returns 名前昇順のカテゴリ配列
 */
export async function listCategories(type: CategoryType): Promise<Category[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('categories')
    .select('*')
    .eq('type', type)
    .order('name', { ascending: true });
  return data ?? [];
}

/**
 * Works 用の全技術スタックタグ一覧を取得する。
 *
 * @returns 名前昇順のタグ配列
 */
export async function listAllTags(): Promise<Tag[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('tags')
    .select('*')
    .order('name', { ascending: true });
  return data ?? [];
}

/**
 * Girls（アニメキャラクター紹介）一覧を年降順・表示順昇順で取得する。
 *
 * @returns アニメキャラクターレコード配列
 */
export async function listAnimeGirls(): Promise<AnimeGirl[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('anime_girls')
    .select('*')
    .order('season_year', { ascending: false })
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  return data ?? [];
}

/**
 * Gadgets（ガジェット紹介）一覧を表示順昇順で取得する。
 *
 * @returns ガジェットレコード配列
 */
export async function listGadgets(): Promise<Gadget[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('gadgets')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  return data ?? [];
}

/**
 * 固定ページ（例: `'about'`）をスラッグ指定で取得する。
 *
 * @param slug ページ識別スラッグ
 * @returns 固定ページレコード。未作成時は `null`
 */
export async function getPageBySlug(slug: string): Promise<Page | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('pages')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  return data ?? null;
}
