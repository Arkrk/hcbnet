import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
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

/**
 * 移動先セルの開始位置を計算し、カーソルを移動後のセル先頭へ配置する。
 *
 * @param tableNode 再構築後のテーブルノード
 * @param tablePos テーブルノードのドキュメント内開始位置
 * @param targetRow フォーカス先の行インデックス
 * @param targetCol フォーカス先の列インデックス
 * @returns 移動先セル内のテキスト選択可能位置
 */
function findCellInnerPos(
  tableNode: ProseMirrorNode,
  tablePos: number,
  targetRow: number,
  targetCol: number,
): number {
  let pos = tablePos + 1; // table 開始タグの直後
  for (let r = 0; r < tableNode.childCount; r += 1) {
    const row = tableNode.child(r);
    if (r === targetRow) {
      let cellPos = pos + 1; // tableRow 開始タグの直後
      for (let c = 0; c < row.childCount; c += 1) {
        const cell = row.child(c);
        if (c === targetCol) {
          return cellPos + 2; // cell -> paragraph 開始位置
        }
        cellPos += cell.nodeSize;
      }
    }
    pos += row.nodeSize;
  }
  return tablePos + 3;
}

/**
 * 現在の行を上下に1つ並べ替える。
 * 各位置のセル種別（見出しセル `tableHeader` / 通常セル `tableCell`）を保持したまま
 * セル内容を入れ替えるため、見出し行スタイルを維持しつつ安全に並べ替えられる。
 *
 * @param editor Tiptap エディタインスタンス
 * @param direction `-1` で上へ移動、`1` で下へ移動
 * @returns 移動を実行できた場合は `true`
 */
export function moveTableRow(editor: Editor, direction: -1 | 1): boolean {
  const ctx = getActiveTableContext(editor);
  if (!ctx) {
    return false;
  }

  const targetRowIndex = ctx.rowIndex + direction;
  if (targetRowIndex < 0 || targetRowIndex >= ctx.rowCount) {
    return false;
  }

  const rows: ProseMirrorNode[] = [];
  for (let r = 0; r < ctx.rowCount; r += 1) {
    rows.push(ctx.tableNode.child(r));
  }

  const rowA = rows[ctx.rowIndex]!;
  const rowB = rows[targetRowIndex]!;

  // 各行位置がもともと持つセル種別（tableHeader / tableCell）を保持して中身をスワップ
  if (rowA.childCount === rowB.childCount) {
    const nextRowA = rowA.type.create(
      rowA.attrs,
      Array.from({ length: rowA.childCount }, (_, c) =>
        rowA.child(c).type.create(rowA.child(c).attrs, rowB.child(c).content),
      ),
    );
    const nextRowB = rowB.type.create(
      rowB.attrs,
      Array.from({ length: rowB.childCount }, (_, c) =>
        rowB.child(c).type.create(rowB.child(c).attrs, rowA.child(c).content),
      ),
    );
    rows[ctx.rowIndex] = nextRowA;
    rows[targetRowIndex] = nextRowB;
  } else {
    rows[ctx.rowIndex] = rowB;
    rows[targetRowIndex] = rowA;
  }

  const nextTable = ctx.tableNode.type.create(ctx.tableNode.attrs, rows);
  const { tr } = editor.state;
  tr.replaceWith(ctx.tablePos, ctx.tablePos + ctx.tableNode.nodeSize, nextTable);

  const cursorPos = findCellInnerPos(
    nextTable,
    ctx.tablePos,
    targetRowIndex,
    ctx.colIndex,
  );
  tr.setSelection(TextSelection.near(tr.doc.resolve(cursorPos)));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
  return true;
}

/**
 * 現在の列を左右に1つ並べ替える。
 * 各位置のセル種別（見出し列 `tableHeader` / 通常セル `tableCell`）を保持したまま
 * セル内容をスワップし、カーソルも移動先セルへ追従させる。
 *
 * @param editor Tiptap エディタインスタンス
 * @param direction `-1` で左へ移動、`1` で右へ移動
 * @returns 移動を実行できた場合は `true`
 */
export function moveTableColumn(editor: Editor, direction: -1 | 1): boolean {
  const ctx = getActiveTableContext(editor);
  if (!ctx) {
    return false;
  }

  const targetColIndex = ctx.colIndex + direction;
  if (targetColIndex < 0 || targetColIndex >= ctx.colCount) {
    return false;
  }

  const rows: ProseMirrorNode[] = [];
  for (let r = 0; r < ctx.rowCount; r += 1) {
    const row = ctx.tableNode.child(r);
    if (ctx.colIndex >= row.childCount || targetColIndex >= row.childCount) {
      rows.push(row);
      continue;
    }

    const cells: ProseMirrorNode[] = [];
    for (let c = 0; c < row.childCount; c += 1) {
      cells.push(row.child(c));
    }

    const cellA = cells[ctx.colIndex]!;
    const cellB = cells[targetColIndex]!;
    cells[ctx.colIndex] = cellA.type.create(cellA.attrs, cellB.content);
    cells[targetColIndex] = cellB.type.create(cellB.attrs, cellA.content);

    rows.push(row.type.create(row.attrs, cells));
  }

  const nextTable = ctx.tableNode.type.create(ctx.tableNode.attrs, rows);
  const { tr } = editor.state;
  tr.replaceWith(ctx.tablePos, ctx.tablePos + ctx.tableNode.nodeSize, nextTable);

  const cursorPos = findCellInnerPos(
    nextTable,
    ctx.tablePos,
    ctx.rowIndex,
    targetColIndex,
  );
  tr.setSelection(TextSelection.near(tr.doc.resolve(cursorPos)));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
  return true;
}
