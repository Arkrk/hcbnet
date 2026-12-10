'use client';

import { useState } from 'react';
import type {
  Category,
  CategoryType,
  PostStatus,
  PostType,
  Tag,
} from '@hcbnet/types';
import { Gallery, Trash, X } from 'reicon-react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Input } from '@/components/arc/input/input';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';
import { Textarea } from '@/components/arc/textarea/textarea';
import { MediaPickerDialog } from '@/components/features/media/MediaPickerDialog';
import { DeleteConfirmButton } from '@/components/layout/DeleteConfirmButton';
import { formatDateTimeJa } from '@/lib/cms/types';
import { CategorySelect } from './CategorySelect';
import styles from './PostEditorWorkspace.module.css';
import { TechStackTagInput } from './TechStackTagInput';

export interface PostSettingsPaneProps {
  id: string;
  paneState: 'auto' | 'open' | 'closed';
  isVisuallyOpen: boolean;
  onClose: () => void;
  type: PostType;
  isEdit: boolean;
  updatedAt: string | null;
  coverImageUrl: string;
  onCoverImageUrlChange: (url: string) => void;
  excerpt: string;
  onExcerptChange: (next: string) => void;
  categoryId: string | null;
  onCategoryIdChange: (next: string | null) => void;
  categories: Category[];
  onCategoryCreated: (created: Category) => void;
  tagNames: string[];
  onTagNamesChange: (next: string[]) => void;
  existingTags: Tag[];
  slug: string;
  onSlugChange: (next: string) => void;
  demoUrl: string;
  onDemoUrlChange: (next: string) => void;
  repoUrl: string;
  onRepoUrlChange: (next: string) => void;
  status: PostStatus;
  onStatusChange: (next: PostStatus) => void;
  onDelete?: () => Promise<void>;
}

const PUBLISH_STATUS_OPTIONS: Array<{ value: PostStatus; label: string }> = [
  { value: 'draft', label: '下書き' },
  { value: 'published', label: '公開' },
];

/**
 * 記事エディタ右側に配置する「公開・記事設定」ペイン。
 * 広幅ではインラインの右列としてドック表示され、ビューポート幅を狭めると
 * 同一 DOM ノードのままシームレスにサイドピーク表示へ移行する（Arc `Drawer` 不使用）。
 *
 * @param props 開閉状態・記事メタデータ値と変更ハンドラ・削除コールバック
 * @returns 公開・記事設定ペイン JSX 要素
 */
export function PostSettingsPane({
  id,
  paneState,
  isVisuallyOpen,
  onClose,
  type,
  isEdit,
  updatedAt,
  coverImageUrl,
  onCoverImageUrlChange,
  excerpt,
  onExcerptChange,
  categoryId,
  onCategoryIdChange,
  categories,
  onCategoryCreated,
  tagNames,
  onTagNamesChange,
  existingTags,
  slug,
  onSlugChange,
  demoUrl,
  onDemoUrlChange,
  repoUrl,
  onRepoUrlChange,
  status,
  onStatusChange,
  onDelete,
}: PostSettingsPaneProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showUrlField, setShowUrlField] = useState(false);

  const isPublished = status === 'published';

  return (
    <>
      <aside
        id={id}
        aria-label="公開・記事設定"
        aria-hidden={!isVisuallyOpen}
        inert={!isVisuallyOpen}
        data-pane-state={paneState}
        className={styles.settingsPane}
      >
        <div className={styles.settingsInner}>
          <div className={styles.settingsHeader}>
            <h2 className={styles.settingsTitle}>公開・記事設定</h2>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="公開設定を閉じる"
              onClick={onClose}
            >
              <X size={15} aria-hidden="true" />
            </Button>
          </div>

          <div className={styles.settingsBody}>
            {/* カバー画像 */}
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabelRow}>
                <span className={styles.fieldLabel}>カバー画像</span>
                <button
                  type="button"
                  onClick={() => setShowUrlField((prev) => !prev)}
                  className="text-(--text-muted) transition-colors hover:text-(--foreground)"
                  style={{ fontSize: 'var(--text-xs)' }}
                >
                  {showUrlField ? 'URL入力を隠す' : 'URLを直接入力'}
                </button>
              </div>

              {coverImageUrl ? (
                <div className={styles.coverPreviewBox}>
                  <div className={styles.coverPreviewFrame}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverImageUrl}
                      alt="カバー画像のプレビュー"
                      className={styles.coverPreviewImg}
                    />
                  </div>
                  <div className={styles.coverActions}>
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
                      aria-label="カバー画像を削除"
                      onClick={() => onCoverImageUrlChange('')}
                    >
                      <Trash size={14} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.coverDropButton}
                  onClick={() => setPickerOpen(true)}
                >
                  <Gallery size={18} aria-hidden="true" />
                  <span>カバー画像を追加</span>
                </button>
              )}

              {showUrlField ? (
                <Input
                  label="カバー画像 URL"
                  value={coverImageUrl}
                  onChange={(event) => onCoverImageUrlChange(event.target.value)}
                  placeholder="https://media.example.com/..."
                />
              ) : null}
            </div>

            {/* 説明（抜粋・概要） */}
            <Textarea
              label="説明"
              rows={3}
              value={excerpt}
              onChange={(event) => onExcerptChange(event.target.value)}
              placeholder="記事の説明（任意・一覧や OGP に使用）"
            />

            {/* カテゴリ または Works タグ */}
            {type === 'work' ? (
              <TechStackTagInput
                value={tagNames}
                onChange={onTagNamesChange}
                existingTags={existingTags}
              />
            ) : (
              <CategorySelect
                type={type as CategoryType}
                categories={categories}
                value={categoryId}
                onChange={onCategoryIdChange}
                onCategoryCreated={onCategoryCreated}
                compact
              />
            )}

            {/* スラッグ */}
            <Input
              label="スラッグ"
              value={slug}
              onChange={(event) => onSlugChange(event.target.value)}
              placeholder="記事のスラッグ（任意）"
              description="空欄時はタイトルから自動生成されます。"
            />

            {/* Works 専用 URL */}
            {type === 'work' ? (
              <div className="flex flex-col gap-4">
                <Input
                  label="デモサイト URL（任意）"
                  type="url"
                  value={demoUrl}
                  onChange={(event) => onDemoUrlChange(event.target.value)}
                  placeholder="https://example.com"
                />
                <Input
                  label="GitHub リポジトリ URL（任意）"
                  type="url"
                  value={repoUrl}
                  onChange={(event) => onRepoUrlChange(event.target.value)}
                  placeholder="https://github.com/username/repo"
                />
              </div>
            ) : null}

            {/* 公開ステータス */}
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabelRow}>
                <span className={styles.fieldLabel}>公開ステータス</span>
                <Badge tone={isPublished ? 'success' : 'neutral'} dot>
                  {isPublished ? '公開' : '下書き'}
                </Badge>
              </div>
              <SegmentedControl
                label="公開ステータス"
                fullWidth
                options={PUBLISH_STATUS_OPTIONS}
                value={status}
                onValueChange={(next) => onStatusChange(next as PostStatus)}
              />
            </div>
          </div>

          {isEdit ? (
            <div className={styles.settingsFooter}>
              <span
                className="tabular-nums text-(--text-muted)"
                style={{ fontSize: 'var(--text-xs)' }}
              >
                更新: {formatDateTimeJa(updatedAt)}
              </span>

              {onDelete ? (
                <DeleteConfirmButton
                  confirmTitle="この投稿を削除しますか？"
                  size="sm"
                  onConfirm={onDelete}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </aside>

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(url) => onCoverImageUrlChange(url)}
        folder="covers"
        title="カバー画像を選択・アップロード"
      />
    </>
  );
}
