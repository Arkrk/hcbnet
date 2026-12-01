'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  Category,
  CategoryType,
  PostStatus,
  PostType,
  PostWithRelations,
  Tag,
} from '@hcbnet/types';
import { ArrowLeft } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Input } from '@/components/arc/input/input';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import { ImageUploadField } from '@/components/features/media/ImageUploadField';
import { deletePostAction, savePostAction } from '@/lib/cms/actions';
import { generateSlugFromTitle } from '@/lib/cms/slug';
import { POST_TYPE_META } from '@/lib/cms/types';
import { CategorySelect } from './CategorySelect';
import { PublishActionBar } from './PublishActionBar';
import { TechStackTagInput } from './TechStackTagInput';

export interface PostFormProps {
  type: PostType;
  initialPost?: PostWithRelations | null;
  categories?: Category[];
  existingTags?: Tag[];
}

/**
 * Blog / Diary / Works 共通の投稿作成・編集フォーム。
 * メタデータ入力・R2 カバー画像設定・Tiptap 3 リッチエディタ・公開アクションバーを統合する。
 *
 * @param props 投稿種別・編集時の既存データ・カテゴリ一覧・既存タグ一覧
 * @returns 投稿編集フォーム JSX 要素
 */
export function PostForm({
  type,
  initialPost = null,
  categories: initialCategories = [],
  existingTags = [],
}: PostFormProps) {
  const router = useRouter();
  const { toast } = useToastStack();
  const meta = POST_TYPE_META[type];
  const isEdit = Boolean(initialPost);

  const [title, setTitle] = useState(initialPost?.title ?? '');
  const [slug, setSlug] = useState(initialPost?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initialPost?.slug));
  const [excerpt, setExcerpt] = useState(initialPost?.excerpt ?? '');
  const [coverImageUrl, setCoverImageUrl] = useState(
    initialPost?.cover_image_url ?? '',
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    initialPost?.category_id ?? null,
  );
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [tagNames, setTagNames] = useState<string[]>(
    initialPost?.tags.map((tag) => tag.name) ?? [],
  );
  const [demoUrl, setDemoUrl] = useState(initialPost?.demo_url ?? '');
  const [repoUrl, setRepoUrl] = useState(initialPost?.repo_url ?? '');
  const [contentMd, setContentMd] = useState(initialPost?.content_md ?? '');
  const [status, setStatus] = useState<PostStatus>(initialPost?.status ?? 'draft');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  /**
   * タイトル変更時にスラッグが手入力されていなければ自動でスラッグ候補を更新する。
   *
   * @param nextTitle 新しいタイトル文字列
   */
  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (!slugTouched && !isEdit) {
      setSlug(generateSlugFromTitle(nextTitle, type));
    }
  }

  /**
   * フォーム送信時に Server Action で投稿を保存し、新規作成時は編集画面へ遷移する。
   *
   * @param event フォーム送信イベント
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await savePostAction({
        id: initialPost?.id,
        type,
        title,
        slug,
        content_md: contentMd,
        excerpt,
        cover_image_url: coverImageUrl,
        category_id: categoryId,
        status,
        demo_url: demoUrl,
        repo_url: repoUrl,
        tagNames,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast({
        type: 'success',
        title: isEdit ? '変更を保存しました' : '投稿を作成しました',
        description: result.data.title,
      });

      if (!isEdit) {
        router.push(`${meta.basePath}/${result.data.id}`);
      } else {
        router.refresh();
      }
    });
  }

  /**
   * 編集中の投稿を削除し、一覧ページへ戻る。
   */
  async function handleDelete() {
    if (!initialPost) {
      return;
    }
    const result = await deletePostAction(initialPost.id, type);
    if (!result.ok) {
      setError(result.error);
      throw new Error(result.error);
    }
    toast({
      type: 'success',
      title: `「${initialPost.title}」を削除しました`,
    });
    router.push(meta.basePath);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <Link href={meta.basePath} className="no-underline">
          <Button type="button" variant="ghost" size="sm">
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>{meta.label} 一覧に戻る</span>
            </span>
          </Button>
        </Link>
      </div>

      {error ? (
        <Alert tone="danger" title="保存エラー" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {/* 基本情報カード */}
      <section className="flex flex-col gap-4 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-5">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Input
            label="タイトル"
            value={title}
            onChange={(event) => handleTitleChange(event.target.value)}
            placeholder="記事のタイトルを入力"
            required
          />
          <Input
            label="URL スラッグ"
            value={slug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value);
            }}
            placeholder="my-awesome-post"
            description="小文字英数字とハイフンで指定します（空欄時は自動生成）。"
          />
        </div>

        <Textarea
          label="抜粋・概要（一覧や OGP description に使用）"
          rows={2}
          value={excerpt}
          onChange={(event) => setExcerpt(event.target.value)}
          placeholder="記事の要約を 1〜2 文で入力してください"
        />

        {type === 'work' ? (
          <div className="flex flex-col gap-4">
            <TechStackTagInput
              value={tagNames}
              onChange={setTagNames}
              existingTags={existingTags}
            />
            <div className="grid items-start gap-4 md:grid-cols-2">
              <Input
                label="デモサイト URL（任意）"
                type="url"
                value={demoUrl}
                onChange={(event) => setDemoUrl(event.target.value)}
                placeholder="https://example.com"
              />
              <Input
                label="GitHub リポジトリ URL（任意）"
                type="url"
                value={repoUrl}
                onChange={(event) => setRepoUrl(event.target.value)}
                placeholder="https://github.com/username/repo"
              />
            </div>
          </div>
        ) : (
          <CategorySelect
            type={type as CategoryType}
            categories={categories}
            value={categoryId}
            onChange={setCategoryId}
            onCategoryCreated={(created) =>
              setCategories((prev) =>
                [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
              )
            }
          />
        )}

        <ImageUploadField
          label="カバー画像（アイキャッチ）"
          value={coverImageUrl}
          onChange={setCoverImageUrl}
          folder="covers"
          description="Cloudflare R2 から選択またはアップロードできます。"
        />
      </section>

      {/* Tiptap 3 本文エディタ */}
      <DynamicRichEditor
        label="本文"
        value={contentMd}
        onChange={setContentMd}
        mediaFolder={type}
        minHeight={420}
      />

      {/* 公開ステータス・保存・削除バー */}
      <PublishActionBar
        status={status}
        onStatusChange={setStatus}
        saving={isPending}
        isEdit={isEdit}
        onDelete={isEdit ? handleDelete : undefined}
      />
    </form>
  );
}
