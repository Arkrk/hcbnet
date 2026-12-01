'use client';

import type { Tag } from '@hcbnet/types';
import { TagInput } from '@/components/arc/tag-input/tag-input';

export interface TechStackTagInputProps {
  value: string[];
  onChange: (nextTags: string[]) => void;
  existingTags: Tag[];
}

/**
 * Works（制作実績）用の使用技術スタックタグ入力コンポーネント。
 * Arc UI `TagInput` と既存の登録済みタグからのワンクリック追加を提供する。
 *
 * @param props 現在のタグ名配列・変更ハンドラ・既存タグ候補一覧
 * @returns 技術スタック入力 JSX 要素
 */
export function TechStackTagInput({
  value,
  onChange,
  existingTags,
}: TechStackTagInputProps) {
  const suggestions = existingTags.filter(
    (tag) => !value.some((v) => v.toLowerCase() === tag.name.toLowerCase()),
  );

  return (
    <div className="flex flex-col gap-2">
      <TagInput
        label="使用技術スタック（タグ）"
        value={value}
        onValueChange={onChange}
        placeholder="例: Next.js, TypeScript, Astro（Enter で追加）"
        description="Enter またはカンマで複数タグを追加できます。"
      />

      {suggestions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="text-(--text-muted)"
            style={{ fontSize: 'var(--text-xs)' }}
          >
            登録済みタグ:
          </span>
          {suggestions.slice(0, 12).map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => onChange([...value, tag.name])}
              className="rounded-[var(--radius-pill)] border border-(--border) bg-(--surface-muted) px-2.5 py-0.5 text-(--text-secondary) transition-colors hover:border-(--border-strong) hover:text-(--foreground)"
              style={{ fontSize: 'var(--text-xs)' }}
            >
              + {tag.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
