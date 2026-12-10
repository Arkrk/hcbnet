'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import type { Page } from '@hcbnet/types';
import { Alert } from '@/components/arc/alert/alert';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import {
  countEditorCharacters,
  type EditorViewMode,
} from '@/components/editor/editor-types';
import { EditorModeSwitch } from '@/components/editor/EditorModeSwitch';
import { PostEditorHeader } from '@/components/features/posts/PostEditorHeader';
import styles from '@/components/features/posts/PostEditorWorkspace.module.css';
import { savePageAction } from '@/lib/cms/actions';

export interface AboutEditorProps {
  initialPage: Page | null;
}

/**
 * 未保存変更の判定用に About ページの入力スナップショット文字列を生成する。
 *
 * @param values 比較対象のタイトルと Markdown 本文
 * @returns シリアライズ文字列
 */
function serializeAboutSnapshot(values: {
  title: string;
  contentMd: string;
}): string {
  return JSON.stringify(values);
}

/**
 * 固定ページ `about` の集中執筆型エディタコンポーネント。
 * 記事エディタ（`PostForm`）と共通のヘッダーバー・枠線なし執筆キャンバス・
 * 下部バー（左: モード切替 / 右: 文字数カウント）・`⌘S`/`Ctrl+S` 保存ショートカットを用いてタイトルと本文を編集する。
 *
 * @param props DB から取得した既存の `about` ページレコード
 * @returns About 編集ワークスペース JSX 要素
 */
export function AboutEditor({ initialPage }: AboutEditorProps) {
  const { toast } = useToastStack();

  const [hasPersistedPage, setHasPersistedPage] = useState(
    Boolean(initialPage),
  );
  const [mode, setMode] = useState<EditorViewMode>('rich');
  const [title, setTitle] = useState(initialPage?.title ?? 'About');
  const [contentMd, setContentMd] = useState(initialPage?.content_md ?? '');
  const [characterCount, setCharacterCount] = useState<number>(() =>
    countEditorCharacters(initialPage?.content_md ?? ''),
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const initialSnapshot = useMemo(
    () =>
      serializeAboutSnapshot({
        title: initialPage?.title ?? 'About',
        contentMd: initialPage?.content_md ?? '',
      }),
    [initialPage],
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(initialSnapshot);

  const formRef = useRef<HTMLFormElement>(null);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const focusEditorRef = useRef<(() => void) | null>(null);

  // ⌘S / Ctrl+S でフォーム保存を実行するショートカット
  useEffect(() => {
    /**
     * Cmd+S / Ctrl+S で About ページを保存する。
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
    () => serializeAboutSnapshot({ title, contentMd }),
    [title, contentMd],
  );
  const hasUnsavedChanges = currentSnapshot !== savedSnapshot;

  /**
   * タイトル変更時に改行を除去して 1 行の見出しとして反映する。
   *
   * @param nextTitle 新しいタイトル文字列
   */
  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle.replace(/\r?\n/g, ''));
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
   * Markdown 本文更新時に状態を反映する。
   *
   * @param nextMarkdown 更新後の Markdown 文字列
   */
  const handleContentChange = useCallback((nextMarkdown: string) => {
    setContentMd(nextMarkdown);
  }, []);

  /**
   * 固定ページ `about` を Upsert 保存する。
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
      const result = await savePageAction({
        slug: 'about',
        title,
        content_md: contentMd,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setHasPersistedPage(true);
      setSavedSnapshot(
        serializeAboutSnapshot({
          title: result.data.title,
          contentMd,
        }),
      );

      toast({
        type: 'success',
        title: 'About ページを保存しました',
      });
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={styles.shell}>
      <h1 className="sr-only">About ページを編集</h1>

      <PostEditorHeader
        sectionLabel="About"
        title={title}
        status="published"
        saving={isPending}
        isEdit={hasPersistedPage}
        hasUnsavedChanges={hasUnsavedChanges}
      />

      <div className={styles.workspace}>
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
                aria-label="ページタイトル"
                rows={1}
                value={title}
                onChange={(event) => handleTitleChange(event.target.value)}
                onKeyDown={handleTitleKeyDown}
                placeholder="タイトルを入力…"
                className={styles.titleInput}
              />

              <DynamicRichEditor
                label="プロフィール・自己紹介本文"
                value={contentMd}
                onChange={handleContentChange}
                mediaFolder="about"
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
      </div>
    </form>
  );
}
