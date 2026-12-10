'use client';

import { useState } from 'react';
import { Trash } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button, type ButtonSize } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';

export interface DeleteConfirmButtonProps {
  /** 確認ダイアログのタイトル（例: 「テスト記事」を削除しますか？） */
  confirmTitle: string;
  /** 確認ダイアログの補足説明 */
  confirmDescription?: string;
  /** 削除ボタンのラベル（既定: 「削除」） */
  label?: string;
  /** 確認ダイアログ内の実行ボタンラベル（既定: 「削除する」） */
  confirmLabel?: string;
  /** トリガーボタンのサイズ（既定: `"sm"`） */
  size?: ButtonSize;
  /** ボタン無効化フラグ */
  disabled?: boolean;
  /** 削除確定時に実行される非同期コールバック */
  onConfirm: () => Promise<void>;
}

/**
 * Arc UI `Button`（`variant="danger"`）と確認用 `Dialog` を組み合わせた
 * 共通の削除ボタンコンポーネント。
 * 誤操作による即時削除を防ぎつつ、確認ダイアログ内でローディングおよびインラインエラーを表示する。
 *
 * @param props 確認タイトル・説明・ボタン設定・削除ハンドラ
 * @returns 削除ボタンおよび確認ダイアログ JSX 要素
 */
export function DeleteConfirmButton({
  confirmTitle,
  confirmDescription = 'この操作は取り消せません。本当に削除してもよろしいですか？',
  label = '削除',
  confirmLabel = '削除する',
  size = 'sm',
  disabled = false,
  onConfirm,
}: DeleteConfirmButtonProps) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * 削除確認ダイアログを開く。
   */
  function handleOpen() {
    setError(null);
    setOpen(true);
  }

  /**
   * ダイアログ開閉状態を更新する（削除処理中は誤閉鎖を抑止する）。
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
    setOpen(nextOpen);
  }

  /**
   * 削除処理を実行し、完了後にダイアログを閉じる。失敗時はダイアログ内にエラーを表示する。
   */
  async function handleConfirm() {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm();
      setOpen(false);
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
    <>
      <Button
        type="button"
        variant="danger"
        size={size}
        disabled={disabled}
        onClick={handleOpen}
      >
        <Trash size={14} aria-hidden="true" />
        <span>{label}</span>
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent title={confirmTitle} description={confirmDescription}>
          <div className="flex flex-col">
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
    </>
  );
}
