'use client';

import { useRef } from 'react';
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
import { Check, MoreH, Trash } from 'reicon-react';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/arc/dropdown-menu/dropdown-menu';
import rteStyles from '@/components/arc/rich-text-editor/rich-text-editor.module.css';
import {
  selectEntireTable,
  selectTableColumn,
  selectTableRow,
  type ActiveTableContext,
} from './table-actions';

export interface TableMoreMenuProps {
  editor: Editor;
  tableContext: ActiveTableContext;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * テーブル用フローティングツールバーの3点リーダメニュー。
 * Arc UI の `DropdownMenu` を用いて、選択範囲（行・列・テーブル）、
 * 行の追加／削除、列の追加／削除、ヘッダー行／列の切り替え、およびテーブル全体の削除を提供する。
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
  const actionTriggeredRef = useRef(false);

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
    <DropdownMenu
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          actionTriggeredRef.current = false;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DropdownMenuTrigger asChild>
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
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={12}
        onCloseAutoFocus={(event) => {
          if (actionTriggeredRef.current) {
            event.preventDefault();
            actionTriggeredRef.current = false;
          }
        }}
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>選択範囲</DropdownMenuLabel>
          <DropdownMenuItem
            icon={<Rows2 size={15} strokeWidth={1.75} />}
            onSelect={() => runTableAction(() => selectTableRow(editor))}
          >
            行を選択
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<Columns2 size={15} strokeWidth={1.75} />}
            onSelect={() => runTableAction(() => selectTableColumn(editor))}
          >
            列を選択
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<SquareDashed size={15} strokeWidth={1.75} />}
            onSelect={() => runTableAction(() => selectEntireTable(editor))}
          >
            テーブルを選択
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel>行</DropdownMenuLabel>
          <DropdownMenuItem
            icon={<Rows2PlusTop size={15} strokeWidth={1.75} />}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().addRowBefore().run();
              })
            }
          >
            上に行を追加
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<Rows2PlusBottom size={15} strokeWidth={1.75} />}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().addRowAfter().run();
              })
            }
          >
            下に行を追加
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<Rows2 size={15} strokeWidth={1.75} />}
            disabled={tableContext.rowCount <= 1}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().deleteRow().run();
              })
            }
          >
            行を削除
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel>列</DropdownMenuLabel>
          <DropdownMenuItem
            icon={<Columns2PlusLeft size={15} strokeWidth={1.75} />}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().addColumnBefore().run();
              })
            }
          >
            前に列を追加
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<Columns2PlusRight size={15} strokeWidth={1.75} />}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().addColumnAfter().run();
              })
            }
          >
            後に列を追加
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<Columns2 size={15} strokeWidth={1.75} />}
            disabled={tableContext.colCount <= 1}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().deleteColumn().run();
              })
            }
          >
            列を削除
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel>ヘッダー</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={tableContext.hasHeaderRow}
            indicator={<Check size={14} aria-hidden="true" />}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().toggleHeaderRow().run();
              })
            }
          >
            ヘッダー行を切り替え
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={tableContext.hasHeaderColumn}
            indicator={<Check size={14} aria-hidden="true" />}
            onSelect={() =>
              runTableAction(() => {
                editor.chain().focus().toggleHeaderColumn().run();
              })
            }
          >
            ヘッダー列を切り替え
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          icon={<Trash size={15} />}
          destructive
          onSelect={() =>
            runTableAction(() => {
              editor.chain().focus().deleteTable().run();
            })
          }
        >
          テーブルを削除
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
