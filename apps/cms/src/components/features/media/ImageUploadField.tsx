'use client';

import { useState } from 'react';
import { Gallery, X } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { Input } from '@/components/arc/input/input';
import { MediaPickerDialog } from './MediaPickerDialog';

export interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  folder?: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
}

/**
 * URL 入力と Cloudflare R2 ピッカー／アップロード、およびライブ画像プレビューを備えた
 * フォーム用画像フィールドコンポーネント。
 * 説明文をボタン行の下に配置することで、入力欄と「R2 から選択」ボタンのベースラインを完全に揃える。
 *
 * @param props ラベル・現在URL・変更ハンドラ・保存先フォルダ・補足説明
 * @returns 画像アップロードフィールド JSX 要素
 */
export function ImageUploadField({
  label,
  value,
  onChange,
  folder = 'uploads',
  description,
  placeholder = 'https://media.example.com/...',
  required = false,
}: ImageUploadFieldProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <Input
            label={label}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            required={required}
          />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setPickerOpen(true)}
          >
            <span className="inline-flex items-center gap-1.5">
              <Gallery size={16} aria-hidden="true" />
              <span>R2 から選択</span>
            </span>
          </Button>
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-md"
              aria-label="画像をクリア"
              onClick={() => onChange('')}
            >
              <X size={16} aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      {description ? (
        <p
          className="text-(--text-muted)"
          style={{ fontSize: 'var(--text-xs)' }}
        >
          {description}
        </p>
      ) : null}

      {value ? (
        <div className="mt-1 overflow-hidden rounded-[var(--radius-panel)] border border-(--border) bg-(--surface-muted) p-2">
          <div className="aspect-[16/9] max-h-56 w-full overflow-hidden rounded-[calc(var(--radius-panel)-8px)] bg-(--surface)">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={`${label}のプレビュー`}
              className="h-full w-full object-contain"
            />
          </div>
        </div>
      ) : null}

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(url) => onChange(url)}
        folder={folder}
      />
    </div>
  );
}
