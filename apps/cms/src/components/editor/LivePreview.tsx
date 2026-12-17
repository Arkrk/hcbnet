'use client';

import { useEffect, useRef, useState } from 'react';
import { initMarkdownInteractions } from '@hcbnet/markdown/client';
import { Alert } from '@/components/arc/alert/alert';
import { Skeleton } from '@/components/arc/skeleton/skeleton';

export interface LivePreviewProps {
  markdown: string;
  minHeight?: number;
  variant?: 'embedded' | 'document';
}

/**
 * `/api/markdown/preview` を介して共通 `@hcbnet/markdown` パイプラインの変換結果を
 * 公開サイトと同一の `.md-content` スタイルで表示するライブプレビューコンポーネント。
 * カルーセルやスポイラーが含まれる場合は共通クライアントスクリプトでインタラクションを有効化する。
 *
 * @param props プレビュー対象の Markdown 文字列・最小高さ・表示バリアント
 * @returns ライブプレビューパネル JSX 要素
 */
export function LivePreview({
  markdown,
  minHeight = 360,
  variant = 'embedded',
}: LivePreviewProps) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState<{
    source: string;
    html: string;
    error: string | null;
  }>({
    source: '',
    html: '',
    error: null,
  });

  const hasContent = Boolean(markdown.trim());

  useEffect(() => {
    if (!hasContent) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/markdown/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ markdown, resolveOgp: true }),
          signal: controller.signal,
        });

        const data = (await response.json().catch(() => null)) as
          | { html?: string; error?: string }
          | null;

        if (!response.ok || typeof data?.html !== 'string') {
          setRendered({
            source: markdown,
            html: '',
            error: data?.error ?? 'プレビューの生成に失敗しました。',
          });
          return;
        }
        setRendered({
          source: markdown,
          html: data.html,
          error: null,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setRendered({
          source: markdown,
          html: '',
          error: 'プレビュー API への通信に失敗しました。',
        });
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasContent, markdown]);

  // 変換 HTML が更新されたタイミングでカルーセル・スポイラーのイベントと状態同期を初期化する
  useEffect(() => {
    const container = previewRef.current;
    if (!container || !rendered.html) {
      return;
    }
    return initMarkdownInteractions(container);
  }, [rendered.html]);

  if (!hasContent) {
    return (
      <div
        className={
          variant === 'document'
            ? 'py-4 text-(--text-muted)'
            : 'flex items-center justify-center p-8 text-(--text-muted)'
        }
        style={{ minHeight, fontSize: 'var(--text-sm)' }}
      >
        本文を入力すると、公開サイトと同じスタイルでプレビューが表示されます。
      </div>
    );
  }

  if (rendered.error && rendered.source === markdown) {
    return (
      <div className={variant === 'document' ? 'py-2' : 'p-4'}>
        <Alert tone="danger" title="プレビュー生成エラー">
          {rendered.error}
        </Alert>
      </div>
    );
  }

  const isStale = rendered.source !== markdown;

  return (
    <div
      className={variant === 'document' ? 'relative' : 'relative p-5'}
      style={{ minHeight }}
    >
      {isStale ? (
        <div className="mb-3">
          <Skeleton label="プレビューを更新中" lines={2} />
        </div>
      ) : null}
      <div
        ref={previewRef}
        className="md-content"
        dangerouslySetInnerHTML={{ __html: rendered.html }}
      />
    </div>
  );
}
