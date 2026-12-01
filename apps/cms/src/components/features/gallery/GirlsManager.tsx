'use client';

import { useMemo, useState, useTransition } from 'react';
import type { AnimeGirl, SeasonCour } from '@hcbnet/types';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Edit2,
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
import { Select } from '@/components/arc/select/select';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import { DynamicRichEditor } from '@/components/editor/DynamicRichEditor';
import { ImageUploadField } from '@/components/features/media/ImageUploadField';
import {
  deleteAnimeGirlAction,
  reorderAnimeGirlsAction,
  saveAnimeGirlAction,
} from '@/lib/cms/actions';
import {
  formatSeasonLabel,
  SEASON_COUR_OPTIONS,
} from '@/lib/cms/types';

export interface GirlsManagerProps {
  initialItems: AnimeGirl[];
}

const COUR_ORDER: SeasonCour[] = ['autumn', 'summer', 'spring', 'winter'];

/**
 * 現在の年月からデフォルトのアニメクールを算出する。
 *
 * @returns 現在の年とクール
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
 * Girls（クール別アニメキャラクター紹介・1クール最大4人）の管理コンポーネント。
 * クール絞り込み、枠数インジケーター、追加・編集ダイアログ、R2 画像設定、Markdown 紹介文、並び替えを提供する。
 *
 * @param props サーバー側で取得した初期キャラクター一覧
 * @returns Girls 管理 UI の JSX 要素
 */
export function GirlsManager({ initialItems }: GirlsManagerProps) {
  const defaultSeason = getCurrentSeason();
  const [items, setItems] = useState<AnimeGirl[]>(initialItems);
  const [selectedSeasonKey, setSelectedSeasonKey] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AnimeGirl | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToastStack();

  // フォーム状態
  const [seasonYear, setSeasonYear] = useState(String(defaultSeason.year));
  const [seasonCour, setSeasonCour] = useState<SeasonCour>(defaultSeason.cour);
  const [characterName, setCharacterName] = useState('');
  const [animeTitle, setAnimeTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [descriptionMd, setDescriptionMd] = useState('');

  // 登録済みクール一覧（年降順・クール降順）
  const seasonGroups = useMemo(() => {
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

  const visibleGroups = useMemo(() => {
    if (selectedSeasonKey === 'all') {
      return seasonGroups;
    }
    return seasonGroups.filter((group) => group.key === selectedSeasonKey);
  }, [seasonGroups, selectedSeasonKey]);

  const seasonFilterOptions = [
    { value: 'all', label: `すべてのクール（${items.length} 人）` },
    ...seasonGroups.map((group) => ({
      value: group.key,
      label: `${formatSeasonLabel(group.year, group.cour)}（${group.items.length} / 4）`,
    })),
  ];

  /**
   * 新規登録ダイアログを開く（指定クールがあれば初期セットする）。
   */
  function openCreateDialog(preset?: { year: number; cour: SeasonCour }) {
    setEditing(null);
    setFormError(null);
    setSeasonYear(String(preset?.year ?? defaultSeason.year));
    setSeasonCour(preset?.cour ?? defaultSeason.cour);
    setCharacterName('');
    setAnimeTitle('');
    setImageUrl('');
    setDescriptionMd('');
    setDialogOpen(true);
  }

  /**
   * 既存キャラクターの編集ダイアログを開く。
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

  /**
   * 同一クール内でのキャラクター表示順を上下に1つ入れ替えて DB に反映する。
   */
  function handleMoveInSeason(
    groupItems: AnimeGirl[],
    index: number,
    direction: -1 | 1,
  ) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= groupItems.length) {
      return;
    }

    const reordered = [...groupItems];
    const [moved] = reordered.splice(index, 1);
    if (!moved) {
      return;
    }
    reordered.splice(targetIndex, 0, moved);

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

    startTransition(async () => {
      const result = await reorderAnimeGirlsAction(reordered.map((item) => item.id));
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

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <Alert tone="danger" title="操作エラー" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {/* 上部ツールバー */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Select
            label="表示するアニメクール"
            value={selectedSeasonKey}
            onValueChange={setSelectedSeasonKey}
            options={seasonFilterOptions}
          />
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => openCreateDialog()}
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus size={16} aria-hidden="true" />
            <span>キャラクターを追加</span>
          </span>
        </Button>
      </div>

      {/* クール別一覧 */}
      {visibleGroups.length === 0 ? (
        <EmptyState
          title="キャラクターがまだ登録されていません"
          description="クールごとにお気に入りのアニメキャラクターを最大4人まで登録できます。"
          icon={<Award size={24} aria-hidden="true" />}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openCreateDialog()}
            >
              最初のキャラクターを登録
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {visibleGroups.map((group) => {
            const isFull = group.items.length >= 4;
            return (
              <section
                key={group.key}
                className="flex flex-col gap-4 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--border-subtle) pb-3">
                  <div className="flex items-center gap-2.5">
                    <h2
                      className="text-(--foreground)"
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: 'var(--text-xl)',
                        fontWeight: 500,
                      }}
                    >
                      {formatSeasonLabel(group.year, group.cour)}
                    </h2>
                    <Badge tone={isFull ? 'info' : 'neutral'}>
                      <span className="tabular-nums">{group.items.length} / 4 人</span>
                    </Badge>
                  </div>

                  {!isFull ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        openCreateDialog({ year: group.year, cour: group.cour })
                      }
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Plus size={14} aria-hidden="true" />
                        <span>このクールに追加</span>
                      </span>
                    </Button>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {group.items.map((girl, index) => (
                    <article
                      key={girl.id}
                      className="flex flex-col overflow-hidden rounded-[var(--radius-panel)] border border-(--border) bg-(--background) p-2"
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden rounded-[calc(var(--radius-panel)-8px)] bg-(--surface-muted)">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={girl.image_url}
                          alt={girl.character_name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-3 p-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3
                              className="truncate text-(--foreground)"
                              style={{ fontSize: 'var(--text-base)', fontWeight: 500 }}
                            >
                              {girl.character_name}
                            </h3>
                            <span
                              className="shrink-0 tabular-nums text-(--text-muted)"
                              style={{ fontSize: 'var(--text-xs)' }}
                            >
                              #{index + 1}
                            </span>
                          </div>
                          <p
                            className="truncate text-(--text-secondary)"
                            style={{ fontSize: 'var(--text-xs)' }}
                          >
                            {girl.anime_title}
                          </p>
                          {girl.description_md ? (
                            <p
                              className="line-clamp-2 pt-1 text-(--text-muted)"
                              style={{ fontSize: 'var(--text-xs)' }}
                            >
                              {girl.description_md}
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
                              disabled={index === 0 || isPending}
                              onClick={() => handleMoveInSeason(group.items, index, -1)}
                            >
                              <ArrowUp size={14} aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label="後ろへ移動"
                              disabled={index === group.items.length - 1 || isPending}
                              onClick={() => handleMoveInSeason(group.items, index, 1)}
                            >
                              <ArrowDown size={14} aria-hidden="true" />
                            </Button>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditDialog(girl)}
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
                              onConfirm={() => handleDelete(girl)}
                            />
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* 追加・編集ダイアログ */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          title={editing ? 'キャラクターを編集' : 'キャラクターを追加'}
          description="1クールにつき最大4人まで登録できます。紹介文は Markdown に対応しています。"
        >
          <form onSubmit={handleSave} className="mt-4 flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1">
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
              label="キャラクター画像"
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
    </div>
  );
}
