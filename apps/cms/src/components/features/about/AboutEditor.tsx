'use client';

import { useState, useTransition } from 'react';
import type { Page } from '@hcbnet/types';
import { Save } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import { savePageAction } from '@/lib/cms/actions';
import { formatDateTimeJa } from '@/lib/cms/types';

export interface AboutEditorProps {
  initialPage: Page | null;
}

/**
 * 固定ページ `about` のタイトルと Markdown 本文を Tiptap 3 / ライブプレビュー付きで
 * 編集・保存するコンポーネント。
 *
 * @param props DB から取得した既存の `about` ページレコード
 * @returns About 編集フォーム JSX 要素
 */
export function AboutEditor({ initialPage }: AboutEditorProps) {
  const [title, setTitle] = useState(initialPage?.title ?? 'About');
  const [contentMd, setContentMd] = useState(initialPage?.content_md ?? '');
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    initialPage?.updated_at ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  /**
   * 固定ページ `about` を Upsert 保存する。
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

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

      setUpdatedAt(result.data.updated_at);
      toast({
        type: 'success',
        title: 'About ページを保存しました',
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {error ? (
        <Alert tone="danger" title="保存エラー" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <section className="rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-5">
        <Input
          label="ページタイトル"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="About"
          required
        />
      </section>

      <DynamicRichEditor
        label="プロフィール・自己紹介本文"
        value={contentMd}
        onChange={setContentMd}
        mediaFolder="about"
        defaultMode="split"
        minHeight={440}
      />

      <div className="flex flex-col gap-3 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-4 sm:flex-row sm:items-center sm:justify-between">
        <p
          className="tabular-nums text-(--text-muted)"
          style={{ fontSize: 'var(--text-xs)' }}
        >
          最終更新: {formatDateTimeJa(updatedAt)}
        </p>

        <Button type="submit" variant="primary" size="md" loading={isPending}>
          <span className="inline-flex items-center gap-2">
            <Save size={16} aria-hidden="true" />
            <span>About を保存</span>
          </span>
        </Button>
      </div>
    </form>
  );
}
