'use client';

import { useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from 'reicon-react';
import type { ThemeMode } from '@hcbnet/types';
import { Button } from '@/components/arc/button/button';

const OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'light', label: 'ライト' },
  { value: 'dark', label: 'ダーク' },
  { value: 'system', label: 'システム' },
];

/**
 * `useSyncExternalStore` 用の空の購読関数。クライアントマウント状態の判定に使用する。
 *
 * @returns 購読解除用の空関数
 */
const emptySubscribe = () => () => {};

/**
 * CMS管理画面用のカラーテーマ切替ボタングループ（ライト / ダーク / システム）。
 * `next-themes` を介してテーマ状態を切り替え、SSR時のハイドレーション不一致を回避する。
 *
 * @returns テーマ切替UIのJSX要素
 */
export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  return (
    <div
      role="group"
      aria-label="カラーテーマ切替"
      className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-(--border) bg-(--surface-muted) p-1"
    >
      {OPTIONS.map((option) => {
        const Icon =
          option.value === 'light'
            ? Sun
            : option.value === 'dark'
              ? Moon
              : Monitor;
        const active = mounted && (theme ?? 'system') === option.value;

        return (
          <Button
            key={option.value}
            type="button"
            size="icon-sm"
            variant={active ? 'secondary' : 'ghost'}
            aria-label={`${option.label}テーマ`}
            aria-pressed={active}
            onClick={() => setTheme(option.value)}
          >
            <Icon size={15} aria-hidden="true" />
          </Button>
        );
      })}
    </div>
  );
}
