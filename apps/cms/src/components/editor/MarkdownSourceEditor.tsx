'use client';

import type { CSSProperties } from 'react';
import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  CarouselH,
  DocAdd,
  EyeOff,
  Gallery,
  Globe,
  Grid,
  Video,
} from 'reicon-react';
import { ButtonGroup } from '@/components/arc/button-group/button-group';
import type { InsertModalKind } from './BlockInsertModals';

export interface MarkdownSourceEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  onOpenModal: (modal: InsertModalKind) => void;
  minHeight?: number;
  placeholder?: string;
  variant?: 'embedded' | 'document';
  isMobile?: boolean;
}

/**
 * Markdown ソースコードを直接編集するための等幅テキストエディタ。
 * `document` モードでは他の表示モード（リッチ／プレビュー）と同様に本文全体へ自動伸長させ、
 * 親のスクロールコンテナでシームレスにスクロールできるようにする。
 * PC 環境ではツールバーを表示せず執筆に集中させ、モバイル環境では下部フローティングの
 * 横スクロール式クイック挿入バーを提供する。
 *
 * @param props 現在の Markdown 文字列・変更ハンドラ・モーダル起動ハンドラ・表示設定
 * @returns Markdown ソースエディタ JSX 要素
 */
export function MarkdownSourceEditor({
  value,
  onChange,
  onOpenModal,
  minHeight = 360,
  placeholder = 'Markdown を直接入力できます...',
  variant = 'embedded',
  isMobile = false,
}: MarkdownSourceEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // `field-sizing: content` 非対応ブラウザでも document モードのソース入力欄を本文量に応じて伸長させる
  useEffect(() => {
    if (variant !== 'document') {
      return;
    }
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    const supportsFieldSizing =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('field-sizing', 'content');
    if (supportsFieldSizing) {
      return;
    }

    /**
     * テキストエリアの高さを内容に合わせて再計算する。
     */
    function syncHeight() {
      if (!el) {
        return;
      }
      el.style.height = 'auto';
      el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
    }

    syncHeight();
    window.addEventListener('resize', syncHeight);
    return () => {
      window.removeEventListener('resize', syncHeight);
    };
  }, [value, minHeight, variant]);

  /**
   * 現在のカーソル位置へ任意の Markdown スニペットを挿入する。
   *
   * @param snippet 挿入する Markdown テキスト
   */
  function insertSnippet(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      onChange(value ? `${value}\n\n${snippet}` : snippet);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${snippet}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  const floatingWrapperClass =
    variant === 'document'
      ? 'fixed inset-x-0 z-25 flex justify-center pointer-events-none'
      : 'sticky bottom-2 z-20 mx-2 mb-2 flex justify-center pointer-events-none';

  const floatingWrapperStyle: CSSProperties | undefined =
    variant === 'document'
      ? {
          bottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(0.75rem, env(safe-area-inset-right, 0px))',
        }
      : undefined;

  const textareaStyle: CSSProperties =
    variant === 'document'
      ? {
          minHeight,
          fontSize: 'var(--text-field)',
          lineHeight: 1.7,
          fieldSizing: 'content',
          overflow: 'hidden',
        }
      : {
          minHeight,
          fontSize: 'var(--text-field)',
          lineHeight: 1.7,
        };

  return (
    <div className="relative flex flex-col">
      <textarea
        ref={textareaRef}
        aria-label="Markdown ソース"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        className={
          variant === 'document'
            ? isMobile
              ? 'w-full resize-none bg-transparent pb-[5.5rem] font-mono text-(--foreground) placeholder:text-(--text-muted)'
              : 'w-full resize-none bg-transparent font-mono text-(--foreground) placeholder:text-(--text-muted)'
            : 'w-full resize-y bg-transparent p-5 font-mono text-(--foreground) placeholder:text-(--text-muted)'
        }
        style={textareaStyle}
      />

      {isMobile ? (
        <div className={floatingWrapperClass} style={floatingWrapperStyle}>
          <div
            role="toolbar"
            aria-label="Markdown 構文挿入バー"
            className="cms-mobile-floating-toolbar pointer-events-auto flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain rounded-[var(--radius-panel)] border border-(--border) bg-(--surface-raised) px-2.5 py-2"
            style={{
              boxShadow: 'var(--shadow-floating)',
            }}
          >
            <div className="shrink-0">
              <ButtonGroup
                label="メディア・ブロック挿入"
                size="sm"
                items={[
                  {
                    id: 'image',
                    label: 'R2 画像',
                    icon: <Gallery size={15} aria-hidden="true" />,
                    onSelect: () => onOpenModal('image'),
                  },
                  {
                    id: 'callout',
                    label: 'コールアウト',
                    icon: <AlertCircle size={15} aria-hidden="true" />,
                    onSelect: () => onOpenModal('callout'),
                  },
                  {
                    id: 'linkCard',
                    label: 'リンクカード',
                    icon: <Globe size={15} aria-hidden="true" />,
                    onSelect: () => onOpenModal('linkCard'),
                  },
                  {
                    id: 'youtube',
                    label: 'YouTube',
                    icon: <Video size={15} aria-hidden="true" />,
                    onSelect: () => onOpenModal('youtube'),
                  },
                ]}
                menu={{
                  label: 'その他の構文を挿入',
                  items: [
                    {
                      id: 'gridGallery',
                      label: 'グリッドギャラリー',
                      icon: <Grid size={15} aria-hidden="true" />,
                      onSelect: () => onOpenModal('gridGallery'),
                    },
                    {
                      id: 'carouselGallery',
                      label: 'カルーセルギャラリー',
                      icon: <CarouselH size={15} aria-hidden="true" />,
                      onSelect: () => onOpenModal('carouselGallery'),
                    },
                    {
                      id: 'blockSpoiler',
                      label: 'スポイラーブロック',
                      icon: <EyeOff size={15} aria-hidden="true" />,
                      onSelect: () => onOpenModal('blockSpoiler'),
                    },
                    {
                      id: 'inlineSpoiler',
                      label: 'インラインスポイラー (:spoiler)',
                      icon: <EyeOff size={15} aria-hidden="true" />,
                      onSelect: () => insertSnippet(':spoiler[隠したいテキスト]'),
                    },
                    {
                      id: 'footnote',
                      label: '脚注を挿入 ([^1])',
                      icon: <DocAdd size={15} aria-hidden="true" />,
                      onSelect: () => onOpenModal('footnote'),
                    },
                  ],
                }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
