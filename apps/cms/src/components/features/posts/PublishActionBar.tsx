'use client';

import type { PostStatus } from '@hcbnet/types';
import { Save, Trash } from 'reicon-react';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph';
import { Switch } from '@/components/arc/switch/switch';

export interface PublishActionBarProps {
  status: PostStatus;
  onStatusChange: (nextStatus: PostStatus) => void;
  saving: boolean;
  isEdit: boolean;
  onDelete?: () => Promise<void>;
}

/**
 * 投稿フォーム下部に配置する公開ステータス切替・保存・削除アクションバー。
 * 1画面につき primary ボタンを保存アクション1つのみに絞る。
 *
 * @param props 公開ステータス・切替ハンドラ・保存中フラグ・削除ハンドラ
 * @returns 公開アクションバー JSX 要素
 */
export function PublishActionBar({
  status,
  onStatusChange,
  saving,
  isEdit,
  onDelete,
}: PublishActionBarProps) {
  const isPublished = status === 'published';

  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <Switch
          label={isPublished ? '公開状態' : '下書き'}
          checked={isPublished}
          onCheckedChange={(checked) =>
            onStatusChange(checked ? 'published' : 'draft')
          }
        />
        <Badge tone={isPublished ? 'success' : 'neutral'} dot>
          {isPublished ? '公開' : '下書き'}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {isEdit && onDelete ? (
          <ConfirmMorph
            label="削除"
            icon={<Trash size={15} aria-hidden="true" />}
            prompt="この投稿を削除しますか？"
            confirmLabel="削除する"
            cancelLabel="やめる"
            pendingLabel="削除中"
            doneLabel="削除済み"
            errorLabel="失敗"
            onConfirm={onDelete}
          />
        ) : null}

        <Button type="submit" variant="primary" size="md" loading={saving}>
          <span className="inline-flex items-center gap-2">
            <Save size={16} aria-hidden="true" />
            <span>{isPublished ? '公開して保存' : '下書きを保存'}</span>
          </span>
        </Button>
      </div>
    </div>
  );
}
