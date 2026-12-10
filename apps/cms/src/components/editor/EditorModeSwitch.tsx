'use client';

import type { EditorViewMode } from './editor-types';
import styles from './EditorModeSwitch.module.css';

export interface EditorModeSwitchProps {
  mode: EditorViewMode;
  onModeChange: (nextMode: EditorViewMode) => void;
  className?: string;
}

const MODE_SWITCH_ITEMS: Array<{ value: EditorViewMode; label: string }> = [
  { value: 'rich', label: 'エディタ' },
  { value: 'markdown', label: 'ソース' },
  { value: 'preview', label: 'プレビュー' },
];

/**
 * エディタペイン下部左側に配置する軽量な表示モード切替コンポーネント（Arc UI 未使用）。
 * 「エディタ / ソース / プレビュー」の 3 状態を、選択中のみ角丸の背景チップで示す。
 *
 * @param props 現在の表示モード・切替ハンドラ・追加クラス名
 * @returns 表示モード切替 JSX 要素
 */
export function EditorModeSwitch({
  mode,
  onModeChange,
  className,
}: EditorModeSwitchProps) {
  const groupClass = className ? `${styles.group} ${className}` : styles.group;

  return (
    <div
      role="group"
      aria-label="エディタ表示モード"
      className={groupClass}
    >
      {MODE_SWITCH_ITEMS.map((item) => {
        const isActive = mode === item.value;
        return (
          <button
            key={item.value}
            type="button"
            className={styles.item}
            aria-pressed={isActive}
            onClick={() => onModeChange(item.value)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
