'use client';

import { useState } from 'react';
import { Gallery, Trash } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import {
  FileDropzone,
  type FileDropzoneItem,
} from '@/components/arc/file-dropzone/file-dropzone';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  CLIENT_MAX_MEDIA_FILE_SIZE_BYTES,
  MEDIA_FILE_ACCEPT,
  uploadMediaFile,
} from '@/lib/media/folders';
import { MediaPickerDialog } from './MediaPickerDialog';
import styles from './ImageUploadField.module.css';

export interface ImageUploadFieldProps {
  /** フィールドラベル */
  label: string;
  /** 現在の画像 URL */
  value: string;
  /** URL 変更時のコールバック */
  onChange: (nextUrl: string) => void;
  /** R2 の保存先プレフィックスフォルダ（例: `'girls'`, `'gadgets'`） */
  folder?: string;
  /** プレビュー枠のアスペクト比（既定: `'16/9'`） */
  aspectRatio?: '16/9' | '1/1';
  /** プレビュー画像のフィット方式（既定: `'1/1'` 時は `'contain'`、それ以外は `'cover'`） */
  imageFit?: 'cover' | 'contain';
  /** ドロップゾーン内の見出し文言 */
  dropzoneLabel?: string;
  /** フィールド下部の補足説明 */
  description?: string;
  /** URL 直接入力欄のプレースホルダー */
  placeholder?: string;
  /** URL 直接入力時の必須属性 */
  required?: boolean;
}

/**
 * 記事エディタのカバー画像設定と統一した画像選択・アップロードフィールド。
 * 未設定時は `FileDropzone` を表示し、クリックで R2 メディア選択ダイアログを開き、
 * ファイルドロップ時は指定フォルダへ直接アップロードする。設定後は指定アスペクト比でプレビューする。
 *
 * @param props ラベル・現在URL・変更ハンドラ・保存先フォルダ・アスペクト比設定
 * @returns 画像選択フィールド JSX 要素
 */
export function ImageUploadField({
  label,
  value,
  onChange,
  folder = 'uploads',
  aspectRatio = '16/9',
  imageFit,
  dropzoneLabel = '画像を追加',
  description,
  placeholder = 'https://media.example.com/...',
  required = false,
}: ImageUploadFieldProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showUrlField, setShowUrlField] = useState(false);
  const { toast } = useToastStack();

  const resolvedFit = imageFit ?? (aspectRatio === '1/1' ? 'contain' : 'cover');

  /**
   * FileDropzone へドロップされた画像を R2 の指定フォルダへアップロードし、URL を反映する。
   *
   * @param item アップロード対象アイテム
   * @param options 進捗通知コールバックおよび AbortSignal
   */
  async function handleDropzoneUpload(
    item: FileDropzoneItem,
    options: { onProgress: (percent: number) => void; signal: AbortSignal },
  ) {
    if (!item.file) {
      throw new Error('ファイルが見つかりません。');
    }

    options.onProgress(20);
    const uploaded = await uploadMediaFile(item.file, folder, {
      signal: options.signal,
    });
    options.onProgress(100);
    onChange(uploaded.url);
    toast({
      type: 'success',
      title: '画像をアップロードしました',
      description: uploaded.key,
    });
  }

  /**
   * FileDropzone のトリガーボタンクリック時に OS のファイルダイアログではなく
   * R2 メディア選択ダイアログを開く。
   *
   * @param event キャプチャフェーズのクリックイベント
   */
  function handleDropzoneClickCapture(
    event: React.MouseEvent<HTMLDivElement>,
  ) {
    const target = event.target as HTMLElement | null;
    const triggerButton = target?.closest('button');
    if (triggerButton && !triggerButton.closest('ul')) {
      event.preventDefault();
      event.stopPropagation();
      setPickerOpen(true);
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.labelRow}>
        <span className={styles.label}>{label}</span>
        <button
          type="button"
          className={styles.urlToggle}
          onClick={() => setShowUrlField((prev) => !prev)}
        >
          {showUrlField ? 'URL入力を隠す' : 'URLを直接入力'}
        </button>
      </div>

      {value ? (
        <div className={styles.previewBox}>
          <div className={styles.previewFrame} data-aspect={aspectRatio}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={`${label}のプレビュー`}
              className={styles.previewImage}
              data-fit={resolvedFit}
            />
          </div>
          <div className={styles.actions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPickerOpen(true)}
            >
              <span className="inline-flex items-center gap-1.5">
                <Gallery size={14} aria-hidden="true" />
                <span>画像を変更</span>
              </span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`${label}を削除`}
              onClick={() => onChange('')}
            >
              <Trash size={14} aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : (
        <div
          className={styles.dropzoneWrap}
          onClickCapture={handleDropzoneClickCapture}
        >
          <FileDropzone
            accept={MEDIA_FILE_ACCEPT}
            multiple={false}
            maxFiles={1}
            maxSize={CLIENT_MAX_MEDIA_FILE_SIZE_BYTES}
            label={dropzoneLabel}
            description="クリックで選択、または画像をドロップ"
            note={`保存先: ${folder}/`}
            dropLabel="ここにドロップしてアップロード"
            onUpload={handleDropzoneUpload}
          />
        </div>
      )}

      {showUrlField ? (
        <Input
          label={`${label} URL`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
        />
      ) : null}

      {description ? <p className={styles.description}>{description}</p> : null}

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(url) => onChange(url)}
        folder={folder}
      />
    </div>
  );
}
