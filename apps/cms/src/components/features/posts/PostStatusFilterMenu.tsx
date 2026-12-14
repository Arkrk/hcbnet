'use client';

import type { CSSProperties } from 'react';
import { Check, Filter } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/arc/dropdown-menu/dropdown-menu';
import styles from './PostStatusFilterMenu.module.css';

export type PostStatusFilterValue = 'all' | 'published' | 'draft';

export interface PostStatusFilterCounts {
  all: number;
  published: number;
  draft: number;
}

export interface PostStatusFilterMenuProps {
  /** 現在選択中の公開ステータス絞り込み値 */
  value: PostStatusFilterValue;
  /** ステータス変更時のコールバック */
  onValueChange: (next: PostStatusFilterValue) => void;
  /** 各ステータスの該当件数（省略時は非表示） */
  counts?: PostStatusFilterCounts;
}

const STATUS_OPTIONS: Array<{ value: PostStatusFilterValue; label: string }> = [
  { value: 'all', label: 'すべて' },
  { value: 'published', label: '公開済み' },
  { value: 'draft', label: '下書き' },
];

/**
 * 記事一覧のカテゴリタブバー右端に配置する公開ステータス絞り込みドロップダウン。
 * Arc UI の `DropdownMenu`（ラジオグループ）を用い、フィルタアイコン押下で
 * 「すべて」「公開済み」「下書き」を排他選択できるメニューを開く。
 *
 * @param props 現在の絞り込み値・変更コールバック・各ステータス件数
 * @returns 公開ステータス絞り込みドロップダウン JSX 要素
 */
export function PostStatusFilterMenu({
  value,
  onValueChange,
  counts,
}: PostStatusFilterMenuProps) {
  const currentOption =
    STATUS_OPTIONS.find((item) => item.value === value) ?? STATUS_OPTIONS[0];
  const isFiltered = value !== 'all';

  return (
    <DropdownMenu>
      <span className={styles.triggerWrap}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant={isFiltered ? 'secondary' : 'ghost'}
            size="icon-sm"
            aria-label={`公開ステータスで絞り込み（現在: ${currentOption.label}）`}
            title={`公開ステータス: ${currentOption.label}`}
          >
            <Filter size={15} aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        {isFiltered ? (
          <span className={styles.activeDot} aria-hidden="true" />
        ) : null}
      </span>

      <DropdownMenuContent sideOffset={6} align="end">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onValueChange(next as PostStatusFilterValue)}
        >
          {STATUS_OPTIONS.map((option, index) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              indicator={<Check size={14} aria-hidden="true" />}
              trailing={counts ? counts[option.value] : undefined}
              style={{ '--i': index } as CSSProperties}
            >
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
