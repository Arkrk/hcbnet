'use client';

import { useState, useTransition } from 'react';
import type { Category, CategoryType } from '@hcbnet/types';
import { Plus } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { Input } from '@/components/arc/input/input';
import { Select } from '@/components/arc/select/select';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { createCategoryAction } from '@/lib/cms/actions';

export interface CategorySelectProps {
  type: CategoryType;
  categories: Category[];
  value: string | null;
  onChange: (categoryId: string | null) => void;
  onCategoryCreated?: (category: Category) => void;
  /** その場での新規カテゴリ追加ボタンを表示するか（既定: `true`） */
  allowCreate?: boolean;
  /** 右設定ペインなど狭幅コンテナ向けの縦積みコンパクト表示 */
  compact?: boolean;
}

const NONE_VALUE = '__none__';

/**
 * Blog / Diary / Works / Gadgets 共通のカテゴリ選択セレクトボックス。
 * 必要に応じてその場で新しいカテゴリを作成するダイアログを提供する。
 *
 * @param props カテゴリ種別・一覧・選択値・変更および作成時コールバック
 * @returns カテゴリ選択コンポーネント JSX 要素
 */
export function CategorySelect({
  type,
  categories,
  value,
  onChange,
  onCategoryCreated,
  allowCreate = true,
  compact = false,
}: CategorySelectProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  const options = [
    { value: NONE_VALUE, label: '未分類' },
    ...categories.map((cat) => ({
      value: cat.id,
      label: cat.name,
    })),
  ];

  /**
   * Server Action を呼び出して新しいカテゴリを作成し、自動的に選択状態にする。
   */
  function handleCreate() {
    setError(null);
    startTransition(async () => {
      const result = await createCategoryAction(type, name, slug);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onCategoryCreated?.(result.data);
      onChange(result.data.id);
      setName('');
      setSlug('');
      setDialogOpen(false);
      toast({
        type: 'success',
        title: `カテゴリ「${result.data.name}」を追加しました`,
      });
    });
  }

  if (!allowCreate) {
    return (
      <Select
        label="カテゴリ"
        value={value ?? NONE_VALUE}
        onValueChange={(next) => onChange(next === NONE_VALUE ? null : next)}
        options={options}
      />
    );
  }

  return (
    <div
      className={
        compact
          ? 'flex flex-col gap-2'
          : 'flex flex-col gap-2 sm:flex-row sm:items-end'
      }
    >
      <div className="min-w-0 flex-1">
        <Select
          label="カテゴリ"
          value={value ?? NONE_VALUE}
          onValueChange={(next) => onChange(next === NONE_VALUE ? null : next)}
          options={options}
        />
      </div>
      <div className={compact ? 'flex justify-end' : 'shrink-0'}>
        <Button
          type="button"
          variant={compact ? 'ghost' : 'secondary'}
          size={compact ? 'sm' : 'md'}
          onClick={() => setDialogOpen(true)}
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus size={14} aria-hidden="true" />
            <span>新規カテゴリ</span>
          </span>
        </Button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          title="新しいカテゴリを作成"
          description={
            type === 'gadget'
              ? '作成したカテゴリはすぐにこのガジェットへ割り当てられます。'
              : '作成したカテゴリはすぐにこの記事へ割り当てられます。'
          }
        >
          <div className="mt-4 flex flex-col gap-4">
            {error ? (
              <Alert tone="danger" title="作成エラー">
                {error}
              </Alert>
            ) : null}
            <Input
              label="カテゴリ名"
              placeholder={
                type === 'gadget'
                  ? '例: デスク / オーディオ / カメラ'
                  : '例: TypeScript / 日常 / Webアプリ'
              }
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Input
              label="スラッグ（任意・未入力で自動生成）"
              placeholder={type === 'gadget' ? '例: desk' : '例: typescript'}
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
              >
                キャンセル
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={isPending}
                onClick={handleCreate}
              >
                追加する
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
