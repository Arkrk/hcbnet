'use client';

import { useMemo, useState, useTransition } from 'react';
import type { Gadget } from '@hcbnet/types';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Devices,
  Edit2,
  Link2,
  Plus,
} from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Input } from '@/components/arc/input/input';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import { ImageUploadField } from '@/components/features/media/ImageUploadField';
import {
  ContentPageShell,
  contentPageShellStyles,
  createListRowMotion,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import { DeleteConfirmButton } from '@/components/layout/DeleteConfirmButton';
import {
  deleteGadgetAction,
  reorderGadgetsAction,
  saveGadgetAction,
} from '@/lib/cms/actions';

export interface GadgetsManagerProps {
  initialItems: Gadget[];
}

/**
 * 検索キーワードが対象ガジェットの名称・カテゴリ・説明文に一致するかを判定する。
 *
 * @param item 判定対象のガジェット
 * @param normalizedQuery 小文字化・前後空白除去済みの検索語
 * @returns 一致する場合は `true`
 */
function matchesGadgetQuery(item: Gadget, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }
  return (
    item.name.toLowerCase().includes(normalizedQuery) ||
    (item.category?.toLowerCase().includes(normalizedQuery) ?? false) ||
    item.description_md.toLowerCase().includes(normalizedQuery)
  );
}

/**
 * Gadgets（愛用ガジェット紹介）の登録・編集・カテゴリタブ切替・検索・R2 画像設定・
 * Markdown 紹介文・表示順変更・削除を行う管理コンポーネント。
 * 全ページ共通のスリムヘッダーとフラットなディバイダ行リストで構成する。
 *
 * @param props サーバー側で取得した初期ガジェット一覧
 * @returns Gadgets 管理 UI の JSX 要素
 */
export function GadgetsManager({ initialItems }: GadgetsManagerProps) {
  const [items, setItems] = useState<Gadget[]>(
    [...initialItems].sort((a, b) => a.sort_order - b.sort_order),
  );
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Gadget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const reduce = useReducedMotion() ?? false;
  const { toast } = useToastStack();

  // フォーム状態
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [descriptionMd, setDescriptionMd] = useState('');

  const normalizedQuery = search.trim().toLowerCase();

  // 登録済みカテゴリ一覧（出現順を維持して重複除去）
  const categoryNames = useMemo(() => {
    const unique: string[] = [];
    for (const item of items) {
      const cat = item.category?.trim();
      if (cat && !unique.includes(cat)) {
        unique.push(cat);
      }
    }
    return unique;
  }, [items]);

  const queryMatchedItems = useMemo(
    () => items.filter((item) => matchesGadgetQuery(item, normalizedQuery)),
    [items, normalizedQuery],
  );

  // カテゴリタブ一覧
  const tabs: ContentTabItem[] = useMemo(() => {
    const counts = new Map<string, number>();
    let uncategorizedCount = 0;
    for (const item of queryMatchedItems) {
      const cat = item.category?.trim();
      if (cat) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      } else {
        uncategorizedCount += 1;
      }
    }

    const list: ContentTabItem[] = [
      { value: 'all', label: 'すべて', count: queryMatchedItems.length },
      ...categoryNames.map((cat) => ({
        value: cat,
        label: cat,
        count: counts.get(cat) ?? 0,
      })),
    ];

    if (categoryNames.length > 0 && uncategorizedCount > 0) {
      list.push({
        value: 'uncategorized',
        label: '未分類',
        count: uncategorizedCount,
      });
    }

    return list;
  }, [categoryNames, queryMatchedItems]);

  const resolvedActiveTab = tabs.some((tab) => tab.value === activeTab)
    ? activeTab
    : 'all';

  const filteredItems = useMemo(() => {
    if (resolvedActiveTab === 'all') {
      return queryMatchedItems;
    }
    if (resolvedActiveTab === 'uncategorized') {
      return queryMatchedItems.filter((item) => !item.category?.trim());
    }
    return queryMatchedItems.filter(
      (item) => item.category?.trim() === resolvedActiveTab,
    );
  }, [queryMatchedItems, resolvedActiveTab]);

  /**
   * 新規ガジェット登録ダイアログを開く。
   */
  function openCreateDialog() {
    setEditing(null);
    setFormError(null);
    setName('');
    setCategory(
      resolvedActiveTab !== 'all' && resolvedActiveTab !== 'uncategorized'
        ? resolvedActiveTab
        : '',
    );
    setImageUrl('');
    setProductUrl('');
    setDescriptionMd('');
    setDialogOpen(true);
  }

  /**
   * 既存ガジェット編集ダイアログを開く。
   *
   * @param gadget 編集対象ガジェット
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
   *
   * @param event フォーム送信イベント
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
   *
   * @param gadget 削除対象ガジェット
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
   *
   * @param index 現在の並び順インデックス
   * @param direction 移動方向（`-1`: 上、 `1`: 下）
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

  const canReorder = !normalizedQuery && resolvedActiveTab === 'all';
  const rowMotion = createListRowMotion(reduce);

  return (
    <>
      <ContentPageShell
        title="Gadgets"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="ガジェット名・カテゴリで検索..."
        searchAriaLabel="ガジェットを検索"
        primaryAction={{
          label: 'ガジェットを追加',
          icon: <Plus size={15} aria-hidden="true" />,
          onClick: openCreateDialog,
        }}
        tabs={tabs}
        activeTab={resolvedActiveTab}
        onTabChange={setActiveTab}
        tabsAriaLabel="ガジェットカテゴリタブ"
        alert={
          error ? (
            <Alert tone="danger" title="操作エラー" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          ) : null
        }
      >
        {filteredItems.length === 0 ? (
          <EmptyState
            title={
              items.length === 0
                ? 'ガジェットがまだ登録されていません'
                : '条件に一致するガジェットがありません'
            }
            description={
              items.length === 0
                ? '普段使っているデバイスや周辺機器を紹介アイテムとして登録できます。'
                : '検索キーワードや選択中のカテゴリタブを変更してお試しください。'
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
                  <Plus size={15} aria-hidden="true" />
                  <span>最初のガジェットを登録</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul
            className={contentPageShellStyles.list}
            aria-label="ガジェット一覧"
          >
            <AnimatePresence initial={false}>
              {filteredItems.map((gadget, index) => (
                <motion.li
                  key={gadget.id}
                  className={contentPageShellStyles.listRow}
                  {...rowMotion}
                >
                  <div className={contentPageShellStyles.listRowMediaInner}>
                    <div className="h-11 w-16 shrink-0 overflow-hidden rounded-[8px] border border-(--border-subtle) bg-(--surface-muted)">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={gadget.image_url}
                        alt={gadget.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="tabular-nums text-(--text-muted)"
                          style={{ fontSize: 'var(--text-xs)' }}
                        >
                          #{gadget.sort_order + 1}
                        </span>
                        <span
                          className="truncate text-(--foreground)"
                          style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}
                        >
                          {gadget.name}
                        </span>
                        {gadget.category ? (
                          <Badge size="sm" tone="neutral" outline>
                            {gadget.category}
                          </Badge>
                        ) : null}
                      </div>

                      <div className={contentPageShellStyles.rowMeta}>
                        {gadget.product_url ? (
                          <a
                            href={gadget.product_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-[260px] items-center gap-1 truncate text-(--accent) no-underline hover:underline"
                          >
                            <Link2 size={12} aria-hidden="true" />
                            <span className="truncate">{gadget.product_url}</span>
                          </a>
                        ) : null}
                        {gadget.description_md ? (
                          <span className="truncate max-w-[44ch]">
                            {gadget.description_md}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className={contentPageShellStyles.rowActions}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="前へ移動"
                        disabled={!canReorder || index === 0 || isPending}
                        onClick={() => handleMove(index, -1)}
                      >
                        <ArrowUp size={14} aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="後ろへ移動"
                        disabled={
                          !canReorder ||
                          index === filteredItems.length - 1 ||
                          isPending
                        }
                        onClick={() => handleMove(index, 1)}
                      >
                        <ArrowDown size={14} aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditDialog(gadget)}
                      >
                        <Edit2 size={14} aria-hidden="true" />
                        <span>編集</span>
                      </Button>
                      <DeleteConfirmButton
                        confirmTitle={`「${gadget.name}」を削除しますか？`}
                        onConfirm={() => handleDelete(gadget)}
                      />
                    </div>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </ContentPageShell>

      {/* 追加・編集ダイアログ */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          title={editing ? 'ガジェットを編集' : 'ガジェットを追加'}
          description="ガジェットの画像・製品リンク・Markdown 形式の紹介文を設定します。"
        >
          <form
            onSubmit={handleSave}
            className="mt-4 flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1"
          >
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
    </>
  );
}
