'use client';

import { useRef } from 'react';
import {
  AlertCircle,
  DocAdd,
  EyeOff,
  Gallery,
  Globe,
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
}

/**
 * Markdown ソースコードを直接編集するための等幅テキストエディタ。
 * 独自構文（コールアウト・OGP カード・YouTube・スポイラー・R2 画像・脚注）の
 * クイック挿入バーを Arc `ButtonGroup` で提供する。
 *
 * @param props 現在の Markdown 文字列・変更ハンドラ・モーダル起動ハンドラ
 * @returns Markdown ソースエディタ JSX 要素
 */
export function MarkdownSourceEditor({
  value,
  onChange,
  onOpenModal,
  minHeight = 360,
  placeholder = 'Markdown を直接入力できます...',
}: MarkdownSourceEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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

  return (
    <div className="flex flex-col">
      <div
        role="toolbar"
        aria-label="Markdown 構文挿入バー"
        className="flex flex-wrap items-center gap-2 rounded-t-[calc(var(--radius-panel)-1px)] border-b border-(--border) bg-(--surface-muted) px-3 py-2"
      >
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

      <textarea
        ref={textareaRef}
        aria-label="Markdown ソース"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        className="w-full resize-y bg-transparent p-5 font-mono text-(--foreground)"
        style={{
          minHeight,
          fontSize: 'var(--text-field)',
          lineHeight: 1.7,
        }}
      />
    </div>
  );
}
