import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Editor } from '@tiptap/react';

export interface ActiveTableContext {
  tableNode: ProseMirrorNode;
  tablePos: number;
  rowIndex: number;
  colIndex: number;
  rowCount: number;
  colCount: number;
  hasHeaderRow: boolean;
  hasHeaderColumn: boolean;
}

/**
 * 現在のカーソル位置がテーブル内にある場合、対象テーブルのノード位置・行番号・列番号・
 * 見出し行／見出し列の状態を解析して返す。
 *
 * @param editor Tiptap エディタインスタンス
 * @returns テーブルコンテキスト情報。カーソルがテーブル外にある場合は `null`
 */
export function getActiveTableContext(editor: Editor | null): ActiveTableContext | null {
  if (!editor) {
    return null;
  }

  const { $from } = editor.state.selection;
  let tableDepth = -1;
  let rowDepth = -1;
  let cellDepth = -1;

  for (let depth = $from.depth; depth >= 0; depth -= 1) {
    const nodeName = $from.node(depth).type.name;
    if (cellDepth === -1 && (nodeName === 'tableCell' || nodeName === 'tableHeader')) {
      cellDepth = depth;
    } else if (rowDepth === -1 && nodeName === 'tableRow') {
      rowDepth = depth;
    } else if (tableDepth === -1 && nodeName === 'table') {
      tableDepth = depth;
      break;
    }
  }

  if (tableDepth === -1 || rowDepth === -1 || cellDepth === -1) {
    return null;
  }

  const tableNode = $from.node(tableDepth);
  const tablePos = $from.before(tableDepth);
  const rowIndex = $from.index(tableDepth);
  const colIndex = $from.index(rowDepth);
  const rowCount = tableNode.childCount;
  const firstRow = tableNode.child(0);
  const colCount = firstRow.childCount;

  let hasHeaderRow = colCount > 0;
  for (let c = 0; c < colCount; c += 1) {
    if (firstRow.child(c).type.name !== 'tableHeader') {
      hasHeaderRow = false;
      break;
    }
  }

  let hasHeaderColumn = rowCount > 0;
  for (let r = 0; r < rowCount; r += 1) {
    const row = tableNode.child(r);
    if (row.childCount === 0 || row.child(0).type.name !== 'tableHeader') {
      hasHeaderColumn = false;
      break;
    }
  }

  return {
    tableNode,
    tablePos,
    rowIndex,
    colIndex,
    rowCount,
    colCount,
    hasHeaderRow,
    hasHeaderColumn,
  };
}
