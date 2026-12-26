'use client';

import { useMemo, useState, useTransition } from 'react';
import type { Category, Gadget } from '@hcbnet/types';
import { Devices, Edit2, MoreH, Plus, Trash } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/arc/dropdown-menu/dropdown-menu';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Input } from '@/components/arc/input/input';
import { NumberField } from '@/components/arc/number-field/number-field';
import { Switch } from '@/components/arc/switch/switch';
import { Textarea } from '@/components/arc/textarea/textarea';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { ImageUploadField } from '@/components/features/media/ImageUploadField';
import {
  CategoryAddTabButton,
  CategoryManageDialogs,
  renderCategoryTabMenuItems,
} from '@/components/features/posts/CategoryManageDialogs';
import { CategorySelect } from '@/components/features/posts/CategorySelect';
import {
  ContentPageShell,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import { DeleteConfirmDialog } from '@/components/layout/DeleteConfirmDialog';
import {
  deleteGadgetAction,
  reorderGadgetsAction,
  saveGadgetAction,
} from '@/lib/cms/actions';
import {
  reorderArrayByInsertIndex,
  useGridDragReorder,
} from './useGridDragReorder';
import styles from './GadgetsManager.module.css';

export interface GadgetsManagerProps {
  /** 初期ガジェット一覧（表示順昇順） */
  initialItems: Gadget[];
  /** DB 管理のガジェットカテゴリ一覧 */
  initialCategories: Category[];
}

const GADGET_GROUP_KEY = 'gadgets-all';

/**
 * 検索キーワードが対象ガジェットの製品名またはメーカーに一致するか判定する。
 *
 * @param item ガジェットレコード
 * @param normalizedQuery 正規化済み検索語
 * @returns 一致する場合は `true`
 */
function matchesGadgetQuery(item: Gadget, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }
  return (
    item.name.toLowerCase().includes(normalizedQuery) ||
    (item.manufacturer ?? '').toLowerCase().includes(normalizedQuery)
  );
}

/**
 * 指定されたカテゴリタブ条件にガジェットが一致するかを判定する。
 *
 * @param item ガジェットレコード
 * @param tabValue 選択中タブ値（`'all' | 'uncategorized' | categoryId`）
 * @returns 一致する場合は `true`
 */
function matchesGadgetCategoryTab(item: Gadget, tabValue: string): boolean {
  if (tabValue === 'all') {
    return true;
  }
  if (tabValue === 'uncategorized') {
    return !item.category_id;
  }
  return item.category_id === tabValue;
}

/**
 * Gadgets（所有ガジェット紹介）の 4 列透過画像グリッド・DB カテゴリ切替・
 * 所有数バッジ・アーカイブ状態・ドラッグ並べ替え・Arc UI Drawer 編集を行う管理ビュー。
 *
 * @param props 初期ガジェット一覧と DB 管理のカテゴリ一覧
 * @returns Gadgets 管理コンポーネント JSX 要素
 */
export function GadgetsManager({
  initialItems,
  initialCategories,
}: GadgetsManagerProps) {
  const [items, setItems] = useState<Gadget[]>(initialItems);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Gadget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Gadget | null>(null);
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [renameCategoryTarget, setRenameCategoryTarget] =
    useState<Category | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] =
    useState<Category | null>(null);

  const [name, setName] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [isArchived, setIsArchived] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  const normalizedQuery = search.trim().toLowerCase();

  // 検索条件（製品名またはメーカー）のみ適用したベース配列
  const queryMatchedItems = useMemo(
    () => items.filter((item) => matchesGadgetQuery(item, normalizedQuery)),
    [items, normalizedQuery],
  );

  // 絞り込み前の全ガジェットからカテゴリ別の実紐づけ件数を集計（削除可否の判定に使用）
  const totalCountsByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.category_id) {
        counts.set(item.category_id, (counts.get(item.category_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [items]);

  // Blog / Diary / Works と統一した DB カテゴリ切替タブ
  const categoryTabs: ContentTabItem[] = useMemo(() => {
    const countsByCategory = new Map<string, number>();
    let uncategorizedCount = 0;

    for (const item of queryMatchedItems) {
      if (item.category_id) {
        countsByCategory.set(
          item.category_id,
          (countsByCategory.get(item.category_id) ?? 0) + 1,
        );
      } else {
        uncategorizedCount += 1;
      }
    }

    const tabs: ContentTabItem[] = [
      { value: 'all', label: 'すべて', count: queryMatchedItems.length },
      ...categories.map((cat) => ({
        value: cat.id,
        label: cat.name,
        count: countsByCategory.get(cat.id) ?? 0,
        activeMenuContent: renderCategoryTabMenuItems({
          category: cat,
          usageCount: totalCountsByCategory.get(cat.id) ?? 0,
          onRequestRename: setRenameCategoryTarget,
          onRequestDelete: setDeleteCategoryTarget,
        }),
      })),
    ];

    if (categories.length > 0 && uncategorizedCount > 0) {
      tabs.push({
        value: 'uncategorized',
        label: '未分類',
        count: uncategorizedCount,
      });
    }

    return tabs;
  }, [queryMatchedItems, categories, totalCountsByCategory]);

  const resolvedActiveTab = categoryTabs.some((tab) => tab.value === activeCategory)
    ? activeCategory
    : 'all';

  const visibleItems = useMemo(
    () =>
      resolvedActiveTab === 'all'
        ? queryMatchedItems
        : queryMatchedItems.filter((item) =>
            matchesGadgetCategoryTab(item, resolvedActiveTab),
          ),
    [queryMatchedItems, resolvedActiveTab],
  );

  const canReorder =
    resolvedActiveTab === 'all' &&
    !normalizedQuery &&
    !isPending &&
    visibleItems.length > 1;

  /**
   * ドラッグまたはキーボード操作による並べ替えを楽観適用し、Server Action で永続化する。
   *
   * @param _groupKey グループキー（単一グリッドのため未使用）
   * @param fromIndex 移動元インデックス
   * @param insertIndex 挿入先インデックス
   */
  function handleDragReorder(
    _groupKey: string,
    fromIndex: number,
    insertIndex: number,
  ) {
    const previous = items;
    const reordered = reorderArrayByInsertIndex(items, fromIndex, insertIndex);
    if (reordered === items) {
      return;
    }

    const withSortOrder = reordered.map((item, idx) => ({
      ...item,
      sort_order: idx,
    }));
    setItems(withSortOrder);
    setError(null);

    startTransition(async () => {
      const result = await reorderGadgetsAction(withSortOrder.map((item) => item.id));
      if (!result.ok) {
        setItems(previous);
        setError(result.error);
        return;
      }
      toast({ type: 'success', title: '表示順を更新しました' });
    });
  }

  const {
    dragVisual,
    liveAnnouncement,
    registerItemRef,
    handleItemPointerDown,
    handleHandleKeyDown,
    shouldSuppressClick,
  } = useGridDragReorder({
    enabled: canReorder,
    onReorder: handleDragReorder,
    itemUnitLabel: 'ガジェット',
  });

  /**
   * ガジェット新規登録 Drawer を開く。
   */
  function openCreateDrawer() {
    setEditing(null);
    setName('');
    setManufacturer('');
    setModel('');
    setCategoryId(
      resolvedActiveTab !== 'all' && resolvedActiveTab !== 'uncategorized'
        ? resolvedActiveTab
        : null,
    );
    setQuantity(1);
    setIsArchived(false);
    setImageUrl('');
    setDescription('');
    setError(null);
    setDrawerOpen(true);
  }

  /**
   * 既存ガジェットの編集 Drawer を開く。
   *
   * @param gadget 編集対象レコード
   */
  function openEditDrawer(gadget: Gadget) {
    setEditing(gadget);
    setName(gadget.name);
    setManufacturer(gadget.manufacturer ?? '');
    setModel(gadget.model ?? '');
    setCategoryId(gadget.category_id);
    setQuantity(Math.max(1, gadget.quantity ?? 1));
    setIsArchived(Boolean(gadget.is_archived));
    setImageUrl(gadget.image_url);
    setDescription(gadget.description);
    setError(null);
    setDrawerOpen(true);
  }

  /**
   * ガジェットの作成・更新を Server Action で保存する。
   *
   * @param event フォーム送信イベント
   */
  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsedQuantity = Math.floor(quantity);
    if (!Number.isFinite(parsedQuantity) || parsedQuantity < 1) {
      setError('所有数は 1 以上の整数で入力してください。');
      return;
    }

    startTransition(async () => {
      const result = await saveGadgetAction({
        id: editing?.id,
        name,
        manufacturer,
        model,
        category_id: categoryId,
        image_url: imageUrl,
        description,
        quantity: parsedQuantity,
        is_archived: isArchived,
        sort_order: editing?.sort_order ?? items.length,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setItems((prev) => {
        const exists = prev.some((item) => item.id === result.data.id);
        return exists
          ? prev.map((item) => (item.id === result.data.id ? result.data : item))
          : [...prev, result.data];
      });
      setDrawerOpen(false);
      toast({
        type: 'success',
        title: editing
          ? `「${result.data.name}」を更新しました`
          : `「${result.data.name}」を追加しました`,
      });
    });
  }

  /**
   * 指定ガジェットを削除する。
   *
   * @param gadget 削除対象レコード
   */
  async function handleDelete(gadget: Gadget) {
    setError(null);
    const result = await deleteGadgetAction(gadget.id);
    if (!result.ok) {
      setError(result.error);
      throw new Error(result.error);
    }
    setItems((prev) => prev.filter((item) => item.id !== gadget.id));
    toast({ type: 'success', title: `「${gadget.name}」を削除しました` });
  }

  return (
    <>
      <ContentPageShell
        title="Gadgets"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="製品名・メーカーで検索..."
        searchAriaLabel="Gadgets を検索"
        primaryAction={{
          label: 'ガジェットを追加',
          icon: <Plus size={15} aria-hidden="true" />,
          onClick: openCreateDrawer,
        }}
        tabs={categoryTabs}
        activeTab={resolvedActiveTab}
        onTabChange={setActiveCategory}
        tabsAriaLabel="Gadgets カテゴリタブ"
        tabsAppend={
          <CategoryAddTabButton onClick={() => setCreateCategoryOpen(true)} />
        }
        alert={
          error && !drawerOpen ? (
            <Alert
              tone="danger"
              title="操作エラー"
              onDismiss={() => setError(null)}
            >
              {error}
            </Alert>
          ) : null
        }
      >
        {visibleItems.length === 0 ? (
          <EmptyState
            title={
              items.length === 0
                ? 'ガジェットはまだ登録されていません'
                : '条件に一致するガジェットがありません'
            }
            description={
              items.length === 0
                ? '愛用しているデバイスやガジェットを透過画像付きで登録しましょう。'
                : '検索キーワードやカテゴリタブを変更してお試しください。'
            }
            icon={<Devices size={24} aria-hidden="true" />}
            action={
              items.length === 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openCreateDrawer}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>最初のガジェットを追加</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className={styles.grid} aria-label="Gadgets 一覧">
            {visibleItems.map((gadget, index) => {
              const isDraggingThis =
                dragVisual?.groupKey === GADGET_GROUP_KEY &&
                dragVisual.fromIndex === index;
              let dropEdge: 'before' | 'after' | undefined;
              if (
                dragVisual &&
                dragVisual.groupKey === GADGET_GROUP_KEY &&
                dragVisual.fromIndex !== index
              ) {
                if (
                  dragVisual.insertIndex === index &&
                  dragVisual.fromIndex !== index - 1
                ) {
                  dropEdge = 'before';
                } else if (
                  index === visibleItems.length - 1 &&
                  dragVisual.insertIndex === visibleItems.length &&
                  dragVisual.fromIndex !== index
                ) {
                  dropEdge = 'after';
                }
              }

              return (
                <li
                  key={gadget.id}
                  ref={registerItemRef(
                    GADGET_GROUP_KEY,
                    index,
                    visibleItems.length,
                  )}
                  className={styles.item}
                >
                  <article
                    className={styles.card}
                    data-reorderable={canReorder ? 'true' : undefined}
                    data-dragging={isDraggingThis ? 'true' : undefined}
                    data-archived={gadget.is_archived ? 'true' : undefined}
                    data-drop-edge={dropEdge}
                    onPointerDown={(event) =>
                      handleItemPointerDown(
                        event,
                        GADGET_GROUP_KEY,
                        index,
                        visibleItems.length,
                        false,
                      )
                    }
                  >
                    <div className={styles.menuAnchor} data-no-drag="true">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`「${gadget.name}」の操作メニュー`}
                            title="操作メニュー"
                          >
                            <MoreH size={16} aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent sideOffset={6} align="end">
                          <DropdownMenuItem
                            icon={<Edit2 size={15} aria-hidden="true" />}
                            onSelect={() => openEditDrawer(gadget)}
                          >
                            編集
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            icon={<Trash size={15} aria-hidden="true" />}
                            destructive
                            onSelect={() => setDeleteTarget(gadget)}
                          >
                            削除
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <div className={styles.mediaFrame}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={gadget.image_url}
                        alt={gadget.name}
                        loading="lazy"
                        draggable={false}
                        className={styles.image}
                      />

                      {gadget.is_archived ? (
                        <Badge
                          size="sm"
                          tone="neutral"
                          pill
                          className={styles.cornerBadge}
                        >
                          アーカイブ
                        </Badge>
                      ) : gadget.quantity >= 2 ? (
                        <Badge
                          size="sm"
                          tone="neutral"
                          pill
                          className={styles.cornerBadge}
                          aria-label={`所有数 ${gadget.quantity}`}
                        >
                          {`×${gadget.quantity}`}
                        </Badge>
                      ) : null}
                    </div>

                    <div className={styles.meta}>
                      <button
                        type="button"
                        className={styles.cardTrigger}
                        onClick={() => {
                          if (shouldSuppressClick()) {
                            return;
                          }
                          openEditDrawer(gadget);
                        }}
                        onKeyDown={(event) => {
                          if (event.altKey) {
                            handleHandleKeyDown(
                              event,
                              GADGET_GROUP_KEY,
                              index,
                              visibleItems.length,
                            );
                          }
                        }}
                      >
                        {gadget.name}
                      </button>
                      {gadget.manufacturer ? (
                        <span className={styles.manufacturer}>
                          {gadget.manufacturer}
                        </span>
                      ) : null}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}

        <div className={styles.srOnly} role="status" aria-live="polite">
          {liveAnnouncement}
        </div>
      </ContentPageShell>

      <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DrawerContent
          title={editing ? 'ガジェットを編集' : 'ガジェットを追加'}
        >
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            {error ? (
              <Alert tone="danger" title="保存エラー">
                {error}
              </Alert>
            ) : null}

            <Input
              label="ガジェット名"
              placeholder="例: AirPods Max"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="メーカー（任意）"
                placeholder="例: Apple / HARIO"
                value={manufacturer}
                onChange={(event) => setManufacturer(event.target.value)}
              />
              <Input
                label="モデル（任意）"
                placeholder="例: スペースブラック / 512GB"
                value={model}
                onChange={(event) => setModel(event.target.value)}
              />
            </div>

            <div className={styles.categoryQuantityRow}>
              <div className="min-w-0">
                <CategorySelect
                  type="gadget"
                  categories={categories}
                  value={categoryId}
                  onChange={setCategoryId}
                  allowCreate={false}
                />
              </div>
              <div className={styles.quantityFieldWrap}>
                <NumberField
                  label="所有数"
                  value={quantity}
                  onValueChange={setQuantity}
                  min={1}
                  max={999}
                  step={1}
                  limitHint={(edge, limit) =>
                    edge === 'min' ? `最小 ${limit}` : `最大 ${limit}`
                  }
                />
              </div>
            </div>

            <div className={styles.archiveSwitchRow}>
              <div className={styles.archiveSwitchMeta}>
                <span className={styles.archiveSwitchTitle}>アーカイブ</span>
                <span className={styles.archiveSwitchHint}>
                  以前所有していたものとしてマークします
                </span>
              </div>
              <Switch
                checked={isArchived}
                onCheckedChange={setIsArchived}
                aria-label="アーカイブ（以前所有していたもの）"
              />
            </div>

            <ImageUploadField
              label="ガジェット画像"
              folder="gadgets"
              aspectRatio="1/1"
              imageFit="contain"
              dropzoneLabel="ガジェット画像を追加"
              value={imageUrl}
              onChange={setImageUrl}
              required
            />

            <Textarea
              label="紹介文"
              placeholder="使い心地や気に入っているポイントを入力してください。"
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDrawerOpen(false)}
              >
                キャンセル
              </Button>
              <Button type="submit" variant="primary" loading={isPending}>
                {editing ? '更新する' : '追加する'}
              </Button>
            </div>
          </form>
        </DrawerContent>
      </Drawer>

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={
          deleteTarget
            ? `「${deleteTarget.name}」を削除しますか？`
            : 'ガジェットを削除しますか？'
        }
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          await handleDelete(deleteTarget);
        }}
      />

      <CategoryManageDialogs
        type="gadget"
        createOpen={createCategoryOpen}
        onCloseCreate={() => setCreateCategoryOpen(false)}
        onCreated={(created) => {
          setCategories((prev) =>
            [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
          );
        }}
        renameTarget={renameCategoryTarget}
        onCloseRename={() => setRenameCategoryTarget(null)}
        onRenamed={(updated) => {
          setCategories((prev) =>
            prev.map((cat) => (cat.id === updated.id ? updated : cat)),
          );
        }}
        deleteTarget={deleteCategoryTarget}
        onCloseDelete={() => setDeleteCategoryTarget(null)}
        onDeleted={(deletedId) => {
          setCategories((prev) => prev.filter((cat) => cat.id !== deletedId));
          if (activeCategory === deletedId) {
            setActiveCategory('all');
          }
          if (categoryId === deletedId) {
            setCategoryId(null);
          }
        }}
      />
    </>
  );
}
