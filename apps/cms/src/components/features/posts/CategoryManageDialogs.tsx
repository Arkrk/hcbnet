'use client';

import type { ReactNode } from 'react';
import { useState, useTransition } from 'react';
import type { Category, CategoryType } from '@hcbnet/types';
import { Edit2, Plus, Trash } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { DropdownMenuItem } from '@/components/arc/dropdown-menu/dropdown-menu';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DeleteConfirmDialog } from '@/components/layout/DeleteConfirmDialog';
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from '@/lib/cms/actions';

export interface CategoryTabMenuItemsProps {
  /** 対象カテゴリ */
  category: Category;
  /** 絞り込み前の実際の紐づけ件数（1件以上なら削除を非活性にする） */
  usageCount: number;
  /** 「カテゴリ名を変更」選択時のコールバック */
  onRequestRename: (category: Category) => void;
  /** 「カテゴリを削除」選択時のコールバック */
  onRequestDelete: (category: Category) => void;
}

/**
 * 選択中のカテゴリタブを再クリックしたときに開くドロップダウンメニューの項目群を生成する。
 * `DropdownMenuContent` の自動 stagger アニメーション（`--i` 付与）が各項目へ確実に適用されるよう、
 * ラッパーコンポーネントを挟まず `Fragment` として `DropdownMenuItem` 群を直接返す。
 * 紐づく投稿・ガジェットが 1 件以上ある場合、「カテゴリを削除」を非活性にする。
 *
 * @param props 対象カテゴリ・実際の紐づけ件数・変更／削除リクエストハンドラ
 * @returns ドロップダウンメニュー項目 ReactNode
 */
export function renderCategoryTabMenuItems({
  category,
  usageCount,
  onRequestRename,
  onRequestDelete,
}: CategoryTabMenuItemsProps): ReactNode {
  const canDelete = usageCount === 0;

  return (
    <>
      <DropdownMenuItem
        icon={<Edit2 size={15} aria-hidden="true" />}
        onSelect={() => onRequestRename(category)}
      >
        カテゴリを編集
      </DropdownMenuItem>
      <DropdownMenuItem
        icon={<Trash size={15} aria-hidden="true" />}
        destructive
        disabled={!canDelete}
        title={
          canDelete
            ? undefined
            : 'このカテゴリに紐づく項目があるため削除できません'
        }
        onSelect={() => {
          if (canDelete) {
            onRequestDelete(category);
          }
        }}
      >
        カテゴリを削除
      </DropdownMenuItem>
    </>
  );
}

/**
 * カテゴリタブの末尾右隣に配置する「カテゴリを追加」プラスアイコンボタン。
 *
 * @param props クリック時のハンドラ
 * @returns プラスアイコンボタン JSX 要素
 */
export function CategoryAddTabButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label="カテゴリを追加"
      title="カテゴリを追加"
      onClick={onClick}
    >
      <Plus size={15} aria-hidden="true" />
    </Button>
  );
}

export interface CategoryManageDialogsProps {
  /** カテゴリ種別（`'blog' | 'diary' | 'work' | 'gadget'`） */
  type: CategoryType;
  /** 新規作成ダイアログの開閉状態（任意） */
  createOpen?: boolean;
  /** 新規作成ダイアログを閉じるコールバック（任意） */
  onCloseCreate?: () => void;
  /** 新規作成成功時のコールバック（任意） */
  onCreated?: (created: Category) => void;
  /** 名称変更ダイアログの対象カテゴリ（`null` 時は閉じる） */
  renameTarget: Category | null;
  /** 名称変更ダイアログを閉じるコールバック */
  onCloseRename: () => void;
  /** 名称変更成功時のコールバック */
  onRenamed: (updated: Category) => void;
  /** 削除確認ダイアログの対象カテゴリ（`null` 時は閉じる） */
  deleteTarget: Category | null;
  /** 削除確認ダイアログを閉じるコールバック */
  onCloseDelete: () => void;
  /** 削除成功時のコールバック */
  onDeleted: (deletedId: string) => void;
}

/**
 * 新規カテゴリ作成ダイアログのフォーム本体。
 *
 * @param props カテゴリ種別・キャンセルおよび作成完了ハンドラ
 * @returns 新規カテゴリ作成フォーム JSX 要素
 */
function CreateCategoryForm({
  type,
  onCancel,
  onCreated,
}: {
  type: CategoryType;
  onCancel: () => void;
  onCreated: (created: Category) => void;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  /**
   * フォーム送信により新しいカテゴリを作成する。
   *
   * @param event フォーム送信イベント
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setError('カテゴリ名を入力してください。');
      return;
    }

    startTransition(async () => {
      const result = await createCategoryAction(type, trimmed, slug);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onCreated(result.data);
      toast({
        type: 'success',
        title: `カテゴリ「${result.data.name}」を追加しました`,
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error ? (
        <Alert tone="danger" title="作成エラー">
          {error}
        </Alert>
      ) : null}

      <Input
        label="カテゴリ名"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={
          type === 'gadget'
            ? '例: デスク / オーディオ / カメラ'
            : '例: TypeScript / 日常 / Webアプリ'
        }
        autoFocus
        required
      />

      <Input
        label="スラッグ（任意・未入力で自動生成）"
        value={slug}
        onChange={(event) => setSlug(event.target.value)}
        placeholder={type === 'gadget' ? '例: desk' : '例: typescript'}
      />

      <div className="flex justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isPending}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={isPending}>
          追加する
        </Button>
      </div>
    </form>
  );
}

/**
 * カテゴリ編集ダイアログのフォーム本体（カテゴリ名およびスラッグを編集する）。
 * 対象カテゴリが変わるたびに `key` で再マウントされるため初期値を安全に同期できる。
 *
 * @param props 対象カテゴリ・種別・キャンセルおよび更新完了ハンドラ
 * @returns カテゴリ編集フォーム JSX 要素
 */
function EditCategoryForm({
  type,
  category,
  onCancel,
  onRenamed,
}: {
  type: CategoryType;
  category: Category;
  onCancel: () => void;
  onRenamed: (updated: Category) => void;
}) {
  const [name, setName] = useState(category.name);
  const [slug, setSlug] = useState(category.slug);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  /**
   * フォーム送信によりカテゴリ名とスラッグを更新する。
   *
   * @param event フォーム送信イベント
   */
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedSlug = slug.trim();
    if (!trimmedName) {
      setError('カテゴリ名を入力してください。');
      return;
    }
    if (trimmedName === category.name && trimmedSlug === category.slug) {
      onCancel();
      return;
    }

    startTransition(async () => {
      const result = await updateCategoryAction(
        category.id,
        type,
        trimmedName,
        trimmedSlug,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onRenamed(result.data);
      toast({
        type: 'success',
        title: `カテゴリ「${result.data.name}」を更新しました`,
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error ? (
        <Alert tone="danger" title="更新エラー">
          {error}
        </Alert>
      ) : null}

      <Input
        label="カテゴリ名"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="カテゴリ名を入力"
        autoFocus
        required
      />

      <Input
        label="スラッグ（任意・未入力で自動生成）"
        value={slug}
        onChange={(event) => setSlug(event.target.value)}
        placeholder={type === 'gadget' ? '例: desk' : '例: typescript'}
      />

      <div className="flex justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isPending}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={isPending}>
          変更を保存
        </Button>
      </div>
    </form>
  );
}

/**
 * Blog / Diary / Works / Gadgets 一覧で共有するカテゴリ名変更・削除確認ダイアログ群。
 *
 * @param props 種別・名称変更対象・削除対象・各種コールバック
 * @returns カテゴリ管理ダイアログ JSX 要素
 */
export function CategoryManageDialogs({
  type,
  createOpen = false,
  onCloseCreate,
  onCreated,
  renameTarget,
  onCloseRename,
  onRenamed,
  deleteTarget,
  onCloseDelete,
  onDeleted,
}: CategoryManageDialogsProps) {
  const { toast } = useToastStack();

  return (
    <>
      {onCloseCreate && onCreated ? (
        <Dialog
          open={createOpen}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              onCloseCreate();
            }
          }}
        >
          <DialogContent title="新しいカテゴリを作成">
            {createOpen ? (
              <CreateCategoryForm
                type={type}
                onCancel={onCloseCreate}
                onCreated={(created) => {
                  onCreated(created);
                  onCloseCreate();
                }}
              />
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            onCloseRename();
          }
        }}
      >
        <DialogContent title="カテゴリを編集">
          {renameTarget ? (
            <EditCategoryForm
              key={renameTarget.id}
              type={type}
              category={renameTarget}
              onCancel={onCloseRename}
              onRenamed={(updated) => {
                onRenamed(updated);
                onCloseRename();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            onCloseDelete();
          }
        }}
        title={
          deleteTarget
            ? `カテゴリ「${deleteTarget.name}」を削除しますか？`
            : 'カテゴリを削除しますか？'
        }
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          const result = await deleteCategoryAction(deleteTarget.id, type);
          if (!result.ok) {
            throw new Error(result.error);
          }
          onDeleted(deleteTarget.id);
          toast({
            type: 'success',
            title: `カテゴリ「${deleteTarget.name}」を削除しました`,
          });
        }}
      />
    </>
  );
}
