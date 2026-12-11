'use client';

import type { CSSProperties, FocusEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Filter } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { motionTokens } from '@/components/arc/lib/motion-tokens';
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

type HighlightState = {
  top: number;
  height: number;
  glide: boolean;
};

/**
 * 記事一覧のカテゴリタブバー右端に配置する公開ステータス絞り込みドロップダウン。
 * フィルタアイコン押下で「すべて」「公開済み」「下書き」を排他選択できるメニューを開く。
 *
 * @param props 現在の絞り込み値・変更コールバック・各ステータス件数
 * @returns 公開ステータス絞り込みドロップダウン JSX 要素
 */
export function PostStatusFilterMenu({
  value,
  onValueChange,
  counts,
}: PostStatusFilterMenuProps) {
  const reduced = useReducedMotion() ?? false;
  const [highlight, setHighlight] = useState<HighlightState | null>(null);
  const pointerRef = useRef(false);
  const clearTimerRef = useRef(0);

  useEffect(() => () => window.clearTimeout(clearTimerRef.current), []);

  const currentOption =
    STATUS_OPTIONS.find((item) => item.value === value) ?? STATUS_OPTIONS[0];
  const isFiltered = value !== 'all';

  /**
   * メニュー項目フォーカス移動時にハイライトバーの位置と高さを追従させる。
   *
   * @param event フォーカスイベント
   */
  function handleMenuFocus(event: FocusEvent<HTMLDivElement>) {
    const item =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>('[role="menuitemradio"]')
        : null;
    window.clearTimeout(clearTimerRef.current);

    if (!item) {
      clearTimerRef.current = window.setTimeout(
        () => setHighlight(null),
        pointerRef.current ? 70 : 0,
      );
      return;
    }

    const next = { top: item.offsetTop, height: item.offsetHeight };
    const glide = pointerRef.current;
    setHighlight((current) => ({ ...next, glide: glide && current !== null }));
  }

  return (
    <DropdownPrimitive.Root
      onOpenChange={(open) => {
        if (open) {
          window.clearTimeout(clearTimerRef.current);
          setHighlight(null);
        }
      }}
    >
      <span className={styles.triggerWrap}>
        <DropdownPrimitive.Trigger asChild>
          <Button
            type="button"
            variant={isFiltered ? 'secondary' : 'ghost'}
            size="icon-sm"
            aria-label={`公開ステータスで絞り込み（現在: ${currentOption.label}）`}
            title={`公開ステータス: ${currentOption.label}`}
          >
            <Filter size={15} aria-hidden="true" />
          </Button>
        </DropdownPrimitive.Trigger>
        {isFiltered ? (
          <span className={styles.activeDot} aria-hidden="true" />
        ) : null}
      </span>

      <DropdownPrimitive.Portal>
        <DropdownPrimitive.Content
          className={styles.menu}
          sideOffset={6}
          align="end"
          collisionPadding={12}
          loop
          onFocus={handleMenuFocus}
          onPointerMoveCapture={() => {
            pointerRef.current = true;
          }}
          onKeyDownCapture={() => {
            pointerRef.current = false;
          }}
        >
          <motion.span
            className={styles.highlight}
            aria-hidden="true"
            initial={false}
            animate={
              highlight
                ? { y: highlight.top, height: highlight.height, opacity: 1 }
                : { opacity: 0 }
            }
            transition={{
              default:
                highlight?.glide && !reduced
                  ? motionTokens.spring.morph
                  : { duration: 0 },
              opacity: {
                duration: reduced ? 0 : motionTokens.duration.instant,
              },
            }}
          />

          <DropdownPrimitive.RadioGroup
            value={value}
            onValueChange={(next) =>
              onValueChange(next as PostStatusFilterValue)
            }
          >
            {STATUS_OPTIONS.map((option, index) => (
              <DropdownPrimitive.RadioItem
                key={option.value}
                value={option.value}
                className={styles.item}
                style={{ '--i': index } as CSSProperties}
              >
                <span className={styles.checkSlot} aria-hidden="true">
                  <DropdownPrimitive.ItemIndicator>
                    <Check size={14} aria-hidden="true" />
                  </DropdownPrimitive.ItemIndicator>
                </span>
                <span className={styles.label}>{option.label}</span>
                {counts ? (
                  <span className={styles.count}>{counts[option.value]}</span>
                ) : null}
              </DropdownPrimitive.RadioItem>
            ))}
          </DropdownPrimitive.RadioGroup>
        </DropdownPrimitive.Content>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Root>
  );
}
