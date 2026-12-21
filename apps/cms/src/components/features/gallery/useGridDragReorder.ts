'use client';

import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface GridDragVisualState {
  groupKey: string;
  fromIndex: number;
  insertIndex: number;
}

export interface UseGridDragReorderOptions {
  /** 並べ替えを有効にするか（絞り込み中や保存中は `false`） */
  enabled: boolean;
  /** ドロップまたはキーボード操作で並べ替えが確定した際のコールバック */
  onReorder: (groupKey: string, fromIndex: number, insertIndex: number) => void;
  /** ライブリージョン読み上げ時の項目単位名称（例: `'ガジェット'`） */
  itemUnitLabel?: string;
}

interface PendingDragState {
  pointerId: number;
  groupKey: string;
  fromIndex: number;
  startX: number;
  startY: number;
  active: boolean;
  insertIndex: number;
}

const DRAG_THRESHOLD_PX = 6;

/**
 * 配列要素を `fromIndex` から挿入先 `insertIndex`（`0..length`）へ移動した新しい配列を返す。
 * 実質的な位置変化がない場合は元の配列参照をそのまま返す。
 *
 * @param items 元の配列
 * @param fromIndex 移動元インデックス
 * @param insertIndex 挿入先インデックス（`0..items.length`）
 * @returns 並べ替え後の配列
 */
export function reorderArrayByInsertIndex<T>(
  items: T[],
  fromIndex: number,
  insertIndex: number,
): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    insertIndex < 0 ||
    insertIndex > items.length
  ) {
    return items;
  }
  const targetIndex = insertIndex > fromIndex ? insertIndex - 1 : insertIndex;
  if (targetIndex === fromIndex) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) {
    return items;
  }
  next.splice(targetIndex, 0, moved);
  return next;
}

/**
 * 2D 折り返しグリッド上の要素 DOM 配列から、ポインター座標に対応する挿入インデックス（`0..count`）を算出する。
 *
 * @param elements 同一グループ内のグリッド要素配列
 * @param clientX ポインター X 座標
 * @param clientY ポインター Y 座標
 * @returns 挿入先インデックス（`0..elements.length`）
 */
function computeGridDropInsertIndex(
  elements: Array<HTMLElement | null>,
  clientX: number,
  clientY: number,
): number {
  const entries = elements
    .map((el, index) => (el ? { index, rect: el.getBoundingClientRect() } : null))
    .filter((entry): entry is { index: number; rect: DOMRect } => entry !== null);

  if (entries.length === 0) {
    return 0;
  }

  let bestRowDist = Number.POSITIVE_INFINITY;
  let bestRowCenterY = entries[0]!.rect.top + entries[0]!.rect.height / 2;

  for (const entry of entries) {
    const centerY = entry.rect.top + entry.rect.height / 2;
    const dist =
      clientY >= entry.rect.top && clientY <= entry.rect.bottom
        ? 0
        : Math.abs(clientY - centerY);
    if (dist < bestRowDist) {
      bestRowDist = dist;
      bestRowCenterY = centerY;
    }
  }

  const rowEntries = entries.filter((entry) => {
    const centerY = entry.rect.top + entry.rect.height / 2;
    return Math.abs(centerY - bestRowCenterY) <= Math.max(entry.rect.height * 0.6, 24);
  });

  if (rowEntries.length === 0) {
    return entries.length;
  }

  for (const entry of rowEntries) {
    const midX = entry.rect.left + entry.rect.width / 2;
    if (clientX < midX) {
      return entry.index;
    }
  }

  const lastInRow = rowEntries[rowEntries.length - 1];
  return lastInRow ? lastInRow.index + 1 : entries.length;
}

/**
 * Gadgets / Girls のグリッド一覧で共通利用するドラッグ＆ドロップ並べ替えフック。
 * クリック操作と競合しない移動閾値判定、ドロップ位置エッジ表示、Escape キャンセル、
 * およびキーボード操作フォールバック＋ライブリージョン読み上げを提供する。
 *
 * @param options 有効状態・確定コールバック・読み上げ単位ラベル
 * @returns 要素 ref 登録関数・イベントハンドラ・ドラッグ視覚状態・アナウンス文言
 */
export function useGridDragReorder({
  enabled,
  onReorder,
  itemUnitLabel = '項目',
}: UseGridDragReorderOptions) {
  const [dragVisual, setDragVisual] = useState<GridDragVisualState | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const itemRefsByGroup = useRef<Map<string, Array<HTMLElement | null>>>(new Map());
  const pendingRef = useRef<PendingDragState | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const announceTimerRef = useRef<number | null>(null);
  const onReorderRef = useRef(onReorder);

  useEffect(() => {
    onReorderRef.current = onReorder;
  }, [onReorder]);

  /**
   * 視覚的に隠された polite ライブリージョンへ操作結果を遅延通知する。
   *
   * @param message 読み上げ文言
   */
  const announce = useCallback((message: string) => {
    setLiveAnnouncement('');
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    announceTimerRef.current = window.setTimeout(() => {
      setLiveAnnouncement(message);
      announceTimerRef.current = null;
    }, 60);
  }, []);

  /**
   * 進行中または待機中のドラッグ状態をクリーンアップする。
   */
  const clearDragState = useCallback(() => {
    if (pendingRef.current?.active) {
      document.body.style.userSelect = '';
    }
    pendingRef.current = null;
    setDragVisual(null);
  }, []);

  useEffect(() => {
    return () => {
      if (pendingRef.current?.active) {
        document.body.style.userSelect = '';
      }
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  // グローバルポインター移動・解放および Escape キャンセルを監視
  useEffect(() => {
    /**
     * ポインター移動時にドラッグ開始判定とドロップ位置再計算を行う。
     *
     * @param event ネイティブポインタームーブイベント
     */
    function handleWindowPointerMove(event: PointerEvent) {
      const pending = pendingRef.current;
      if (!pending || pending.pointerId !== event.pointerId) {
        return;
      }

      if (!pending.active) {
        const dist = Math.hypot(
          event.clientX - pending.startX,
          event.clientY - pending.startY,
        );
        if (dist < DRAG_THRESHOLD_PX) {
          return;
        }
        pending.active = true;
        document.body.style.userSelect = 'none';
      }

      const groupElements = itemRefsByGroup.current.get(pending.groupKey) ?? [];
      const nextInsert = computeGridDropInsertIndex(
        groupElements,
        event.clientX,
        event.clientY,
      );
      if (pending.insertIndex !== nextInsert) {
        pending.insertIndex = nextInsert;
      }
      setDragVisual((prev) =>
        prev &&
        prev.groupKey === pending.groupKey &&
        prev.fromIndex === pending.fromIndex &&
        prev.insertIndex === nextInsert
          ? prev
          : {
              groupKey: pending.groupKey,
              fromIndex: pending.fromIndex,
              insertIndex: nextInsert,
            },
      );
    }

    /**
     * ポインター解放時にドラッグ中であれば並べ替えを確定し、直後の誤クリックを抑止する。
     *
     * @param event ネイティブポインターアップイベント
     */
    function handleWindowPointerUp(event: PointerEvent) {
      const pending = pendingRef.current;
      if (!pending || pending.pointerId !== event.pointerId) {
        return;
      }

      const wasActive = pending.active;
      const { groupKey, fromIndex, insertIndex } = pending;
      clearDragState();

      if (!wasActive) {
        return;
      }

      suppressClickUntilRef.current = Date.now() + 350;
      const targetIndex = insertIndex > fromIndex ? insertIndex - 1 : insertIndex;
      if (targetIndex !== fromIndex) {
        onReorderRef.current(groupKey, fromIndex, insertIndex);
        announce(`${itemUnitLabel}を ${targetIndex + 1} 番目へ移動しました。`);
      }
    }

    /**
     * ポインターキャンセル時にドラッグを中断する。
     *
     * @param event ネイティブポインターキャンセルイベント
     */
    function handleWindowPointerCancel(event: PointerEvent) {
      const pending = pendingRef.current;
      if (!pending || pending.pointerId !== event.pointerId) {
        return;
      }
      clearDragState();
    }

    /**
     * ドラッグ中に Escape キーが押された場合は並べ替えをキャンセルする。
     *
     * @param event ネイティブキーボードイベント
     */
    function handleWindowKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !pendingRef.current?.active) {
        return;
      }
      event.preventDefault();
      clearDragState();
      suppressClickUntilRef.current = Date.now() + 200;
      announce(`${itemUnitLabel}の並べ替えをキャンセルしました。`);
    }

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerCancel);
    window.addEventListener('keydown', handleWindowKeyDown, true);

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerCancel);
      window.removeEventListener('keydown', handleWindowKeyDown, true);
    };
  }, [announce, clearDragState, itemUnitLabel]);

  /**
   * グループ内の指定インデックスに対応する DOM 要素 ref を登録する。
   *
   * @param groupKey グループ識別キー
   * @param index グループ内インデックス
   * @param total グループ内の現在総数
   * @returns ref コールバック関数
   */
  const registerItemRef = useCallback(
    (groupKey: string, index: number, total: number) =>
      (el: HTMLElement | null) => {
        let list = itemRefsByGroup.current.get(groupKey);
        if (!list) {
          list = [];
          itemRefsByGroup.current.set(groupKey, list);
        }
        list.length = total;
        list[index] = el;
      },
    [],
  );

  /**
   * カードまたはドラッグハンドル上のポインターダウンを捕捉してドラッグ待機を開始する。
   *
   * @param event React ポインターイベント
   * @param groupKey グループ識別キー
   * @param index ドラッグ元インデックス
   * @param total グループ内の現在総数
   * @param fromHandle ドラッグハンドルからの開始かどうか
   */
  const handleItemPointerDown = useCallback(
    (
      event: ReactPointerEvent<HTMLElement>,
      groupKey: string,
      index: number,
      total: number,
      fromHandle = false,
    ) => {
      if (!enabled || total <= 1 || event.button !== 0) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (!fromHandle && target?.closest('[data-no-drag="true"]')) {
        return;
      }
      // タッチ端末ではページ縦スクロールと衝突しないようドラッグハンドル起点のみ有効化
      if (event.pointerType === 'touch' && !fromHandle) {
        return;
      }
      if (fromHandle) {
        event.preventDefault();
        event.stopPropagation();
      }
      pendingRef.current = {
        pointerId: event.pointerId,
        groupKey,
        fromIndex: index,
        startX: event.clientX,
        startY: event.clientY,
        active: false,
        insertIndex: index,
      };
    },
    [enabled],
  );

  /**
   * ドラッグハンドル上の矢印キー操作で並べ替えを行うアクセシビリティ用ハンドラ。
   *
   * @param event React キーボードイベント
   * @param groupKey グループ識別キー
   * @param index 対象インデックス
   * @param total グループ内の現在総数
   */
  const handleHandleKeyDown = useCallback(
    (
      event: ReactKeyboardEvent<HTMLElement>,
      groupKey: string,
      index: number,
      total: number,
    ) => {
      if (!enabled || total <= 1) {
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        if (index <= 0) {
          return;
        }
        event.preventDefault();
        onReorderRef.current(groupKey, index, index - 1);
        announce(`${itemUnitLabel}を ${index} 番目へ移動しました。`);
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        if (index >= total - 1) {
          return;
        }
        event.preventDefault();
        onReorderRef.current(groupKey, index, index + 2);
        announce(`${itemUnitLabel}を ${index + 2} 番目へ移動しました。`);
      }
    },
    [announce, enabled, itemUnitLabel],
  );

  /**
   * ドラッグ直後の誤クリックを抑止すべきかを判定する。
   *
   * @returns クリックを抑止すべき場合は `true`
   */
  const shouldSuppressClick = useCallback(() => {
    return Date.now() < suppressClickUntilRef.current;
  }, []);

  return {
    dragVisual,
    liveAnnouncement,
    registerItemRef,
    handleItemPointerDown,
    handleHandleKeyDown,
    shouldSuppressClick,
  };
}
