'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import type {
  Category,
  PostStatus,
  PostType,
  PostWithRelations,
  Tag,
} from '@hcbnet/types';
import { Alert } from '@/components/arc/alert/alert';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import {
  countEditorCharacters,
  type EditorViewMode,
} from '@/components/editor/editor-types';
import { EditorModeSwitch } from '@/components/editor/EditorModeSwitch';
import { deletePostAction, savePostAction } from '@/lib/cms/actions';
import { generateSlugFromTitle } from '@/lib/cms/slug';
import { POST_TYPE_META } from '@/lib/cms/types';
import { getPostMediaFolder } from '@/lib/media/folders';
import { PostEditorHeader } from './PostEditorHeader';
import styles from './PostEditorWorkspace.module.css';
import { PostSettingsPane } from './PostSettingsPane';

export interface PostFormProps {
  type: PostType;
  initialPost?: PostWithRelations | null;
  categories?: Category[];
  existingTags?: Tag[];
}

type SettingsPaneState = 'auto' | 'open' | 'closed';

const WIDE_WORKSPACE_QUERY = '(min-width: 1024px)';

/**
 * ワークスペース広幅判定メディアクエリを購読する。
 *
 * @param onStoreChange 変更通知コールバック
 * @returns 購読解除関数
 */
function subscribeWideWorkspace(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia(WIDE_WORKSPACE_QUERY);
  mql.addEventListener('change', onStoreChange);
  return () => {
    mql.removeEventListener('change', onStoreChange);
  };
}

/**
 * 現在のビューポートが広幅（ドック表示対象）かを返す。
 *
 * @returns 1024px 以上であれば `true`
 */
function getWideWorkspaceSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia(WIDE_WORKSPACE_QUERY).matches;
}

/**
 * SSR 時の安全な初期スナップショットを返す。
 *
 * @returns 常に `true`
 */
function getWideWorkspaceServerSnapshot(): boolean {
  return true;
}

/**
 * フォームの未保存変更比較用に状態スナップショット文字列を生成する。
 *
 * @param values 比較対象の投稿フィールド一式
 * @returns シリアライズ文字列
 */
function serializePostSnapshot(values: {
  title: string;
  slug: string;
  excerpt: string;
  coverImageUrl: string;
  categoryId: string | null;
  tagNames: string[];
  demoUrl: string;
  repoUrl: string;
  contentMd: string;
  status: PostStatus;
}): string {
  return JSON.stringify(values);
}

/**
 * Blog / Diary / Works 共通の集中執筆型記事エディタワークスペース。
 * 上部バー（戻り・パンくず・保存状態・公開設定トグル・右上端の保存/公開ボタン）、
 * 中央の枠線なし執筆キャンバス＋下部バー（左: モード切替 / 右: 文字数カウント）、
 * および広幅ドック／狭幅サイドピークへシームレスに移行する右側設定ペインを統合する。
 *
 * @param props 投稿種別・編集時の既存データ・カテゴリ一覧・既存タグ一覧
 * @returns 記事エディタワークスペース JSX 要素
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
  const mediaFolder = getPostMediaFolder(type);
  const isEdit = Boolean(initialPost);
  const settingsPaneId = useId();

  const isWideWorkspace = useSyncExternalStore(
    subscribeWideWorkspace,
    getWideWorkspaceSnapshot,
    getWideWorkspaceServerSnapshot,
  );

  const [paneState, setPaneState] = useState<SettingsPaneState>('auto');
  const [mode, setMode] = useState<EditorViewMode>('rich');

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
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    initialPost?.updated_at ?? null,
  );
  const [characterCount, setCharacterCount] = useState<number>(() =>
    countEditorCharacters(initialPost?.content_md ?? ''),
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const initialSnapshot = useMemo(
    () =>
      serializePostSnapshot({
        title: initialPost?.title ?? '',
        slug: initialPost?.slug ?? '',
        excerpt: initialPost?.excerpt ?? '',
        coverImageUrl: initialPost?.cover_image_url ?? '',
        categoryId: initialPost?.category_id ?? null,
        tagNames: initialPost?.tags.map((tag) => tag.name) ?? [],
        demoUrl: initialPost?.demo_url ?? '',
        repoUrl: initialPost?.repo_url ?? '',
        contentMd: initialPost?.content_md ?? '',
        status: initialPost?.status ?? 'draft',
      }),
    [initialPost],
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(initialSnapshot);

  const formRef = useRef<HTMLFormElement>(null);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const focusEditorRef = useRef<(() => void) | null>(null);
  const settingsToggleRef = useRef<HTMLButtonElement>(null);

  // マウント直後に初期幅に応じた開閉状態を確定し、以降は幅を狭めても開いたままサイドピークへ移行させる
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setPaneState((prev) =>
        prev === 'auto'
          ? window.matchMedia(WIDE_WORKSPACE_QUERY).matches
            ? 'open'
            : 'closed'
          : prev,
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const isSettingsOpen =
    paneState === 'open' || (paneState === 'auto' && isWideWorkspace);
  const isSidePeekOpen = !isWideWorkspace && isSettingsOpen;

  // 狭幅サイドピーク表示中は Escape キーで閉じてトグルボタンへフォーカスを戻す
  useEffect(() => {
    if (!isSidePeekOpen) {
      return;
    }

    /**
     * Escape キー押下時にサイドピーク設定ペインを閉じる。
     *
     * @param event キーボードイベント
     */
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return;
      }
      event.preventDefault();
      setPaneState('closed');
      settingsToggleRef.current?.focus();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidePeekOpen]);

  // ⌘S / Ctrl+S でフォーム保存を実行するショートカット
  useEffect(() => {
    /**
     * Cmd+S / Ctrl+S で投稿を保存する。
     *
     * @param event キーボードイベント
     */
    function handleSaveShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    }

    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  }, []);

  // `field-sizing: content` 非対応ブラウザでもタイトル textarea の高さを自動調整する
  useEffect(() => {
    const el = titleInputRef.current;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  const currentSnapshot = useMemo(
    () =>
      serializePostSnapshot({
        title,
        slug,
        excerpt,
        coverImageUrl,
        categoryId,
        tagNames,
        demoUrl,
        repoUrl,
        contentMd,
        status,
      }),
    [
      title,
      slug,
      excerpt,
      coverImageUrl,
      categoryId,
      tagNames,
      demoUrl,
      repoUrl,
      contentMd,
      status,
    ],
  );
  const hasUnsavedChanges = currentSnapshot !== savedSnapshot;

  /**
   * タイトル変更時にスラッグが手入力されていなければ自動でスラッグ候補を更新する。
   *
   * @param nextTitle 新しいタイトル文字列
   */
  function handleTitleChange(nextTitle: string) {
    // タイトル内の改行を除去して 1 行の見出しとして扱う
    const sanitized = nextTitle.replace(/\r?\n/g, '');
    setTitle(sanitized);
    if (!slugTouched && !isEdit) {
      setSlug(generateSlugFromTitle(sanitized, type));
    }
  }

  /**
   * タイトル欄で Enter を押した際、本文エディタへスムーズにフォーカスを移す。
   *
   * @param event キーボードイベント
   */
  function handleTitleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      focusEditorRef.current?.();
    }
  }

  /**
   * 右側「公開・記事設定」ペインの開閉を切り替える。
   */
  function handleToggleSettings() {
    setPaneState((prev) => {
      const currentlyOpen =
        prev === 'open' || (prev === 'auto' && isWideWorkspace);
      return currentlyOpen ? 'closed' : 'open';
    });
  }

  /**
   * 右側設定ペインを閉じ、サイドピーク表示中であればトグルボタンへフォーカスを戻す。
   */
  function handleCloseSettings() {
    setPaneState('closed');
    if (!isWideWorkspace) {
      settingsToggleRef.current?.focus();
    }
  }

  /**
   * Markdown 本文更新時に状態を反映し、Markdown 編集モード中も文字数を即時更新する。
   *
   * @param nextMarkdown 更新後の Markdown 文字列
   */
  const handleContentChange = useCallback((nextMarkdown: string) => {
    setContentMd(nextMarkdown);
  }, []);

  /**
   * フォーム送信時に Server Action で投稿を保存し、新規作成時は編集画面へ遷移する。
   *
   * @param event フォーム送信イベント
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('タイトルを入力してください。');
      titleInputRef.current?.focus();
      return;
    }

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

      const nextSlug = result.data.slug;
      setSlug(nextSlug);
      setSlugTouched(true);
      setUpdatedAt(result.data.updated_at);
      setSavedSnapshot(
        serializePostSnapshot({
          title: result.data.title,
          slug: nextSlug,
          excerpt,
          coverImageUrl,
          categoryId,
          tagNames,
          demoUrl,
          repoUrl,
          contentMd,
          status,
        }),
      );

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
    <form ref={formRef} onSubmit={handleSubmit} className={styles.shell}>
      <h1 className="sr-only">
        {isEdit ? `${meta.label} 記事を編集` : `${meta.label} 記事を作成`}
      </h1>

      <PostEditorHeader
        sectionLabel={meta.label}
        backHref={meta.basePath}
        backLabel={`${meta.label} 一覧に戻る`}
        title={title}
        status={status}
        settingsOpen={isSettingsOpen}
        settingsPaneId={settingsPaneId}
        settingsToggleRef={settingsToggleRef}
        onToggleSettings={handleToggleSettings}
        saving={isPending}
        isEdit={isEdit}
        hasUnsavedChanges={hasUnsavedChanges}
      />

      <div className={styles.workspace}>
        {/* 左／中央：集中執筆エディタペイン */}
        <div className={styles.editorPane}>
          <div className={styles.editorScroll}>
            <div className={styles.canvas}>
              {error ? (
                <div className={styles.errorWrap}>
                  <Alert
                    tone="danger"
                    title="保存エラー"
                    onDismiss={() => setError(null)}
                  >
                    {error}
                  </Alert>
                </div>
              ) : null}

              <textarea
                ref={titleInputRef}
                aria-label="記事タイトル"
                rows={1}
                value={title}
                onChange={(event) => handleTitleChange(event.target.value)}
                onKeyDown={handleTitleKeyDown}
                placeholder="タイトルを入力…"
                className={styles.titleInput}
              />

              <DynamicRichEditor
                label="本文"
                value={contentMd}
                onChange={handleContentChange}
                mediaFolder={mediaFolder}
                mode={mode}
                onModeChange={setMode}
                hideHeader
                variant="document"
                minHeight={420}
                onCharacterCountChange={setCharacterCount}
                focusEditorRef={focusEditorRef}
              />
            </div>
          </div>

          {/* エディタペイン下部バー（左: モード切替 / 右: 文字数カウント） */}
          <div className={styles.editorBottomBar}>
            <div className={styles.editorBottomBarLeft}>
              <EditorModeSwitch mode={mode} onModeChange={setMode} />
            </div>

            <div
              className={styles.charCounter}
              aria-live="off"
              aria-label={`現在の文字数 ${characterCount} 文字`}
            >
              {characterCount.toLocaleString('ja-JP')} 文字
            </div>
          </div>
        </div>

        {/* 狭幅サイドピーク時の背面クリック用バックドロップ */}
        <div
          aria-hidden="true"
          data-visible={isSidePeekOpen ? 'true' : 'false'}
          className={styles.settingsBackdrop}
          onClick={handleCloseSettings}
        />

        {/* 右側：公開・記事設定ペイン（ドック ⇔ サイドピーク） */}
        <PostSettingsPane
          id={settingsPaneId}
          paneState={paneState}
          isVisuallyOpen={isSettingsOpen}
          onClose={handleCloseSettings}
          type={type}
          isEdit={isEdit}
          updatedAt={updatedAt}
          coverImageUrl={coverImageUrl}
          onCoverImageUrlChange={setCoverImageUrl}
          excerpt={excerpt}
          onExcerptChange={setExcerpt}
          categoryId={categoryId}
          onCategoryIdChange={setCategoryId}
          categories={categories}
          onCategoryCreated={(created) =>
            setCategories((prev) =>
              [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
            )
          }
          tagNames={tagNames}
          onTagNamesChange={setTagNames}
          existingTags={existingTags}
          slug={slug}
          onSlugChange={(next) => {
            setSlugTouched(true);
            setSlug(next);
          }}
          demoUrl={demoUrl}
          onDemoUrlChange={setDemoUrl}
          repoUrl={repoUrl}
          onRepoUrlChange={setRepoUrl}
          status={status}
          onStatusChange={setStatus}
          onDelete={isEdit ? handleDelete : undefined}
        />
      </div>
    </form>
  );
}
