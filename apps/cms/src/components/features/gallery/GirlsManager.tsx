'use client';

import { useMemo, useState, useTransition } from 'react';
import type { AnimeGirl, SeasonCour } from '@hcbnet/types';
import { Award, Edit2, More2, MoreH, Plus, Trash } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
import { Badge } from '@/components/arc/badge/badge';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/arc/dropdown-menu/dropdown-menu';
import { EmptyState } from '@/components/arc/empty-state/empty-state';
import { Input } from '@/components/arc/input/input';
import { Select } from '@/components/arc/select/select';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import { ImageUploadField } from '@/components/features/media/ImageUploadField';
import {
  ContentPageShell,
  type ContentTabItem,
} from '@/components/layout/ContentPageShell';
import { DeleteConfirmDialog } from '@/components/layout/DeleteConfirmDialog';
import {
  deleteAnimeGirlAction,
  reorderAnimeGirlsAction,
  saveAnimeGirlAction,
} from '@/lib/cms/actions';
import { formatSeasonLabel, SEASON_COUR_OPTIONS } from '@/lib/cms/types';
import {
  reorderArrayByInsertIndex,
  useGridDragReorder,
} from './useGridDragReorder';
import styles from './GirlsManager.module.css';

export interface GirlsManagerProps {
  /** サーバー側で取得した初期キャラクター一覧 */
  initialItems: AnimeGirl[];
}

const COUR_ORDER: SeasonCour[] = ['autumn', 'summer', 'spring', 'winter'];

/**
 * クライアント操作時に現在の年月からデフォルトのアニメクールを算出する。
 *
 * @returns 現在の西暦年とクール識別子
 */
function getCurrentSeason(): { year: number; cour: SeasonCour } {
  const now = new Date();
  const month = now.getMonth() + 1;
  const cour: SeasonCour =
    month <= 3
      ? 'winter'
      : month <= 6
        ? 'spring'
        : month <= 9
          ? 'summer'
          : 'autumn';
  return { year: now.getFullYear(), cour };
}

/**
 * 検索キーワードが対象キャラクター名・作品名・紹介文に一致するかを判定する。
 *
 * @param item 判定対象のキャラクター
 * @param normalizedQuery 小文字化・前後空白除去済みの検索語
 * @returns 一致する場合は `true`
 */
function matchesGirlQuery(item: AnimeGirl, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }
  return (
    item.character_name.toLowerCase().includes(normalizedQuery) ||
    item.anime_title.toLowerCase().includes(normalizedQuery) ||
    item.description_md.toLowerCase().includes(normalizedQuery)
  );
}

/**
 * Girls（クール別アニメキャラクター紹介・1クール最大4人）の管理コンポーネント。
 * 年別切替タブ、最大 4 枚横並びの 16:9 ギャラリーグリッド、ドラッグ並べ替え、
 * および 3 点リーダメニュー（編集・削除）を提供する。
 *
 * @param props サーバー側で取得した初期キャラクター一覧
 * @returns Girls 管理 UI の JSX 要素
 */
export function GirlsManager({ initialItems }: GirlsManagerProps) {
  const [items, setItems] = useState<AnimeGirl[]>(initialItems);
  const [search, setSearch] = useState('');
  const [selectedYearKey, setSelectedYearKey] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AnimeGirl | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AnimeGirl | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  // フォーム状態（初回レンダーはサーバー安全な固定初期値とし、ダイアログ起動時に現在クールを反映）
  const [seasonYear, setSeasonYear] = useState('2026');
  const [seasonCour, setSeasonCour] = useState<SeasonCour>('spring');
  const [characterName, setCharacterName] = useState('');
  const [animeTitle, setAnimeTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [descriptionMd, setDescriptionMd] = useState('');

  const normalizedQuery = search.trim().toLowerCase();

  // 全登録クール一覧（年降順＆クール降順）
  const allSeasons = useMemo(() => {
    const map = new Map<
      string,
      { key: string; year: number; cour: SeasonCour; items: AnimeGirl[] }
    >();
    for (const item of items) {
      const key = `${item.season_year}-${item.season_cour}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          key,
          year: item.season_year,
          cour: item.season_cour,
          items: [item],
        });
      }
    }

    return Array.from(map.values())
      .map((group) => ({
        ...group,
        items: [...group.items].sort((a, b) => a.sort_order - b.sort_order),
      }))
      .sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year;
        return COUR_ORDER.indexOf(a.cour) - COUR_ORDER.indexOf(b.cour);
      });
  }, [items]);

  // 検索条件を適用したクール別グループ
  const filteredGroupsByQuery = useMemo(
    () =>
      allSeasons.map((group) => ({
        ...group,
        matchedItems: group.items.filter((item) =>
          matchesGirlQuery(item, normalizedQuery),
        ),
      })),
    [allSeasons, normalizedQuery],
  );

  const totalMatchedCount = useMemo(
    () =>
      filteredGroupsByQuery.reduce(
        (sum, group) => sum + group.matchedItems.length,
        0,
      ),
    [filteredGroupsByQuery],
  );

  // 年別の該当件数一覧（年降順）
  const yearSummaries = useMemo(() => {
    const yearMap = new Map<number, number>();
    for (const group of filteredGroupsByQuery) {
      yearMap.set(
        group.year,
        (yearMap.get(group.year) ?? 0) + group.matchedItems.length,
      );
    }
    return Array.from(yearMap.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([year, count]) => ({ year, count }));
  }, [filteredGroupsByQuery]);

  // 年別切替タブ一覧
  const tabs: ContentTabItem[] = useMemo(
    () => [
      { value: 'all', label: 'すべて', count: totalMatchedCount },
      ...yearSummaries.map(({ year, count }) => ({
        value: String(year),
        label: `${year}年`,
        count,
      })),
    ],
    [yearSummaries, totalMatchedCount],
  );

  const resolvedYearKey = tabs.some((tab) => tab.value === selectedYearKey)
    ? selectedYearKey
    : 'all';

  const visibleGroups = useMemo(() => {
    const scoped =
      resolvedYearKey === 'all'
        ? filteredGroupsByQuery
        : filteredGroupsByQuery.filter(
            (group) => String(group.year) === resolvedYearKey,
          );
    return scoped.filter((group) => group.matchedItems.length > 0);
  }, [filteredGroupsByQuery, resolvedYearKey]);

  const activeYear =
    resolvedYearKey === 'all' ? null : Number(resolvedYearKey);

  const canReorder = !normalizedQuery && !isPending;

  /**
   * 同一クール内でのドラッグまたはキーボード操作による並べ替えを楽観適用し、DB へ保存する。
   *
   * @param groupKey 対象クールのグループキー（`${year}-${cour}`）
   * @param fromIndex 移動元インデックス
   * @param insertIndex 挿入先インデックス
   */
  function handleSeasonDragReorder(
    groupKey: string,
    fromIndex: number,
    insertIndex: number,
  ) {
    const group = allSeasons.find((entry) => entry.key === groupKey);
    if (!group) {
      return;
    }

    const reordered = reorderArrayByInsertIndex(
      group.items,
      fromIndex,
      insertIndex,
    );
    if (reordered === group.items) {
      return;
    }

    const previous = items;
    const updatedOrderMap = new Map(
      reordered.map((item, idx) => [item.id, idx]),
    );
    setItems((prev) =>
      prev.map((item) =>
        updatedOrderMap.has(item.id)
          ? { ...item, sort_order: updatedOrderMap.get(item.id)! }
          : item,
      ),
    );
    setError(null);

    startTransition(async () => {
      const result = await reorderAnimeGirlsAction(
        reordered.map((item) => item.id),
      );
      if (!result.ok) {
        setItems(previous);
        setError(result.error);
        return;
      }
      toast({
        type: 'success',
        title: '表示順を保存しました',
      });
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
    onReorder: handleSeasonDragReorder,
    itemUnitLabel: 'キャラクター',
  });

  /**
   * 新規登録ダイアログを開く（指定クールまたは表示中の年があれば初期セットする）。
   *
   * @param preset 初期設定する年・クール（任意）
   */
  function openCreateDialog(preset?: { year: number; cour: SeasonCour }) {
    const current = getCurrentSeason();
    const fallbackYear = activeYear ?? current.year;
    const fallbackCour =
      activeYear !== null && activeYear !== current.year
        ? (allSeasons.find((group) => group.year === activeYear)?.cour ??
          current.cour)
        : current.cour;
    setEditing(null);
    setFormError(null);
    setSeasonYear(String(preset?.year ?? fallbackYear));
    setSeasonCour(preset?.cour ?? fallbackCour);
    setCharacterName('');
    setAnimeTitle('');
    setImageUrl('');
    setDescriptionMd('');
    setDialogOpen(true);
  }

  /**
   * 既存キャラクターの編集ダイアログを開く。
   *
   * @param girl 編集対象のキャラクター
   */
  function openEditDialog(girl: AnimeGirl) {
    setEditing(girl);
    setFormError(null);
    setSeasonYear(String(girl.season_year));
    setSeasonCour(girl.season_cour);
    setCharacterName(girl.character_name);
    setAnimeTitle(girl.anime_title);
    setImageUrl(girl.image_url);
    setDescriptionMd(girl.description_md);
    setDialogOpen(true);
  }

  /**
   * フォーム送信によりキャラクターを作成または更新する。
   *
   * @param event フォーム送信イベント
   */
  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsedYear = Number(seasonYear);
    if (!Number.isInteger(parsedYear) || parsedYear < 1990 || parsedYear > 2100) {
      setFormError('西暦年は 1990〜2100 の整数で入力してください。');
      return;
    }

    const sameSeasonCount = items.filter(
      (item) =>
        item.season_year === parsedYear &&
        item.season_cour === seasonCour &&
        item.id !== editing?.id,
    ).length;

    startTransition(async () => {
      const result = await saveAnimeGirlAction({
        id: editing?.id,
        season_year: parsedYear,
        season_cour: seasonCour,
        character_name: characterName,
        anime_title: animeTitle,
        image_url: imageUrl,
        description_md: descriptionMd,
        sort_order: editing ? editing.sort_order : sameSeasonCount,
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
        title: editing ? 'キャラクターを更新しました' : 'キャラクターを登録しました',
        description: result.data.character_name,
      });
    });
  }

  /**
   * 指定キャラクターを削除する。
   *
   * @param girl 削除対象のキャラクター
   */
  async function handleDelete(girl: AnimeGirl) {
    setError(null);
    const result = await deleteAnimeGirlAction(girl.id);
    if (!result.ok) {
      setError(result.error);
      throw new Error(result.error);
    }
    setItems((prev) => prev.filter((item) => item.id !== girl.id));
    toast({
      type: 'success',
      title: `「${girl.character_name}」を削除しました`,
    });
  }

  return (
    <>
      <ContentPageShell
        title="Girls"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="キャラ名・作品名で検索..."
        searchAriaLabel="キャラクターを検索"
        primaryAction={{
          label: 'キャラクターを追加',
          icon: <Plus size={15} aria-hidden="true" />,
          onClick: () => openCreateDialog(),
        }}
        tabs={tabs}
        activeTab={resolvedYearKey}
        onTabChange={setSelectedYearKey}
        tabsAriaLabel="年別タブ"
        alert={
          error ? (
            <Alert tone="danger" title="操作エラー" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          ) : null
        }
      >
        {visibleGroups.length === 0 ? (
          <EmptyState
            title={
              items.length === 0
                ? 'キャラクターがまだ登録されていません'
                : '条件に一致するキャラクターがありません'
            }
            description={
              items.length === 0
                ? 'クールごとにお気に入りのアニメキャラクターを最大4人まで登録できます。'
                : '検索キーワードや選択中の年タブを変更してお試しください。'
            }
            icon={<Award size={24} aria-hidden="true" />}
            action={
              items.length === 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openCreateDialog()}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>最初のキャラクターを登録</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={styles.sections}>
            {visibleGroups.map((group) => {
              const isFull = group.items.length >= 4;
              const groupCanReorder =
                canReorder && group.matchedItems.length > 1;

              return (
                <section key={group.key} className={styles.section}>
                  <div className={styles.sectionHeader}>
                    <div className={styles.sectionHeadingGroup}>
                      <h2 className={styles.sectionHeading}>
                        {formatSeasonLabel(group.year, group.cour)}
                      </h2>
                      <Badge size="sm" tone={isFull ? 'info' : 'neutral'}>
                        <span className="tabular-nums">
                          {group.items.length} / 4 人
                        </span>
                      </Badge>
                    </div>

                    {!isFull ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          openCreateDialog({ year: group.year, cour: group.cour })
                        }
                      >
                        <Plus size={14} aria-hidden="true" />
                        <span>このクールに追加</span>
                      </Button>
                    ) : null}
                  </div>

                  <ul
                    className={styles.grid}
                    aria-label={`${formatSeasonLabel(group.year, group.cour)} のキャラクター一覧`}
                  >
                    {group.matchedItems.map((girl, index) => {
                      const isDraggingThis =
                        dragVisual?.groupKey === group.key &&
                        dragVisual.fromIndex === index;

                      let dropEdge: 'before' | 'after' | undefined;
                      if (
                        dragVisual &&
                        dragVisual.groupKey === group.key &&
                        dragVisual.fromIndex !== index
                      ) {
                        if (
                          dragVisual.insertIndex === index &&
                          dragVisual.fromIndex !== index - 1
                        ) {
                          dropEdge = 'before';
                        } else if (
                          index === group.matchedItems.length - 1 &&
                          dragVisual.insertIndex === group.matchedItems.length &&
                          dragVisual.fromIndex !== index
                        ) {
                          dropEdge = 'after';
                        }
                      }

                      return (
                        <li
                          key={girl.id}
                          ref={registerItemRef(
                            group.key,
                            index,
                            group.matchedItems.length,
                          )}
                          className={styles.item}
                        >
                          <article
                            className={styles.card}
                            data-reorderable={
                              groupCanReorder ? 'true' : undefined
                            }
                            data-dragging={isDraggingThis ? 'true' : undefined}
                            data-drop-edge={dropEdge}
                            onPointerDown={(event) =>
                              handleItemPointerDown(
                                event,
                                group.key,
                                index,
                                group.matchedItems.length,
                                false,
                              )
                            }
                          >
                            {groupCanReorder ? (
                              <button
                                type="button"
                                className={styles.dragHandle}
                                data-no-drag="true"
                                data-drag-handle="true"
                                aria-label={`「${girl.character_name}」をドラッグまたは矢印キーで並べ替え`}
                                title="ドラッグして並べ替え"
                                onPointerDown={(event) =>
                                  handleItemPointerDown(
                                    event,
                                    group.key,
                                    index,
                                    group.matchedItems.length,
                                    true,
                                  )
                                }
                                onKeyDown={(event) =>
                                  handleHandleKeyDown(
                                    event,
                                    group.key,
                                    index,
                                    group.matchedItems.length,
                                  )
                                }
                              >
                                <More2 size={15} aria-hidden="true" />
                              </button>
                            ) : null}

                            <div className={styles.menuAnchor} data-no-drag="true">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`「${girl.character_name}」の操作メニュー`}
                                    title="操作メニュー"
                                  >
                                    <MoreH size={16} aria-hidden="true" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent sideOffset={6} align="end">
                                  <DropdownMenuItem
                                    icon={<Edit2 size={15} aria-hidden="true" />}
                                    onSelect={() => openEditDialog(girl)}
                                  >
                                    編集
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    icon={<Trash size={15} aria-hidden="true" />}
                                    destructive
                                    onSelect={() => setDeleteTarget(girl)}
                                  >
                                    削除
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>

                            <div className={styles.mediaFrame}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={girl.image_url}
                                alt={girl.character_name}
                                loading="lazy"
                                draggable={false}
                                className={styles.image}
                              />
                            </div>

                            <div className={styles.meta}>
                              <button
                                type="button"
                                className={styles.cardTrigger}
                                onClick={() => {
                                  if (shouldSuppressClick()) {
                                    return;
                                  }
                                  openEditDialog(girl);
                                }}
                              >
                                {girl.character_name}
                              </button>
                              <span className={styles.animeTitle}>
                                {girl.anime_title}
                              </span>
                            </div>
                          </article>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}

        <div className={styles.srOnly} role="status" aria-live="polite">
          {liveAnnouncement}
        </div>
      </ContentPageShell>

      {/* 追加・編集ダイアログ */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          title={editing ? 'キャラクターを編集' : 'キャラクターを追加'}
          description="1クールにつき最大4人まで登録できます。紹介文は Markdown に対応しています。"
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
                label="西暦年"
                type="number"
                min={1990}
                max={2100}
                value={seasonYear}
                onChange={(event) => setSeasonYear(event.target.value)}
                required
              />
              <Select
                label="クール"
                value={seasonCour}
                onValueChange={(next) => setSeasonCour(next as SeasonCour)}
                options={SEASON_COUR_OPTIONS}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="キャラクター名"
                value={characterName}
                onChange={(event) => setCharacterName(event.target.value)}
                placeholder="キャラクター名を入力"
                required
              />
              <Input
                label="作品タイトル"
                value={animeTitle}
                onChange={(event) => setAnimeTitle(event.target.value)}
                placeholder="アニメ作品名を入力"
                required
              />
            </div>

            <ImageUploadField
              label="キャラクター画像（16:9 推奨）"
              value={imageUrl}
              onChange={setImageUrl}
              folder="girls"
              required
            />

            <DynamicRichEditor
              label="紹介文（Markdown）"
              value={descriptionMd}
              onChange={setDescriptionMd}
              mediaFolder="girls"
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

      <DeleteConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={
          deleteTarget
            ? `「${deleteTarget.character_name}」を削除しますか？`
            : 'キャラクターを削除しますか？'
        }
        onConfirm={async () => {
          if (!deleteTarget) {
            return;
          }
          await handleDelete(deleteTarget);
        }}
      />
    </>
  );
}
