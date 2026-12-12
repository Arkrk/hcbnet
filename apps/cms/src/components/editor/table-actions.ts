import type { Node as ProseMirrorNode, ResolvedPos } from '@tiptap/pm/model';
import { CellSelection, TableMap, cellAround } from '@tiptap/pm/tables';
import type { Editor } from '@tiptap/react';

export interface ActiveTableContext {
  tableNode: ProseMirrorNode;
  tablePos: number;
  /** 現在フォーカス中（または選択起点）セルのドキュメント開始位置 */
  cellPos: number;
  /** 選択対象セルのドキュメント開始位置配列（単一セル時は1件、CellSelection 時は全選択セル） */
  cellPositions: number[];
  /** 行選択・列選択・複数セル選択（CellSelection）状態かどうか */
  isCellSelection: boolean;
  rowIndex: number;
  colIndex: number;
  rowCount: number;
  colCount: number;
  hasHeaderRow: boolean;
  hasHeaderColumn: boolean;
}

/**
 * 現在のエディタ選択位置から、最も近いテーブルセルの直前を指す ResolvedPos を取得する。
 * `CellSelection` と通常キャレット／テキスト選択の両方に対応する。
 *
 * @param editor Tiptap エディタインスタンス
 * @returns セル直前の ResolvedPos。テーブル外の場合は `null`
 */
function resolveActiveCellPos(editor: Editor): ResolvedPos | null {
  const { selection } = editor.state;
  if (selection instanceof CellSelection) {
    return selection.$anchorCell;
  }
  return cellAround(selection.$from);
}

/**
 * 現在のカーソルまたはセル選択がテーブル内にある場合、対象テーブルおよびセルの
 * ドキュメント位置・行番号・列番号・見出し行／見出し列の状態を解析して返す。
 *
 * @param editor Tiptap エディタインスタンス
 * @returns テーブルコンテキスト情報。カーソルがテーブル外にある場合は `null`
 */
export function getActiveTableContext(editor: Editor | null): ActiveTableContext | null {
  if (!editor || editor.isDestroyed) {
    return null;
  }

  const { selection } = editor.state;
  const $cell = resolveActiveCellPos(editor);
  if (!$cell || $cell.depth < 2) {
    return null;
  }

  const tableNode = $cell.node(-1);
  if (tableNode.type.name !== 'table') {
    return null;
  }

  const tablePos = $cell.before(-1);
  const tableStart = $cell.start(-1);
  const map = TableMap.get(tableNode);
  const cellPos = $cell.pos;

  let rowIndex = 0;
  let colIndex = 0;
  try {
    const cellRect = map.findCell(cellPos - tableStart);
    rowIndex = cellRect.top;
    colIndex = cellRect.left;
  } catch {
    return null;
  }

  const isCellSelection = selection instanceof CellSelection;
  const cellPositions: number[] = [];
  if (isCellSelection) {
    selection.forEachCell((_node, pos) => {
      cellPositions.push(pos);
    });
  }
  if (cellPositions.length === 0) {
    cellPositions.push(cellPos);
  }

  const rowCount = tableNode.childCount;
  const firstRow = rowCount > 0 ? tableNode.child(0) : null;
  const colCount = firstRow ? firstRow.childCount : 0;

  let hasHeaderRow = colCount > 0;
  if (firstRow) {
    for (let c = 0; c < colCount; c += 1) {
      if (firstRow.child(c).type.name !== 'tableHeader') {
        hasHeaderRow = false;
        break;
      }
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
    cellPos,
    cellPositions,
    isCellSelection,
    rowIndex,
    colIndex,
    rowCount,
    colCount,
    hasHeaderRow,
    hasHeaderColumn,
  };
}

/**
 * 現在のセルが含まれる行全体を `CellSelection` で選択する。
 *
 * @param editor Tiptap エディタインスタンス
 * @returns 選択を実行できた場合は `true`
 */
export function selectTableRow(editor: Editor | null): boolean {
  if (!editor || editor.isDestroyed) {
    return false;
  }
  const { selection } = editor.state;
  const $anchor =
    selection instanceof CellSelection
      ? selection.$anchorCell
      : cellAround(selection.$from);
  if (!$anchor) {
    return false;
  }
  const $head = selection instanceof CellSelection ? selection.$headCell : $anchor;
  const tr = editor.state.tr.setSelection(CellSelection.rowSelection($anchor, $head));
  editor.view.dispatch(tr);
  editor.view.focus();
  return true;
}

/**
 * 現在のセルが含まれる列全体を `CellSelection` で選択する。
 *
 * @param editor Tiptap エディタインスタンス
 * @returns 選択を実行できた場合は `true`
 */
export function selectTableColumn(editor: Editor | null): boolean {
  if (!editor || editor.isDestroyed) {
    return false;
  }
  const { selection } = editor.state;
  const $anchor =
    selection instanceof CellSelection
      ? selection.$anchorCell
      : cellAround(selection.$from);
  if (!$anchor) {
    return false;
  }
  const $head = selection instanceof CellSelection ? selection.$headCell : $anchor;
  const tr = editor.state.tr.setSelection(CellSelection.colSelection($anchor, $head));
  editor.view.dispatch(tr);
  editor.view.focus();
  return true;
}

/**
 * 現在のセルが含まれるテーブルの全セルを `CellSelection` で選択する。
 *
 * @param editor Tiptap エディタインスタンス
 * @returns 選択を実行できた場合は `true`
 */
export function selectEntireTable(editor: Editor | null): boolean {
  if (!editor || editor.isDestroyed) {
    return false;
  }
  const $cell = resolveActiveCellPos(editor);
  if (!$cell) {
    return false;
  }
  const tableNode = $cell.node(-1);
  if (tableNode.type.name !== 'table') {
    return false;
  }
  const tableStart = $cell.start(-1);
  const map = TableMap.get(tableNode);
  if (map.map.length === 0) {
    return false;
  }
  const firstCellPos = tableStart + map.map[0]!;
  const lastCellPos = tableStart + map.map[map.map.length - 1]!;
  const tr = editor.state.tr.setSelection(
    CellSelection.create(editor.state.doc, firstCellPos, lastCellPos),
  );
  editor.view.dispatch(tr);
  editor.view.focus();
  return true;
}
