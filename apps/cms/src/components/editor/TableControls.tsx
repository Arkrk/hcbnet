'use client';

import type { MouseEvent, RefObject } from 'react';
import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Plus,
  Trash,
} from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { ButtonGroup } from '@/components/arc/button-group/button-group';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@/components/arc/toggle-group/toggle-group';
import { Tooltip } from '@/components/arc/tooltip/tooltip';
import {
  getActiveTableContext,
  moveTableColumn,
  moveTableRow,
  type ActiveTableContext,
} from './table-actions';

export interface TableControlsProps {
  editor: Editor | null;
  containerRef: RefObject<HTMLDivElement | null>;
}

interface TableRectState {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * トグル押下時にテーブルセルのフォーカスが外れないようにする。
 *
 * @param event マウスダウンイベント
 */
function keepCellFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

/**
 * Notion のテーブル編集体験を参考に、テーブル選択中のみ表示される
 * Arc UI コンポーネントベースのコンテキスト操作バー（行・列の追加/削除/並べ替え・見出し行/列切替・テーブル削除）と
 * テーブル右端／下端のクイック追加ハンドルを提供するコンポーネント。
 *
 * @param props Tiptap エディタインスタンスおよびエディタコンテナ参照
 * @returns テーブル操作 UI の JSX 要素
 */
export function TableControls({ editor, containerRef }: TableControlsProps) {
  const [tableState, setTableState] = useState<{
    ctx: ActiveTableContext;
    rect: TableRectState;
  } | null>(null);

  useEffect(() => {
    if (!editor) {
      return;
    }

    /**
     * 現在フォーカス中のテーブル状態とコンテナ相対座標を再計測する。
     */
    function syncTableOverlay() {
      if (!editor || editor.isDestroyed) {
        return;
      }
      const ctx = getActiveTableContext(editor);
      const container = containerRef.current;
      if (!ctx || !container) {
        setTableState(null);
        return;
      }

      const dom = editor.view.nodeDOM(ctx.tablePos);
      const tableEl =
        dom instanceof HTMLElement
          ? dom.tagName === 'TABLE'
            ? dom
            : dom.querySelector('table')
          : null;

      if (!tableEl) {
        setTableState(null);
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const rect = tableEl.getBoundingClientRect();

      setTableState({
        ctx,
        rect: {
          top: rect.top - containerRect.top,
          left: rect.left - containerRect.left,
          width: rect.width,
          height: rect.height,
        },
      });
    }

    syncTableOverlay();
    editor.on('selectionUpdate', syncTableOverlay);
    editor.on('transaction', syncTableOverlay);
    window.addEventListener('resize', syncTableOverlay);

    return () => {
      editor.off('selectionUpdate', syncTableOverlay);
      editor.off('transaction', syncTableOverlay);
      window.removeEventListener('resize', syncTableOverlay);
    };
  }, [editor, containerRef]);

  if (!editor || !tableState) {
    return null;
  }

  const { ctx, rect } = tableState;
  const canMoveRowUp = ctx.rowIndex > 0;
  const canMoveRowDown = ctx.rowIndex < ctx.rowCount - 1;
  const canMoveColLeft = ctx.colIndex > 0;
  const canMoveColRight = ctx.colIndex < ctx.colCount - 1;

  const activeHeaders: string[] = [];
  if (ctx.hasHeaderRow) activeHeaders.push('headerRow');
  if (ctx.hasHeaderColumn) activeHeaders.push('headerCol');

  /**
   * 見出し行・見出し列のトグルグループ変更を Tiptap コマンドへ反映する。
   *
   * @param next 新しい選択配列
   */
  function handleHeaderToggleChange(next: string[]) {
    if (!editor) return;
    const changed =
      next.find((item) => !activeHeaders.includes(item)) ??
      activeHeaders.find((item) => !next.includes(item));
    if (changed === 'headerRow') {
      editor.chain().focus().toggleHeaderRow().run();
    } else if (changed === 'headerCol') {
      editor.chain().focus().toggleHeaderColumn().run();
    }
  }

  return (
    <>
      {/* テーブル直上コンテキスト操作バー（Arc UI 部品で構成） */}
      <div
        role="toolbar"
        aria-label="テーブル操作メニュー"
        className="flex flex-wrap items-center gap-2 border-b border-(--border) bg-(--surface) px-3 py-2"
      >
        <div className="flex items-center gap-1.5">
          <span
            className="tabular-nums text-(--text-muted)"
            style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}
          >
            行 {ctx.rowIndex + 1}/{ctx.rowCount}
          </span>
          <ButtonGroup
            label="行の操作"
            size="sm"
            items={[
              {
                id: 'addRowBefore',
                label: '上に行',
                icon: <Plus size={14} aria-hidden="true" />,
                onSelect: () => editor.chain().focus().addRowBefore().run(),
              },
              {
                id: 'addRowAfter',
                label: '下に行',
                icon: <Plus size={14} aria-hidden="true" />,
                onSelect: () => editor.chain().focus().addRowAfter().run(),
              },
              {
                id: 'moveRowUp',
                label: '行を上に移動',
                icon: <ArrowUp size={14} aria-hidden="true" />,
                iconOnly: true,
                disabled: !canMoveRowUp,
                onSelect: () => moveTableRow(editor, -1),
              },
              {
                id: 'moveRowDown',
                label: '行を下に移動',
                icon: <ArrowDown size={14} aria-hidden="true" />,
                iconOnly: true,
                disabled: !canMoveRowDown,
                onSelect: () => moveTableRow(editor, 1),
              },
            ]}
            menu={{
              label: '行の追加操作',
              items: [
                {
                  id: 'deleteRow',
                  label: '現在の行を削除',
                  icon: <Trash size={14} aria-hidden="true" />,
                  destructive: true,
                  disabled: ctx.rowCount <= 1,
                  onSelect: () => editor.chain().focus().deleteRow().run(),
                },
              ],
            }}
          />
        </div>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px bg-(--border)"
        />

        <div className="flex items-center gap-1.5">
          <span
            className="tabular-nums text-(--text-muted)"
            style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}
          >
            列 {ctx.colIndex + 1}/{ctx.colCount}
          </span>
          <ButtonGroup
            label="列の操作"
            size="sm"
            items={[
              {
                id: 'addColBefore',
                label: '左に列',
                icon: <Plus size={14} aria-hidden="true" />,
                onSelect: () => editor.chain().focus().addColumnBefore().run(),
              },
              {
                id: 'addColAfter',
                label: '右に列',
                icon: <Plus size={14} aria-hidden="true" />,
                onSelect: () => editor.chain().focus().addColumnAfter().run(),
              },
              {
                id: 'moveColLeft',
                label: '列を左に移動',
                icon: <ArrowLeft size={14} aria-hidden="true" />,
                iconOnly: true,
                disabled: !canMoveColLeft,
                onSelect: () => moveTableColumn(editor, -1),
              },
              {
                id: 'moveColRight',
                label: '列を右に移動',
                icon: <ArrowRight size={14} aria-hidden="true" />,
                iconOnly: true,
                disabled: !canMoveColRight,
                onSelect: () => moveTableColumn(editor, 1),
              },
            ]}
            menu={{
              label: '列の追加操作',
              items: [
                {
                  id: 'deleteCol',
                  label: '現在の列を削除',
                  icon: <Trash size={14} aria-hidden="true" />,
                  destructive: true,
                  disabled: ctx.colCount <= 1,
                  onSelect: () => editor.chain().focus().deleteColumn().run(),
                },
              ],
            }}
          />
        </div>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px bg-(--border)"
        />

        <ToggleGroup
          type="multiple"
          size="sm"
          label="見出しセル設定"
          value={activeHeaders}
          onValueChange={handleHeaderToggleChange}
        >
          <ToggleGroupItem
            value="headerRow"
            label="見出し行の切り替え"
            onMouseDown={keepCellFocus}
          >
            見出し行
          </ToggleGroupItem>
          <ToggleGroupItem
            value="headerCol"
            label="見出し列の切り替え"
            onMouseDown={keepCellFocus}
          >
            見出し列
          </ToggleGroupItem>
        </ToggleGroup>

        <Button
          type="button"
          variant="danger"
          size="sm"
          onMouseDown={keepCellFocus}
          onClick={() => editor.chain().focus().deleteTable().run()}
        >
          <Trash size={14} aria-hidden="true" />
          <span>表を削除</span>
        </Button>
      </div>

      {/* Notion 風：テーブル右端のクイック列追加ハンドル */}
      <Tooltip content="右に列を追加" side="right">
        <button
          type="button"
          aria-label="右に列を追加"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.chain().focus().addColumnAfter().run()}
          className="absolute z-10 flex w-5 items-center justify-center rounded-r-[8px] border border-l-0 border-(--border) bg-(--surface-muted) text-(--text-muted) transition-colors hover:bg-(--accent-subtle) hover:text-(--accent)"
          style={{
            top: rect.top,
            left: rect.left + rect.width,
            height: rect.height,
          }}
        >
          <Plus size={12} aria-hidden="true" />
        </button>
      </Tooltip>

      {/* Notion 風：テーブル下端のクイック行追加ハンドル */}
      <Tooltip content="下に行を追加" side="bottom">
        <button
          type="button"
          aria-label="下に行を追加"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.chain().focus().addRowAfter().run()}
          className="absolute z-10 flex h-5 items-center justify-center rounded-b-[8px] border border-t-0 border-(--border) bg-(--surface-muted) text-(--text-muted) transition-colors hover:bg-(--accent-subtle) hover:text-(--accent)"
          style={{
            top: rect.top + rect.height,
            left: rect.left,
            width: rect.width,
          }}
        >
          <Plus size={12} aria-hidden="true" />
        </button>
      </Tooltip>
    </>
  );
}
