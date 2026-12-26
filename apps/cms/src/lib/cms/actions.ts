'use server';

import type {
  AnimeGirl,
  Category,
  CategoryType,
  Gadget,
  Page,
  Post,
  PostStatus,
  PostType,
} from '@hcbnet/types';
import { revalidatePath } from 'next/cache';
import { getAuthenticatedAdminUser } from '@/lib/auth/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { generateSlugFromTitle, normalizeSlug } from './slug';
import {
  POST_TYPE_META,
  type ActionResult,
  type AnimeGirlFormInput,
  type GadgetFormInput,
  type PostFormInput,
} from './types';

/**
 * Server Action 実行前に管理者認証を検証し、認可済みの場合のみ Supabase クライアントを返す。
 *
 * @returns 認証済み Supabase クライアント、未認証時は `null`
 */
async function getAuthorizedClient() {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return null;
  }
  return createSupabaseServerClient();
}

/**
 * Works 記事に紐づく技術スタックタグ名配列を `tags` / `post_tags` テーブルへ同期する。
 *
 * @param supabase 認可済み Supabase クライアント
 * @param postId 対象投稿 ID
 * @param rawTagNames 入力されたタグ名配列
 */
async function syncPostTags(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  postId: string,
  rawTagNames: string[],
): Promise<void> {
  const uniqueNames = Array.from(
    new Set(rawTagNames.map((name) => name.trim()).filter(Boolean)),
  );

  await supabase.from('post_tags').delete().eq('post_id', postId);
  if (uniqueNames.length === 0) {
    return;
  }

  const tagIds: string[] = [];
  for (const name of uniqueNames) {
    const slug = generateSlugFromTitle(name, 'tag');
    const { data: existing } = await supabase
      .from('tags')
      .select('id')
      .or(`name.eq.${name},slug.eq.${slug}`)
      .limit(1)
      .maybeSingle();

    if (existing) {
      tagIds.push(existing.id);
      continue;
    }

    const { data: created } = await supabase
      .from('tags')
      .insert({ name, slug })
      .select('id')
      .single();

    if (created) {
      tagIds.push(created.id);
    }
  }

  const uniqueTagIds = Array.from(new Set(tagIds));
  if (uniqueTagIds.length > 0) {
    await supabase.from('post_tags').insert(
      uniqueTagIds.map((tagId) => ({
        post_id: postId,
        tag_id: tagId,
      })),
    );
  }
}

/**
 * Blog / Diary / Works の投稿を新規作成または更新する Server Action。
 *
 * @param input 投稿フォームの入力値
 * @returns 保存された投稿データまたはエラーメッセージ
 */
export async function savePostAction(
  input: PostFormInput,
): Promise<ActionResult<Post>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: 'タイトルを入力してください。' };
  }

  const slug = normalizeSlug(input.slug) || generateSlugFromTitle(title, input.type);
  const nowIso = new Date().toISOString();

  let existingPublishedAt: string | null = null;
  if (input.id) {
    const { data: existing } = await supabase
      .from('posts')
      .select('published_at')
      .eq('id', input.id)
      .maybeSingle();
    existingPublishedAt = existing?.published_at ?? null;
  }

  const publishedAt =
    input.status === 'published' ? (existingPublishedAt ?? nowIso) : null;

  const payload = {
    type: input.type,
    title,
    slug,
    content_md: input.content_md,
    excerpt: input.excerpt.trim() || null,
    cover_image_url: input.cover_image_url.trim() || null,
    category_id: input.category_id || null,
    status: input.status,
    demo_url: input.type === 'work' ? input.demo_url.trim() || null : null,
    repo_url: input.type === 'work' ? input.repo_url.trim() || null : null,
    published_at: publishedAt,
  };

  const query = input.id
    ? supabase.from('posts').update(payload).eq('id', input.id).select('*').single()
    : supabase.from('posts').insert(payload).select('*').single();

  const { data: savedPost, error } = await query;

  if (error || !savedPost) {
    if (error?.code === '23505') {
      return {
        ok: false,
        error: `スラッグ「${slug}」は既に使用されています。別のスラッグを指定してください。`,
      };
    }
    return {
      ok: false,
      error: error?.message ?? '投稿の保存に失敗しました。',
    };
  }

  if (input.type === 'work') {
    await syncPostTags(supabase, savedPost.id, input.tagNames);
  }

  const basePath = POST_TYPE_META[input.type].basePath;
  revalidatePath('/');
  revalidatePath(basePath);
  revalidatePath(`${basePath}/${savedPost.id}`);

  return { ok: true, data: savedPost };
}

/**
 * 投稿の公開・下書きステータスを一覧画面から即時切り替える Server Action。
 *
 * @param id 対象投稿 ID
 * @param type 投稿種別
 * @param nextStatus 変更後のステータス
 * @returns 更新結果
 */
export async function togglePostStatusAction(
  id: string,
  type: PostType,
  nextStatus: PostStatus,
): Promise<ActionResult<Post>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const { data: current } = await supabase
    .from('posts')
    .select('published_at')
    .eq('id', id)
    .maybeSingle();

  const publishedAt =
    nextStatus === 'published'
      ? (current?.published_at ?? new Date().toISOString())
      : null;

  const { data: updated, error } = await supabase
    .from('posts')
    .update({
      status: nextStatus,
      published_at: publishedAt,
    })
    .eq('id', id)
    .eq('type', type)
    .select('*')
    .single();

  if (error || !updated) {
    return { ok: false, error: error?.message ?? 'ステータス更新に失敗しました。' };
  }

  const basePath = POST_TYPE_META[type].basePath;
  revalidatePath('/');
  revalidatePath(basePath);
  revalidatePath(`${basePath}/${id}`);

  return { ok: true, data: updated };
}

/**
 * 指定された投稿を削除する Server Action。
 *
 * @param id 削除対象の投稿 ID
 * @param type 投稿種別
 * @returns 削除結果
 */
export async function deletePostAction(
  id: string,
  type: PostType,
): Promise<ActionResult<{ id: string }>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('id', id)
    .eq('type', type);

  if (error) {
    return { ok: false, error: error.message };
  }

  const basePath = POST_TYPE_META[type].basePath;
  revalidatePath('/');
  revalidatePath(basePath);

  return { ok: true, data: { id } };
}

/**
 * Blog / Diary / Works 用の新規カテゴリを作成する Server Action。
 *
 * @param type カテゴリ種別（`'blog' | 'diary' | 'work'`）
 * @param name カテゴリ名
 * @param customSlug 任意の手入力スラッグ
 * @returns 作成されたカテゴリレコード
 */
export async function createCategoryAction(
  type: CategoryType,
  name: string,
  customSlug?: string,
): Promise<ActionResult<Category>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const trimmedName = name.trim();
  if (!trimmedName) {
    return { ok: false, error: 'カテゴリ名を入力してください。' };
  }

  const slug =
    normalizeSlug(customSlug ?? '') || generateSlugFromTitle(trimmedName, 'cat');

  const { data, error } = await supabase
    .from('categories')
    .insert({ type, name: trimmedName, slug })
    .select('*')
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      return {
        ok: false,
        error: `同じスラッグ（${slug}）のカテゴリが既に存在します。`,
      };
    }
    return { ok: false, error: error?.message ?? 'カテゴリの作成に失敗しました。' };
  }

  revalidatePath(type === 'gadget' ? '/gadgets' : POST_TYPE_META[type].basePath);
  return { ok: true, data };
}

/**
 * 既存カテゴリの名称およびスラッグを更新する Server Action。
 *
 * @param id 対象カテゴリの UUID
 * @param type カテゴリ種別（`'blog' | 'diary' | 'work' | 'gadget'`）
 * @param name 変更後のカテゴリ名
 * @param customSlug 変更後のスラッグ（未入力時はカテゴリ名から自動生成）
 * @returns 更新されたカテゴリレコード
 */
export async function updateCategoryAction(
  id: string,
  type: CategoryType,
  name: string,
  customSlug?: string,
): Promise<ActionResult<Category>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const trimmedName = name.trim();
  if (!trimmedName) {
    return { ok: false, error: 'カテゴリ名を入力してください。' };
  }

  const slug =
    normalizeSlug(customSlug ?? '') || generateSlugFromTitle(trimmedName, 'cat');

  const { data, error } = await supabase
    .from('categories')
    .update({ name: trimmedName, slug })
    .eq('id', id)
    .eq('type', type)
    .select('*')
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      return {
        ok: false,
        error: `同じスラッグ（${slug}）のカテゴリが既に存在します。`,
      };
    }
    return {
      ok: false,
      error: error?.message ?? 'カテゴリの更新に失敗しました。',
    };
  }

  const basePath = type === 'gadget' ? '/gadgets' : POST_TYPE_META[type].basePath;
  revalidatePath('/');
  revalidatePath(basePath);
  return { ok: true, data };
}

/**
 * 紐づく投稿・ガジェットが 0 件のカテゴリを削除する Server Action。
 * 1 件以上紐づく項目が存在する場合は削除を拒否する。
 *
 * @param id 削除対象カテゴリの UUID
 * @param type カテゴリ種別（`'blog' | 'diary' | 'work' | 'gadget'`）
 * @returns 削除されたカテゴリの ID
 */
export async function deleteCategoryAction(
  id: string,
  type: CategoryType,
): Promise<ActionResult<{ id: string }>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const usageResult =
    type === 'gadget'
      ? await supabase
          .from('gadgets')
          .select('id', { count: 'exact', head: true })
          .eq('category_id', id)
      : await supabase
          .from('posts')
          .select('id', { count: 'exact', head: true })
          .eq('category_id', id);

  if (usageResult.error) {
    return {
      ok: false,
      error: usageResult.error.message,
    };
  }

  if ((usageResult.count ?? 0) > 0) {
    return {
      ok: false,
      error:
        type === 'gadget'
          ? 'このカテゴリに紐づくガジェットが 1 件以上あるため削除できません。'
          : 'このカテゴリに紐づく投稿が 1 件以上あるため削除できません。',
    };
  }

  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', id)
    .eq('type', type);

  if (error) {
    return { ok: false, error: error.message };
  }

  const basePath = type === 'gadget' ? '/gadgets' : POST_TYPE_META[type].basePath;
  revalidatePath('/');
  revalidatePath(basePath);
  return { ok: true, data: { id } };
}

/**
 * Girls（アニメキャラクター）を新規作成または更新する Server Action。
 * 1クール（`season_year` + `season_cour`）あたり最大4件の仕様制約を検証する。
 *
 * @param input キャラクター入力フォーム値
 * @returns 保存されたレコードまたはエラー
 */
export async function saveAnimeGirlAction(
  input: AnimeGirlFormInput,
): Promise<ActionResult<AnimeGirl>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const characterName = input.character_name.trim();
  const animeTitle = input.anime_title.trim();
  const imageUrl = input.image_url.trim();

  if (!characterName || !animeTitle) {
    return { ok: false, error: 'キャラクター名と作品タイトルは必須です。' };
  }
  if (!imageUrl) {
    return { ok: false, error: 'キャラクター画像をアップロードまたは指定してください。' };
  }

  const { data: siblings } = await supabase
    .from('anime_girls')
    .select('id')
    .eq('season_year', input.season_year)
    .eq('season_cour', input.season_cour);

  const otherCount = (siblings ?? []).filter((item) => item.id !== input.id).length;
  if (otherCount >= 4) {
    return {
      ok: false,
      error: '1クールあたり登録できるキャラクターは最大4人までです。',
    };
  }

  const payload = {
    season_year: input.season_year,
    season_cour: input.season_cour,
    character_name: characterName,
    anime_title: animeTitle,
    image_url: imageUrl,
    description: input.description,
    sort_order: Number.isFinite(input.sort_order) ? input.sort_order : otherCount,
  };

  const query = input.id
    ? supabase
        .from('anime_girls')
        .update(payload)
        .eq('id', input.id)
        .select('*')
        .single()
    : supabase.from('anime_girls').insert(payload).select('*').single();

  const { data, error } = await query;
  if (error || !data) {
    return { ok: false, error: error?.message ?? 'キャラクターの保存に失敗しました。' };
  }

  revalidatePath('/');
  revalidatePath('/girls');
  return { ok: true, data };
}

/**
 * Girls レコードを削除する Server Action。
 *
 * @param id 削除対象の UUID
 * @returns 削除結果
 */
export async function deleteAnimeGirlAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const { error } = await supabase.from('anime_girls').delete().eq('id', id);
  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/');
  revalidatePath('/girls');
  return { ok: true, data: { id } };
}

/**
 * Girls の表示順（`sort_order`）を一括更新する Server Action。
 *
 * @param orderedIds 並び替え後の ID 配列（先頭から 0, 1, 2... を割り当て）
 * @returns 更新結果
 */
export async function reorderAnimeGirlsAction(
  orderedIds: string[],
): Promise<ActionResult<{ count: number }>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const results = await Promise.all(
    orderedIds.map((id, index) =>
      supabase.from('anime_girls').update({ sort_order: index }).eq('id', id),
    ),
  );

  const failed = results.find((res) => res.error);
  if (failed?.error) {
    return { ok: false, error: failed.error.message };
  }

  revalidatePath('/girls');
  return { ok: true, data: { count: orderedIds.length } };
}

/**
 * ガジェット紹介レコードを新規作成または更新する Server Action。
 *
 * @param input ガジェットフォーム値
 * @returns 保存されたレコードまたはエラー
 */
export async function saveGadgetAction(
  input: GadgetFormInput,
): Promise<ActionResult<Gadget>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const name = input.name.trim();
  const imageUrl = input.image_url.trim();
  if (!name) {
    return { ok: false, error: 'ガジェット名を入力してください。' };
  }
  if (!imageUrl) {
    return { ok: false, error: '画像をアップロードまたは指定してください。' };
  }

  const parsedQuantity = Math.floor(Number(input.quantity));
  if (!Number.isFinite(parsedQuantity) || parsedQuantity < 1) {
    return { ok: false, error: '所有数は 1 以上の整数で入力してください。' };
  }

  const payload = {
    name,
    manufacturer: input.manufacturer.trim() || null,
    model: input.model.trim() || null,
    category_id: input.category_id || null,
    image_url: imageUrl,
    description: input.description,
    quantity: parsedQuantity,
    is_archived: Boolean(input.is_archived),
    sort_order: Number.isFinite(input.sort_order) ? input.sort_order : 0,
  };

  const query = input.id
    ? supabase.from('gadgets').update(payload).eq('id', input.id).select('*').single()
    : supabase.from('gadgets').insert(payload).select('*').single();

  const { data, error } = await query;
  if (error || !data) {
    return { ok: false, error: error?.message ?? 'ガジェットの保存に失敗しました。' };
  }

  revalidatePath('/');
  revalidatePath('/gadgets');
  return { ok: true, data };
}

/**
 * ガジェット紹介レコードを削除する Server Action。
 *
 * @param id 削除対象の UUID
 * @returns 削除結果
 */
export async function deleteGadgetAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const { error } = await supabase.from('gadgets').delete().eq('id', id);
  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/');
  revalidatePath('/gadgets');
  return { ok: true, data: { id } };
}

/**
 * ガジェットの表示順（`sort_order`）を一括更新する Server Action。
 *
 * @param orderedIds 並び替え後の ID 配列
 * @returns 更新結果
 */
export async function reorderGadgetsAction(
  orderedIds: string[],
): Promise<ActionResult<{ count: number }>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const results = await Promise.all(
    orderedIds.map((id, index) =>
      supabase.from('gadgets').update({ sort_order: index }).eq('id', id),
    ),
  );

  const failed = results.find((res) => res.error);
  if (failed?.error) {
    return { ok: false, error: failed.error.message };
  }

  revalidatePath('/gadgets');
  return { ok: true, data: { count: orderedIds.length } };
}

/**
 * 固定ページ（About 等）を保存（Upsert）する Server Action。
 *
 * @param input 固定ページのスラッグ・タイトル・Markdown本文
 * @returns 保存された固定ページレコード
 */
export async function savePageAction(input: {
  slug: string;
  title: string;
  content_md: string;
}): Promise<ActionResult<Page>> {
  const supabase = await getAuthorizedClient();
  if (!supabase) {
    return { ok: false, error: '認証セッションが無効です。再ログインしてください。' };
  }

  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: 'ページタイトルを入力してください。' };
  }

  const { data, error } = await supabase
    .from('pages')
    .upsert(
      {
        slug: input.slug,
        title,
        content_md: input.content_md,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'slug' },
    )
    .select('*')
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? 'ページの保存に失敗しました。' };
  }

  revalidatePath(`/${input.slug}`);
  return { ok: true, data };
}
