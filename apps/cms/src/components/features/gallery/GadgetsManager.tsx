'use client';

import { useMemo, useState, useTransition } from 'react';
import type { Gadget } from '@hcbnet/types';
import {
  ArrowDown,
  ArrowUp,
  Devices,
  Edit2,
  Link2,
  Plus,
  Trash,
} from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Input } from '@/components/arc/input/input';
import { SearchField } from '@/components/arc/search-field/search-field';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import { ImageUploadField } from '@/components/features/media/ImageUploadField';
import {
  deleteGadgetAction,
  reorderGadgetsAction,
  saveGadgetAction,
} from '@/lib/cms/actions';

export interface GadgetsManagerProps {
  initialItems: Gadget[];
}

/**
 * Gadgets（愛用ガジェット紹介）の登録・編集・R2 画像設定・Markdown 紹介文・表示順変更を
 * 行う管理コンポーネント。
 *
 * @param props サーバー側で取得した初期ガジェット一覧
 * @returns Gadgets 管理 UI の JSX 要素
 */
export function GadgetsManager({ initialItems }: GadgetsManagerProps) {
  const [items, setItems] = useState<Gadget[]>(
    [...initialItems].sort((a, b) => a.sort_order - b.sort_order),
  );
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Gadget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  // フォーム状態
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [descriptionMd, setDescriptionMd] = useState('');

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.category?.toLowerCase().includes(q) ?? false),
    );
  }, [items, search]);

  /**
   * 新規ガジェット登録ダイアログを開く。
   */
  function openCreateDialog() {
    setEditing(null);
    setFormError(null);
    setName('');
    setCategory('');
    setImageUrl('');
    setProductUrl('');
    setDescriptionMd('');
    setDialogOpen(true);
  }

  /**
   * 既存ガジェット編集ダイアログを開く。
   */
  function openEditDialog(gadget: Gadget) {
    setEditing(gadget);
    setFormError(null);
    setName(gadget.name);
    setCategory(gadget.category ?? '');
    setImageUrl(gadget.image_url);
    setProductUrl(gadget.product_url ?? '');
    setDescriptionMd(gadget.description_md);
    setDialogOpen(true);
  }

  /**
   * ガジェットを保存（作成または更新）する。
   */
  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    startTransition(async () => {
      const result = await saveGadgetAction({
        id: editing?.id,
        name,
        category,
        image_url: imageUrl,
        description_md: descriptionMd,
        product_url: productUrl,
        sort_order: editing ? editing.sort_order : items.length,
      });

      if (!result.ok) {
        setFormError(result.error);
        return;
      }

      setItems((prev) =>
        editing
          ? prev.map((item) => (item.id === editing.id ? result.data : item))
          : [...prev, result.data],
      );
      setDialogOpen(false);
      toast({
        type: 'success',
        title: editing ? 'ガジェットを更新しました' : 'ガジェットを追加しました',
        description: result.data.name,
      });
    });
  }

  /**
   * 指定ガジェットを削除する。
   */
  async function handleDelete(gadget: Gadget) {
    setError(null);
    const result = await deleteGadgetAction(gadget.id);
    if (!result.ok) {
      setError(result.error);
      throw new Error(result.error);
    }
    setItems((prev) => prev.filter((item) => item.id !== gadget.id));
    toast({
      type: 'success',
      title: `「${gadget.name}」を削除しました`,
    });
  }

  /**
   * ガジェット一覧の表示順を上下に1つ移動して保存する。
   */
  function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) {
      return;
    }
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    if (!moved) {
      return;
    }
    reordered.splice(targetIndex, 0, moved);
    const normalized = reordered.map((item, idx) => ({ ...item, sort_order: idx }));
    setItems(normalized);

    startTransition(async () => {
      const result = await reorderGadgetsAction(normalized.map((item) => item.id));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast({
        type: 'success',
        title: '表示順を保存しました',
      });
    });
  }

  const canReorder = !search.trim();

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <Alert tone="danger" title="操作エラー" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <SearchField
            label="ガジェット名・カテゴリで検索"
            placeholder="キーワードを入力"
            value={search}
            onValueChange={setSearch}
          />
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={openCreateDialog}
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus size={16} aria-hidden="true" />
            <span>ガジェットを追加</span>
          </span>
        </Button>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          title={
            items.length === 0
              ? 'ガジェットがまだ登録されていません'
              : '条件に一致するガジェットがありません'
          }
          description={
            items.length === 0
              ? '普段使っているデバイスや周辺機器を紹介カードとして登録できます。'
              : '検索キーワードを変更してお試しください。'
          }
          icon={<Devices size={24} aria-hidden="true" />}
          action={
            items.length === 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={openCreateDialog}
              >
                最初のガジェットを登録
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((gadget, index) => (
            <article
              key={gadget.id}
              className="flex flex-col overflow-hidden rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-2"
            >
              <div className="aspect-[16/10] w-full overflow-hidden rounded-[calc(var(--radius-surface)-8px)] bg-(--surface-muted)">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={gadget.image_url}
                  alt={gadget.name}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3 p-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {gadget.category ? (
                      <Badge tone="neutral" outline>
                        {gadget.category}
                      </Badge>
                    ) : (
                      <span />
                    )}
                    <span
                      className="tabular-nums text-(--text-muted)"
                      style={{ fontSize: 'var(--text-xs)' }}
                    >
                      #{gadget.sort_order + 1}
                    </span>
                  </div>

                  <h2
                    className="truncate text-(--foreground)"
                    style={{ fontSize: 'var(--text-base)', fontWeight: 500 }}
                  >
                    {gadget.name}
                  </h2>

                  {gadget.product_url ? (
                    <a
                      href={gadget.product_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1 truncate text-(--accent) no-underline hover:underline"
                      style={{ fontSize: 'var(--text-xs)' }}
                    >
                      <Link2 size={12} aria-hidden="true" />
                      <span className="truncate">{gadget.product_url}</span>
                    </a>
                  ) : null}

                  {gadget.description_md ? (
                    <p
                      className="line-clamp-2 text-(--text-muted)"
                      style={{ fontSize: 'var(--text-xs)' }}
                    >
                      {gadget.description_md}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--border-subtle) pt-3">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="前へ移動"
                      disabled={!canReorder || index === 0 || isPending}
                      onClick={() => handleMove(index, -1)}
                    >
                      <ArrowUp size={14} aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="後ろへ移動"
                      disabled={
                        !canReorder || index === filteredItems.length - 1 || isPending
                      }
                      onClick={() => handleMove(index, 1)}
                    >
                      <ArrowDown size={14} aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditDialog(gadget)}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Edit2 size={14} aria-hidden="true" />
                        <span>編集</span>
                      </span>
                    </Button>
                    <ConfirmMorph
                      label="削除"
                      icon={<Trash size={14} aria-hidden="true" />}
                      prompt="削除しますか？"
                      confirmLabel="削除"
                      cancelLabel="やめる"
                      pendingLabel="削除中"
                      doneLabel="削除済み"
                      errorLabel="失敗"
                      onConfirm={() => handleDelete(gadget)}
                    />
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 追加・編集ダイアログ */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          title={editing ? 'ガジェットを編集' : 'ガジェットを追加'}
          description="ガジェットの画像・製品リンク・Markdown 形式の紹介文を設定します。"
        >
          <form onSubmit={handleSave} className="mt-4 flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1">
            {formError ? (
              <Alert tone="danger" title="入力エラー">
                {formError}
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="ガジェット名"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例: HHKB Professional HYBRID"
                required
              />
              <Input
                label="カテゴリ（任意）"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                placeholder="例: キーボード / オーディオ"
              />
            </div>

            <Input
              label="製品リンク URL（任意）"
              type="url"
              value={productUrl}
              onChange={(event) => setProductUrl(event.target.value)}
              placeholder="https://example.com/product"
            />

            <ImageUploadField
              label="ガジェット画像"
              value={imageUrl}
              onChange={setImageUrl}
              folder="gadgets"
              required
            />

            <DynamicRichEditor
              label="紹介文（Markdown）"
              value={descriptionMd}
              onChange={setDescriptionMd}
              mediaFolder="gadgets"
              minHeight={220}
              compact
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
              >
                キャンセル
              </Button>
              <Button type="submit" variant="primary" loading={isPending}>
                {editing ? '変更を保存' : '登録する'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
