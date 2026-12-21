'use client';

import { useState } from 'react';
import { Trash } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';

export interface DeleteConfirmDialogProps {
  /** ダイアログの開閉状態 */
  open: boolean;
  /** 開閉状態変更時のコールバック */
  onOpenChange: (open: boolean) => void;
  /** 確認ダイアログのタイトル（例: 「テスト記事」を削除しますか？） */
  title: string;
  /** 確認ダイアログの補足説明 */
  description?: string;
  /** 削除確定ボタンのラベル（既定: 「削除する」） */
  confirmLabel?: string;
  /** 削除確定時に実行される非同期コールバック */
  onConfirm: () => Promise<void>;
}

/**
 * ドロップダウンメニューの「削除」項目などから呼び出す共通の削除確認ダイアログ。
 * 削除実行中の誤閉鎖を抑止し、失敗時はダイアログ内へインラインエラーを表示する。
 *
 * @param props 開閉状態・タイトル・説明・削除確定ハンドラ
 * @returns 削除確認ダイアログ JSX 要素
 */
export function DeleteConfirmDialog({
  open,
  onOpenChange,
  title,
  description = 'この操作は取り消せません。本当に削除してもよろしいですか？',
  confirmLabel = '削除する',
  onConfirm,
}: DeleteConfirmDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * 削除処理中の誤閉鎖を防ぎつつ開閉状態を更新する。
   *
   * @param nextOpen 次の開閉状態
   */
  function handleOpenChange(nextOpen: boolean) {
    if (deleting) {
      return;
    }
    if (!nextOpen) {
      setError(null);
    }
    onOpenChange(nextOpen);
  }

  /**
   * 削除コールバックを実行し、成功時にダイアログを閉じる。
   */
  async function handleConfirm() {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '削除に失敗しました。時間をおいて再度お試しください。',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent title={title} description={description}>
        <div className="flex flex-col gap-3">
          {error ? (
            <Alert tone="danger" title="削除エラー">
              {error}
            </Alert>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={deleting}
              onClick={() => handleOpenChange(false)}
            >
              キャンセル
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={deleting}
              onClick={() => void handleConfirm()}
            >
              <Trash size={14} aria-hidden="true" />
              <span>{confirmLabel}</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
