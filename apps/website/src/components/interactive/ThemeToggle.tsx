import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun, type IconProps } from 'reicon-react';
import type { ThemeMode } from '@hcbnet/types';
import { Button } from '@/components/ui/button';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
} from '@/components/ui/dropdown';

const STORAGE_KEY = 'color-scheme';

/**
 * `useSyncExternalStore` 用の空の購読関数。クライアントハイドレーション完了判定に使用する。
 *
 * @returns 購読解除用の空関数
 */
const emptySubscribe = () => () => {};

/**
 * `localStorage` から保存済みのテーマ設定（`'light'` / `'dark'`）を読み込む。
 * 未保存・不正値・ストレージアクセス失敗時は `'system'` を返す。
 *
 * @returns 読み込まれたテーマモード
 */
function readStoredMode(): ThemeMode {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // Ignore storage errors
  }
  return 'system';
}

/**
 * 指定されたテーマモードを `<meta name="color-scheme">` と `<html>` 要素の `.dark` クラスへ即座に反映する。
 * `'system'` の場合は OS の `prefers-color-scheme` に従って `.dark` クラスを切り替える。
 *
 * @param mode 適用するテーマモード（`'light'` / `'dark'` / `'system'`）
 */
function applyThemeMode(mode: ThemeMode): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const scheme = mode === 'system' ? 'light dark' : mode;
  if (meta) meta.setAttribute('content', scheme);

  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
}

const THEME_OPTIONS: Array<{
  value: ThemeMode;
  label: string;
  icon: React.ComponentType<IconProps>;
}> = [
  { value: 'light', label: 'ライト', icon: Sun },
  { value: 'dark', label: 'ダーク', icon: Moon },
  { value: 'system', label: 'システム', icon: Monitor },
];

/**
 * 公開ブログサイト用の3状態カラーテーマ切替ドロップダウントグル。
 * 汎用 `Dropdown`（`mode="toggle"`、`columns={3}`）を利用して、
 * Sun/Moon トリガーのクリックで吹き出し風ポップオーバーを開閉し、選択中アイコンを Filled で強調する。
 * `localStorage` への永続化、OSテーマ変更の追従、別タブ間の `storage` イベント同期を行う。
 *
 * @returns テーマ切替ドロップダウントグルのJSX要素
 */
export function ThemeToggle() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [mode, setMode] = useState<ThemeMode>(() =>
    typeof window === 'undefined' ? 'system' : readStoredMode(),
  );

  useEffect(() => {
    applyThemeMode(mode);

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      if (readStoredMode() === 'system') {
        applyThemeMode('system');
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        const next = readStoredMode();
        setMode(next);
        applyThemeMode(next);
      }
    };

    media.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      media.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [mode]);

  const handleSelect = useCallback((nextValue: string) => {
    const next: ThemeMode =
      nextValue === 'light' || nextValue === 'dark' ? nextValue : 'system';
    setMode(next);
    try {
      if (next === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
    applyThemeMode(next);
  }, []);

  return (
    <Dropdown
      mode="toggle"
      columns={3}
      value={mounted ? mode : ''}
      onValueChange={handleSelect}
      aria-label="カラーテーマ"
    >
      <DropdownTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="カラーテーマを切り替え"
        >
          <Sun size={18} className="block dark:hidden" />
          <Moon size={18} className="hidden dark:block" />
        </Button>
      </DropdownTrigger>
      <DropdownContent side="bottom" align="end" sideOffset={12}>
        {THEME_OPTIONS.map((option) => (
          <DropdownItem
            key={option.value}
            value={option.value}
            icon={option.icon}
          >
            {option.label}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}
