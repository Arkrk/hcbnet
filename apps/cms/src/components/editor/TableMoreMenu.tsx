'use client';

import type { FocusEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu';
import type { Editor } from '@tiptap/react';
import {
  Columns2,
  Columns2PlusLeft,
  Columns2PlusRight,
  Rows2,
  Rows2PlusBottom,
  Rows2PlusTop,
  SquareDashed,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, MoreH, Trash } from 'reicon-react';
import { motionTokens } from '@/components/arc/lib/motion-tokens';
import rteStyles from '@/components/arc/rich-text-editor/rich-text-editor.module.css';
import {
  selectEntireTable,
  selectTableColumn,
  selectTableRow,
  type ActiveTableContext,
} from './table-actions';
import styles from './TableMoreMenu.module.css';

export interface TableMoreMenuProps {
  editor: Editor;
  tableContext: ActiveTableContext;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface MenuHighlightState {
  top: number;
  height: number;
  danger: boolean;
  glide: boolean;
}

/**
 * テーブル用フローティングツールバーの3点リーダメニュー。
 * 選択範囲（行・列・テーブル）、行の追加／削除、列の追加／削除、
 * ヘッダー行／列の切り替え、およびテーブル全体の削除を単一の Arc 準拠ドロップダウンで提供する。
 *
 * @param props Tiptap エディタ・現在のテーブル状態・メニュー開閉制御
 * @returns 3点リーダトリガーとドロップダウンメニューの JSX 要素
 */
export function TableMoreMenu({
  editor,
  tableContext,
  open,
  onOpenChange,
}: TableMoreMenuProps) {
  const reduced = Boolean(useReducedMotion());
  const [highlight, setHighlight] = useState<MenuHighlightState | null>(null);
  const pointerRef = useRef(false);
  const clearTimerRef = useRef(0);
  const actionTriggeredRef = useRef(false);

  useEffect(() => () => window.clearTimeout(clearTimerRef.current), []);

  /**
   * メニュー内のアイテムフォーカス変化に追従して滑走ハイライト座標を更新する。
   *
   * @param event フォーカスイベント
   */
  function handleMenuFocus(event: FocusEvent<HTMLDivElement>) {
    const item =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>(
            '[role="menuitem"], [role="menuitemcheckbox"]',
          )
        : null;
    window.clearTimeout(clearTimerRef.current);
    if (!item) {
      clearTimerRef.current = window.setTimeout(
        () => setHighlight(null),
        pointerRef.current ? 70 : 0,
      );
      return;
    }
    const next = {
      top: item.offsetTop,
      height: item.offsetHeight,
      danger: item.dataset.tone === 'danger',
    };
    const glide = pointerRef.current;
    setHighlight((current) => ({ ...next, glide: glide && current !== null }));
  }

  /**
   * メニューアクション実行時にトリガーへの自動フォーカス復帰を抑止し、
   * エディタ操作後にそのままセルへフォーカスを維持する。
   *
   * @param action 実行するテーブル操作関数
   */
  function runTableAction(action: () => void) {
    actionTriggeredRef.current = true;
    action();
  }

  return (
    <DropdownPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          window.clearTimeout(clearTimerRef.current);
          setHighlight(null);
          actionTriggeredRef.current = false;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DropdownPrimitive.Trigger asChild>
        <button
          type="button"
          className={rteStyles.tool}
          aria-label="テーブルのその他の操作"
          aria-pressed={open}
          title="テーブルのその他の操作"
          onMouseDown={(event) => event.preventDefault()}
        >
          <MoreH size={15} aria-hidden="true" />
        </button>
      </DropdownPrimitive.Trigger>

      <DropdownPrimitive.Portal>
        <DropdownPrimitive.Content
          className={styles.menu}
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          loop
          onFocus={handleMenuFocus}
          onPointerMoveCapture={() => {
            pointerRef.current = true;
          }}
          onKeyDownCapture={() => {
            pointerRef.current = false;
          }}
          onCloseAutoFocus={(event) => {
            if (actionTriggeredRef.current) {
              event.preventDefault();
              actionTriggeredRef.current = false;
            }
          }}
        >
          <motion.span
            className={styles.highlight}
            data-tone={highlight?.danger ? 'danger' : undefined}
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
              opacity: { duration: reduced ? 0 : motionTokens.duration.instant },
            }}
          />

          <DropdownPrimitive.Group>
            <DropdownPrimitive.Label className={styles.groupLabel}>
              選択範囲
            </DropdownPrimitive.Label>
            <DropdownPrimitive.Item
              className={styles.item}
              onSelect={() => runTableAction(() => selectTableRow(editor))}
            >
              <span className={styles.icon} aria-hidden="true">
                <Rows2 size={15} strokeWidth={1.75} />
              </span>
              <span>行を選択</span>
            </DropdownPrimitive.Item>
            <DropdownPrimitive.Item
              className={styles.item}
              onSelect={() => runTableAction(() => selectTableColumn(editor))}
            >
              <span className={styles.icon} aria-hidden="true">
                <Columns2 size={15} strokeWidth={1.75} />
              </span>
              <span>列を選択</span>
            </DropdownPrimitive.Item>
            <DropdownPrimitive.Item
              className={styles.item}
              onSelect={() => runTableAction(() => selectEntireTable(editor))}
            >
              <span className={styles.icon} aria-hidden="true">
                <SquareDashed size={15} strokeWidth={1.75} />
              </span>
              <span>テーブルを選択</span>
            </DropdownPrimitive.Item>
          </DropdownPrimitive.Group>

          <DropdownPrimitive.Separator className={styles.separator} />

          <DropdownPrimitive.Group>
            <DropdownPrimitive.Label className={styles.groupLabel}>
              行
            </DropdownPrimitive.Label>
            <DropdownPrimitive.Item
              className={styles.item}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().addRowBefore().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                <Rows2PlusTop size={15} strokeWidth={1.75} />
              </span>
              <span>上に行を追加</span>
            </DropdownPrimitive.Item>
            <DropdownPrimitive.Item
              className={styles.item}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().addRowAfter().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                <Rows2PlusBottom size={15} strokeWidth={1.75} />
              </span>
              <span>下に行を追加</span>
            </DropdownPrimitive.Item>
            <DropdownPrimitive.Item
              className={styles.item}
              disabled={tableContext.rowCount <= 1}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().deleteRow().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                <Rows2 size={15} strokeWidth={1.75} />
              </span>
              <span>行を削除</span>
            </DropdownPrimitive.Item>
          </DropdownPrimitive.Group>

          <DropdownPrimitive.Separator className={styles.separator} />

          <DropdownPrimitive.Group>
            <DropdownPrimitive.Label className={styles.groupLabel}>
              列
            </DropdownPrimitive.Label>
            <DropdownPrimitive.Item
              className={styles.item}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().addColumnBefore().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                <Columns2PlusLeft size={15} strokeWidth={1.75} />
              </span>
              <span>前に列を追加</span>
            </DropdownPrimitive.Item>
            <DropdownPrimitive.Item
              className={styles.item}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().addColumnAfter().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                <Columns2PlusRight size={15} strokeWidth={1.75} />
              </span>
              <span>後に列を追加</span>
            </DropdownPrimitive.Item>
            <DropdownPrimitive.Item
              className={styles.item}
              disabled={tableContext.colCount <= 1}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().deleteColumn().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                <Columns2 size={15} strokeWidth={1.75} />
              </span>
              <span>列を削除</span>
            </DropdownPrimitive.Item>
          </DropdownPrimitive.Group>

          <DropdownPrimitive.Separator className={styles.separator} />

          <DropdownPrimitive.Group>
            <DropdownPrimitive.Label className={styles.groupLabel}>
              ヘッダー
            </DropdownPrimitive.Label>
            <DropdownPrimitive.CheckboxItem
              className={styles.item}
              checked={tableContext.hasHeaderRow}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().toggleHeaderRow().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                {tableContext.hasHeaderRow ? <Check size={14} /> : null}
              </span>
              <span>ヘッダー行を切り替え</span>
            </DropdownPrimitive.CheckboxItem>
            <DropdownPrimitive.CheckboxItem
              className={styles.item}
              checked={tableContext.hasHeaderColumn}
              onSelect={() =>
                runTableAction(() => {
                  editor.chain().focus().toggleHeaderColumn().run();
                })
              }
            >
              <span className={styles.icon} aria-hidden="true">
                {tableContext.hasHeaderColumn ? <Check size={14} /> : null}
              </span>
              <span>ヘッダー列を切り替え</span>
            </DropdownPrimitive.CheckboxItem>
          </DropdownPrimitive.Group>

          <DropdownPrimitive.Separator className={styles.separator} />

          <DropdownPrimitive.Item
            className={`${styles.item} ${styles.destructive}`}
            data-tone="danger"
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().deleteTable().run();
              })
            }
          >
            <span className={styles.icon} aria-hidden="true">
              <Trash size={15} />
            </span>
            <span>テーブルを削除</span>
          </DropdownPrimitive.Item>
        </DropdownPrimitive.Content>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Root>
  );
}
