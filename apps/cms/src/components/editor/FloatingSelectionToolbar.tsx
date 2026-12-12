'use client';

import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { NodeSelection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import {
  AnimatePresence,
  animate,
  motion,
  useIsPresent,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import type { Transition, Variants } from 'motion/react';
import {
  Columns2PlusRight,
  Rows2PlusBottom,
  Strikethrough,
} from 'lucide-react';
import {
  ArrowLeft,
  Bold,
  CarouselH,
  Check,
  Code,
  EyeOff,
  GalleryAdd,
  Grid,
  Italic,
  Link2,
  LinkOff,
  QuoteUp,
  Trash,
} from 'reicon-react';
import { motionTokens } from '@/components/arc/lib/motion-tokens';
import { normalizeUrl } from '@/components/arc/rich-text-editor/rich-text-editor';
import rteStyles from '@/components/arc/rich-text-editor/rich-text-editor.module.css';
import { MediaPickerDialog } from '@/components/features/media/MediaPickerDialog';
import {
  GALLERY_COLUMN_OPTIONS,
  normalizeGalleryColumns,
  type GalleryColumns,
  type GalleryImageItem,
  type GalleryLayout,
} from './gallery-types';
import {
  getActiveTableContext,
  type ActiveTableContext,
} from './table-actions';
import { TableMoreMenu } from './TableMoreMenu';

export interface FloatingSelectionToolbarProps {
  editor: Editor | null;
  containerRef: RefObject<HTMLDivElement | null>;
  inTable: boolean;
  hidden?: boolean;
  /** 外部（上部ツールバー等）からリンク入力フェイスを直接開くためのトリガー値 */
  linkTriggerTick?: number;
  /** ギャラリーへの画像追加時に使用する R2 フォルダ名 */
  mediaFolder?: string;
}

interface GallerySelectionState {
  pos: number;
  layout: GalleryLayout;
  columns: GalleryColumns;
}

const { spring, duration, ease, blur } = motionTokens;
const enter = [...ease.enter] as [number, number, number, number];
const standard = [...ease.standard] as [number, number, number, number];

/**
 * 視覚的な継続時間とバウンス率から物理スプリング遷移設定を生成する。
 *
 * @param visualDuration 視覚的な遷移秒数
 * @param bounce バウンス係数（0 で臨界減衰）
 * @returns Motion のスプリング遷移設定
 */
function createPhysicalSpring(visualDuration: number, bounce: number): Transition {
  const root = (2 * Math.PI) / (visualDuration * 1.2);
  return {
    type: 'spring',
    stiffness: root * root,
    damping: 2 * (1 - bounce) * root,
    mass: 1,
  };
}

/**
 * ファイル名から拡張子を除いた代替テキスト候補を生成する。
 *
 * @param fileName 元のファイル名
 * @returns 代替テキスト文字列
 */
function deriveAltFromFileName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim();
}

/**
 * 指定されたセル位置配列に対応する DOM 要素群から外接矩形を算出する。
 * 単一セル選択時はそのセル自身の矩形、複数セル選択時は選択領域全体の矩形を返す。
 *
 * @param editor Tiptap エディタインスタンス
 * @param cellPositions 対象セルのドキュメント開始位置配列
 * @returns 外接矩形（top / bottom / left / right）。取得できない場合は `null`
 */
function measureCellsBoundingRect(
  editor: Editor,
  cellPositions: readonly number[],
): { top: number; bottom: number; left: number; right: number } | null {
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let found = false;

  for (const pos of cellPositions) {
    const dom = editor.view.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) {
      continue;
    }
    const rect = dom.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      continue;
    }
    found = true;
    top = Math.min(top, rect.top);
    bottom = Math.max(bottom, rect.bottom);
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
  }

  return found ? { top, bottom, left, right } : null;
}

const MORPH = createPhysicalSpring(spring.morph.visualDuration, 0);
const GLIDE = createPhysicalSpring(spring.morph.visualDuration, 0);
const TRAVEL = 18;

const faceVariants: Variants = {
  hidden: (direction: number) => ({
    opacity: 0,
    x: direction * TRAVEL,
    filter: `blur(${blur.subtle}px)`,
  }),
  shown: {
    opacity: 1,
    x: 0,
    filter: 'blur(0px)',
    transition: {
      x: MORPH,
      opacity: { duration: duration.standard, ease: enter, delay: 0.03 },
      filter: { duration: duration.standard, ease: enter, delay: 0.03 },
    },
  },
  gone: (direction: number) => ({
    opacity: 0,
    x: direction * -TRAVEL,
    filter: `blur(${blur.subtle}px)`,
    transition: {
      x: MORPH,
      opacity: { duration: duration.instant, ease: standard },
      filter: { duration: duration.instant, ease: standard },
    },
  }),
};

const fadeVariants: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: { duration: duration.fast } },
  gone: { opacity: 0, transition: { duration: duration.instant } },
};

/**
 * 最も近いスクロール／クリップ先祖の可視上下帯を算出し、
 * フローティングツールバーが画面端で切れる前に上下反転できるようにする。
 *
 * @param element 基準となるコンテナ要素
 * @returns 可視領域の上端・下端（ビューポート座標）
 */
function getClipBand(element: HTMLElement): { top: number; bottom: number } {
  let top = 0;
  let bottom = window.innerHeight;
  for (let node = element.parentElement; node; node = node.parentElement) {
    const computed = getComputedStyle(node);
    if (computed.overflowY !== 'visible' || computed.overflowX !== 'visible') {
      const rect = node.getBoundingClientRect();
      top = Math.max(top, rect.top);
      bottom = Math.min(bottom, rect.bottom);
    }
  }
  return { top, bottom };
}

/**
 * フローティングツールバー内の各フェイス（書式バー／リンク入力バー／ギャラリー設定バー／テーブル操作バー）の
 * 自然サイズを計測し、外側サーフェスの幅・高さスプリングモーフィングへ通知するラッパー。
 *
 * @param props スライド方向・モーション軽減・サイズ通知コールバック・子要素
 * @returns フェイスアニメーション要素
 */
function ToolbarFace({
  direction,
  reduced,
  onSize,
  children,
}: {
  direction: number;
  reduced: boolean;
  onSize: (width: number, height: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const present = useIsPresent();

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !present) {
      return;
    }
    const report = () => onSize(node.offsetWidth, node.offsetHeight);
    report();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(report);
    observer.observe(node);
    return () => observer.disconnect();
  }, [onSize, present]);

  return (
    <motion.div
      ref={ref}
      className={rteStyles.face}
      custom={direction}
      variants={reduced ? fadeVariants : faceVariants}
      initial="hidden"
      animate="shown"
      exit="gone"
      inert={!present || undefined}
    >
      {children}
    </motion.div>
  );
}

/**
 * Arc `RichTextEditor` 準拠のフローティングツールバー内ボタン。
 * `onMouseDown` で既定動作を抑止してテキスト選択・セル選択・ノード選択状態を維持したまま操作を実行する。
 *
 * @param props アクセシブル名・押下状態・ショートカット表記・押下ハンドラ・アイコン
 * @returns ツールボタン JSX 要素
 */
function FloatingToolButton({
  label,
  pressed,
  shortcut,
  onPress,
  children,
}: {
  label: string;
  pressed: boolean;
  shortcut?: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={rteStyles.tool}
      aria-label={label}
      aria-pressed={pressed}
      title={shortcut ? `${label} (${shortcut})` : label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
    >
      {children}
    </button>
  );
}

/**
 * Arc UI `RichTextEditor` のフローティング選択ツールバーを Tiptap 3 へ統合したコンポーネント。
 * - テキスト選択時（テーブルセル内テキスト選択を含む）: 書式トグルとインライン URL 入力フェイスを表示する。
 * - ギャラリーブロック（`imageGallery`）選択時: 形式切替・列数変更・画像追加・ブロック削除を表示する。
 * - テーブルセル選択時（キャレットまたはセル範囲選択）: セルのすぐ上に「下に行を追加」「右に列を追加」「3点リーダメニュー」を表示する。
 *
 * @param props Tiptap エディタ・コンテナ参照・テーブル内フラグ・非表示制御・リンク起動トリガー・保存先フォルダ
 * @returns フローティング選択ツールバー JSX 要素
 */
export function FloatingSelectionToolbar({
  editor,
  containerRef,
  inTable,
  hidden = false,
  linkTriggerTick = 0,
  mediaFolder = 'blog',
}: FloatingSelectionToolbarProps) {
  const reduced = Boolean(useReducedMotion());
  const uid = useId();

  const [bar, setBar] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const [face, setFace] = useState<'format' | 'link'>('format');
  const [linkDraft, setLinkDraft] = useState('');
  const [selectionTick, setSelectionTick] = useState(0);
  const [gallerySelection, setGallerySelection] =
    useState<GallerySelectionState | null>(null);
  const [galleryPickerOpen, setGalleryPickerOpen] = useState(false);
  const [tableSelection, setTableSelection] = useState<ActiveTableContext | null>(null);
  const [tableMenuOpen, setTableMenuOpen] = useState(false);

  const faceRef = useRef(face);
  const galleryPickerOpenRef = useRef(galleryPickerOpen);
  const galleryPickerPosRef = useRef<number | null>(null);
  const tableMenuOpenRef = useRef(tableMenuOpen);
  const draggingRef = useRef(false);
  const savedRangeRef = useRef<{ from: number; to: number } | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const lastLinkTriggerRef = useRef(linkTriggerTick);

  useEffect(() => {
    faceRef.current = face;
  }, [face]);

  useEffect(() => {
    galleryPickerOpenRef.current = galleryPickerOpen;
  }, [galleryPickerOpen]);

  useEffect(() => {
    tableMenuOpenRef.current = tableMenuOpen;
  }, [tableMenuOpen]);

  /**
   * 座標値が実質的に変化した場合のみツールバー座標ステートを更新し、
   * セル内入力時の不要な再アニメーションを防ぐ。
   *
   * @param next 新しい表示座標と反転フラグ
   */
  const commitBarPosition = useCallback(
    (next: { x: number; y: number; below: boolean }) => {
      setBar((prev) =>
        prev &&
        Math.abs(prev.x - next.x) < 0.5 &&
        Math.abs(prev.y - next.y) < 0.5 &&
        prev.below === next.below
          ? prev
          : next,
      );
    },
    [],
  );

  /**
   * 現在の Tiptap 選択範囲（ギャラリーノード選択・テーブルセル選択・テキスト選択）から
   * フローティングツールバーの表示内容と座標を再計算する。
   */
  const syncPosition = useCallback(() => {
    const container = containerRef.current;
    if (
      !editor ||
      editor.isDestroyed ||
      !container ||
      hidden ||
      galleryPickerOpenRef.current
    ) {
      if (faceRef.current !== 'link') {
        setBar(null);
        setGallerySelection(null);
        setTableSelection(null);
        if (tableMenuOpenRef.current) {
          tableMenuOpenRef.current = false;
          setTableMenuOpen(false);
        }
      }
      return;
    }

    const { selection } = editor.state;
    const isGalleryNode =
      selection instanceof NodeSelection &&
      selection.node.type.name === 'imageGallery';

    // 1. ギャラリーブロック選択時
    if (isGalleryNode) {
      setTableSelection(null);
      if (tableMenuOpenRef.current) {
        tableMenuOpenRef.current = false;
        setTableMenuOpen(false);
      }
      if (draggingRef.current) {
        return;
      }
      if (faceRef.current === 'link') {
        faceRef.current = 'format';
        setFace('format');
      }

      const nodeDom = editor.view.nodeDOM(selection.from);
      let nodeRect: DOMRect | null = null;
      if (nodeDom instanceof HTMLElement) {
        const directRect = nodeDom.getBoundingClientRect();
        if (directRect.width > 0 || directRect.height > 0) {
          nodeRect = directRect;
        } else {
          const inner = nodeDom.querySelector<HTMLElement>('[data-gallery-node="true"]');
          if (inner) {
            nodeRect = inner.getBoundingClientRect();
          }
        }
      }

      if (!nodeRect || (nodeRect.width === 0 && nodeRect.height === 0)) {
        setGallerySelection(null);
        setBar(null);
        return;
      }

      const box = container.getBoundingClientRect();
      const band = getClipBand(container);
      const below = nodeRect.top - band.top < 60;
      const layout: GalleryLayout =
        selection.node.attrs.layout === 'carousel' ? 'carousel' : 'grid';
      const columns: GalleryColumns = normalizeGalleryColumns(
        selection.node.attrs.columns,
      );

      setGallerySelection((prev) =>
        prev &&
        prev.pos === selection.from &&
        prev.layout === layout &&
        prev.columns === columns
          ? prev
          : { pos: selection.from, layout, columns },
      );
      commitBarPosition({
        x: nodeRect.left + nodeRect.width / 2 - box.left,
        y: below ? nodeRect.bottom - box.top + 10 : nodeRect.top - box.top - 10,
        below,
      });
      setSelectionTick((prev) => prev + 1);
      return;
    }

    setGallerySelection(null);

    // 2. テーブルセル選択時（セル内テキスト範囲選択とリンク入力中を除く）
    const tableCtx = getActiveTableContext(editor);
    const isTextSelectionInTable =
      tableCtx !== null &&
      !tableCtx.isCellSelection &&
      !selection.empty &&
      !(selection instanceof NodeSelection);

    if (tableCtx && !isTextSelectionInTable && faceRef.current !== 'link') {
      if (draggingRef.current) {
        return;
      }
      const isToolbarFocused = Boolean(
        toolbarRef.current?.contains(document.activeElement),
      );
      if (!editor.isFocused && !tableMenuOpenRef.current && !isToolbarFocused) {
        setTableSelection(null);
        setBar(null);
        return;
      }

      const cellRect = measureCellsBoundingRect(editor, tableCtx.cellPositions);
      if (!cellRect) {
        setTableSelection(null);
        setBar(null);
        return;
      }

      const box = container.getBoundingClientRect();
      const band = getClipBand(container);
      const below = cellRect.top - band.top < 60;

      setTableSelection(tableCtx);
      commitBarPosition({
        x: (cellRect.left + cellRect.right) / 2 - box.left,
        y: below ? cellRect.bottom - box.top + 8 : cellRect.top - box.top - 8,
        below,
      });
      setSelectionTick((prev) => prev + 1);
      return;
    }

    setTableSelection(null);
    if (tableMenuOpenRef.current) {
      tableMenuOpenRef.current = false;
      setTableMenuOpen(false);
    }

    // 3. 通常のテキスト選択時（セル内テキスト選択も含む）
    const { from, to, empty } = selection;
    if (empty || draggingRef.current || editor.isActive('codeBlock')) {
      if (faceRef.current !== 'link') {
        setBar(null);
      }
      return;
    }

    // DOM の選択矩形から正確な上端・下端・水平中央を取得（未取得時は ProseMirror 座標へフォールバック）
    const box = container.getBoundingClientRect();
    let rectTop: number;
    let rectBottom: number;
    let centerX: number;

    const domSelection = window.getSelection();
    if (
      domSelection &&
      domSelection.rangeCount > 0 &&
      container.contains(domSelection.anchorNode)
    ) {
      const range = domSelection.getRangeAt(0);
      const clientRects = range.getClientRects();
      const first = clientRects.length > 0 ? clientRects[0]! : range.getBoundingClientRect();
      const whole = range.getBoundingClientRect();
      if (whole.width === 0 && whole.height === 0) {
        if (faceRef.current !== 'link') {
          setBar(null);
        }
        return;
      }
      rectTop = first.top;
      rectBottom = whole.bottom;
      centerX = whole.left + whole.width / 2 - box.left;
    } else {
      try {
        const startCoords = editor.view.coordsAtPos(from);
        const endCoords = editor.view.coordsAtPos(to);
        rectTop = Math.min(startCoords.top, endCoords.top);
        rectBottom = Math.max(startCoords.bottom, endCoords.bottom);
        centerX = (startCoords.left + endCoords.left) / 2 - box.left;
      } catch {
        setBar(null);
        return;
      }
    }

    const band = getClipBand(container);
    const below = rectTop - band.top < 60;
    commitBarPosition({
      x: centerX,
      y: below ? rectBottom - box.top + 8 : rectTop - box.top - 8,
      below,
    });
    setSelectionTick((prev) => prev + 1);
  }, [commitBarPosition, containerRef, editor, hidden]);

  /**
   * 選択中ギャラリーノードの属性（形式・列数）を更新し、ノード選択状態を維持する。
   *
   * @param patch 更新するギャラリー属性の部分オブジェクト
   */
  const updateSelectedGalleryAttrs = useCallback(
    (patch: Partial<{ layout: GalleryLayout; columns: GalleryColumns }>) => {
      if (!editor || editor.isDestroyed || !gallerySelection) {
        return;
      }
      const { pos } = gallerySelection;
      const node = editor.state.doc.nodeAt(pos);
      if (!node || node.type.name !== 'imageGallery') {
        return;
      }
      const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        ...patch,
      });
      tr.setSelection(NodeSelection.create(tr.doc, pos));
      editor.view.dispatch(tr);
      editor.view.focus();
    },
    [editor, gallerySelection],
  );

  /**
   * 選択中ギャラリーへ画像を追加するためのメディアピッカーを開く。
   */
  const handleOpenGalleryPicker = useCallback(() => {
    if (!gallerySelection) {
      return;
    }
    galleryPickerPosRef.current = gallerySelection.pos;
    galleryPickerOpenRef.current = true;
    setGalleryPickerOpen(true);
    setBar(null);
  }, [gallerySelection]);

  /**
   * メディアピッカーから確定された画像を選択中ギャラリーの末尾へ追加し、ノード選択を復元する。
   *
   * @param added 追加するギャラリー画像配列
   */
  const handleAppendGalleryImages = useCallback(
    (added: GalleryImageItem[]) => {
      if (!editor || editor.isDestroyed || added.length === 0) {
        return;
      }
      const pos = galleryPickerPosRef.current ?? gallerySelection?.pos ?? null;
      if (pos === null) {
        return;
      }
      const node = editor.state.doc.nodeAt(pos);
      if (!node || node.type.name !== 'imageGallery') {
        return;
      }
      const currentImages: GalleryImageItem[] = Array.isArray(node.attrs.images)
        ? (node.attrs.images as GalleryImageItem[]).filter(
            (item) => item && typeof item.src === 'string' && item.src.length > 0,
          )
        : [];
      const tr = editor.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        images: [...currentImages, ...added],
      });
      tr.setSelection(NodeSelection.create(tr.doc, pos));
      editor.view.dispatch(tr);
      editor.view.focus();
    },
    [editor, gallerySelection],
  );

  /**
   * 選択中ギャラリーブロックをドキュメントから削除する。
   */
  const handleDeleteSelectedGallery = useCallback(() => {
    if (!editor || editor.isDestroyed || !gallerySelection) {
      return;
    }
    const { pos } = gallerySelection;
    const node = editor.state.doc.nodeAt(pos);
    if (!node || node.type.name !== 'imageGallery') {
      return;
    }
    const tr = editor.state.tr.delete(pos, pos + node.nodeSize);
    editor.view.dispatch(tr);
    editor.view.focus();
    setGallerySelection(null);
    setBar(null);
  }, [editor, gallerySelection]);

  /**
   * テーブル3点リーダメニューの開閉状態を同期する。
   *
   * @param nextOpen 新しい開閉状態
   */
  const handleTableMenuOpenChange = useCallback((nextOpen: boolean) => {
    tableMenuOpenRef.current = nextOpen;
    setTableMenuOpen(nextOpen);
  }, []);

  /**
   * 選択テキストに対してリンク入力フェイスへモーフィング遷移する。
   */
  const openLinkFace = useCallback(() => {
    if (!editor || editor.isDestroyed) {
      return;
    }
    const { selection } = editor.state;
    if (selection.empty || selection instanceof NodeSelection) {
      return;
    }
    savedRangeRef.current = { from: selection.from, to: selection.to };
    const currentHref = (editor.getAttributes('link')?.href as string | undefined) ?? '';
    setLinkDraft(currentHref);
    setFace('link');
    faceRef.current = 'link';
    syncPosition();
    window.requestAnimationFrame(() => {
      linkInputRef.current?.focus({ preventScroll: true });
      linkInputRef.current?.select();
    });
  }, [editor, syncPosition]);

  /**
   * リンク入力フェイスを閉じて書式フェイス（またはエディタ）へ戻る。
   *
   * @param focusEditor エディタへフォーカスを戻すかどうか
   */
  const closeLinkFace = useCallback(
    (focusEditor = true) => {
      setFace('format');
      faceRef.current = 'format';
      const saved = savedRangeRef.current;
      savedRangeRef.current = null;
      if (focusEditor && editor && !editor.isDestroyed && saved) {
        editor.chain().focus().setTextSelection(saved).run();
      }
      syncPosition();
    },
    [editor, syncPosition],
  );

  /**
   * リンク入力欄の URL を選択テキストへ適用または解除する。
   *
   * @param remove 既存リンクを解除する場合は `true`
   */
  const applyLink = useCallback(
    (remove = false) => {
      if (!editor || editor.isDestroyed) {
        return;
      }
      const saved = savedRangeRef.current;
      const url = normalizeUrl(linkDraft);
      savedRangeRef.current = null;
      setFace('format');
      faceRef.current = 'format';

      const chain = editor.chain().focus();
      if (saved) {
        chain.setTextSelection(saved);
      }
      if (remove || !url) {
        chain.extendMarkRange('link').unsetLink().run();
      } else {
        chain.extendMarkRange('link').setLink({ href: url }).run();
      }
      setBar(null);
    },
    [editor, linkDraft],
  );

  // 外部（上部ツールバーのリンクボタン等）からのトリガーでリンクフェイスを開く
  useEffect(() => {
    if (linkTriggerTick === lastLinkTriggerRef.current) {
      return;
    }
    lastLinkTriggerRef.current = linkTriggerTick;
    openLinkFace();
  }, [linkTriggerTick, openLinkFace]);

  // メディアピッカーを閉じた後、選択が残っていればツールバー位置を再同期する
  useEffect(() => {
    if (galleryPickerOpen) {
      return;
    }
    const frame = window.requestAnimationFrame(syncPosition);
    return () => window.cancelAnimationFrame(frame);
  }, [galleryPickerOpen, syncPosition]);

  // Tiptap の選択変更・更新・フォーカス復帰およびドラッグ終了に追従してツールバーを同期
  useEffect(() => {
    if (!editor) {
      return;
    }
    const container = containerRef.current;
    let frame = 0;

    const scheduleSync = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(syncPosition);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (toolbarRef.current?.contains(event.target as Node)) {
        return;
      }
      draggingRef.current = true;
    };
    const handlePointerUp = () => {
      if (!draggingRef.current) {
        return;
      }
      draggingRef.current = false;
      scheduleSync();
    };
    const handleBlur = () => {
      window.requestAnimationFrame(() => {
        if (
          faceRef.current === 'link' ||
          galleryPickerOpenRef.current ||
          tableMenuOpenRef.current
        ) {
          return;
        }
        const active = document.activeElement;
        if (toolbarRef.current?.contains(active)) {
          return;
        }
        setBar(null);
        setGallerySelection(null);
        setTableSelection(null);
      });
    };

    editor.on('selectionUpdate', scheduleSync);
    editor.on('transaction', scheduleSync);
    editor.on('focus', scheduleSync);
    editor.on('blur', handleBlur);
    container?.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('resize', scheduleSync);

    return () => {
      window.cancelAnimationFrame(frame);
      editor.off('selectionUpdate', scheduleSync);
      editor.off('transaction', scheduleSync);
      editor.off('focus', scheduleSync);
      editor.off('blur', handleBlur);
      container?.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('resize', scheduleSync);
    };
  }, [containerRef, editor, syncPosition]);

  // リンク入力フェイス表示中に外側をクリックしたら閉じる
  useEffect(() => {
    if (face !== 'link') {
      return;
    }
    /**
     * ツールバー外側のポインター操作でリンク入力フェイスをキャンセルする。
     */
    function handleOutsidePointerDown(event: PointerEvent) {
      if (!toolbarRef.current?.contains(event.target as Node)) {
        savedRangeRef.current = null;
        setFace('format');
        faceRef.current = 'format';
        setBar(null);
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [face]);

  // Alt+F10 でフローティングツールバーへキーボードフォーカス移動（Arc RichTextEditor 準拠）
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !bar) {
      return;
    }
    /**
     * Alt+F10 押下時にフローティングツールバー先頭ボタンへフォーカスする。
     */
    function handleShortcut(event: KeyboardEvent) {
      if (event.altKey && event.key === 'F10') {
        event.preventDefault();
        toolbarRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
      }
    }
    container.addEventListener('keydown', handleShortcut);
    return () => container.removeEventListener('keydown', handleShortcut);
  }, [bar, containerRef]);

  // ツールバー位置・サイズのスプリングモーフィング制御（Arc RichTextEditor 同一ロジック）
  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const tw = useMotionValue(0);
  const th = useMotionValue(0);
  const shownRef = useRef(false);
  const targetSizeRef = useRef({ width: 0, height: 0 });
  const placedFrameRef = useRef(0);
  const placementRef = useRef<{ x: number; y: number } | null>(null);
  const toolbarVisibility = useTransform(tw, (width) => (width > 0 ? 'visible' : 'hidden'));

  const onFaceSize = useCallback(
    (width: number, height: number) => {
      targetSizeRef.current = { width, height };
      if (!shownRef.current || reduced || tw.get() === 0) {
        tw.jump(width);
        th.jump(height);
        return;
      }
      animate(tw, width, MORPH);
      animate(th, height, MORPH);
    },
    [reduced, th, tw],
  );

  const placeToolbar = useCallback(() => {
    const at = placementRef.current;
    if (!at) {
      return;
    }
    const { width, height } = targetSizeRef.current;
    if (tx.get() !== at.x) tx.jump(at.x);
    if (ty.get() !== at.y) ty.jump(at.y);
    if (width && tw.get() !== width) {
      tw.jump(width);
      th.jump(height);
    }
  }, [th, tw, tx, ty]);

  useLayoutEffect(() => {
    if (!bar || hidden || galleryPickerOpen) {
      shownRef.current = false;
      placementRef.current = null;
      window.cancelAnimationFrame(placedFrameRef.current);
      return;
    }
    const container = containerRef.current;
    const half = (targetSizeRef.current.width || 280) / 2;
    const x = container
      ? Math.max(half + 6, Math.min(bar.x, container.offsetWidth - half - 6))
      : bar.x;

    if (!shownRef.current || reduced) {
      placementRef.current = { x, y: bar.y };
      placeToolbar();
      window.cancelAnimationFrame(placedFrameRef.current);
      placedFrameRef.current = window.requestAnimationFrame(() => {
        placeToolbar();
        shownRef.current = true;
        placementRef.current = null;
      });
      return;
    }

    animate(tx, x, GLIDE);
    animate(ty, bar.y, GLIDE);
  }, [bar, containerRef, galleryPickerOpen, hidden, placeToolbar, reduced, tx, ty]);

  useEffect(() => {
    if (bar && !hidden && !galleryPickerOpen) {
      placeToolbar();
    }
  }, [bar, galleryPickerOpen, hidden, placeToolbar]);

  useEffect(() => () => window.cancelAnimationFrame(placedFrameRef.current), []);

  /**
   * ツールバー内の左右矢印キー移動および Escape 復帰を処理する。
   * 書式・ギャラリー設定・テーブル操作の各フェイスに対応する。
   *
   * @param event キーボードイベント
   */
  function handleToolbarKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (tableMenuOpenRef.current) {
      return;
    }
    if (!gallerySelection && !tableSelection && face === 'link') {
      return;
    }
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button'),
    );
    if (buttons.length === 0) {
      return;
    }
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      buttons[(currentIndex + delta + buttons.length) % buttons.length]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      editor?.commands.focus();
      setBar(null);
    }
  }

  /**
   * リンク入力欄での Enter（確定）および Escape（キャンセル）を処理する。
   * 親フォーム（`PostForm` 等）へのネスト `<form>` を使わずに送信動作を完結させる。
   *
   * @param event キーボードイベント
   */
  function handleLinkInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      applyLink(false);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeLinkFace(true);
    }
  }

  const toolbarOpen = Boolean(bar && editor && !hidden && !galleryPickerOpen);
  const direction = !gallerySelection && !tableSelection && face === 'link' ? 1 : -1;

  // selectionTick を参照して選択状態変化時のアクティブ書式を最新に保つ
  const activeState =
    editor && selectionTick >= 0
      ? {
          bold: editor.isActive('bold'),
          italic: editor.isActive('italic'),
          strike: editor.isActive('strike'),
          code: editor.isActive('code'),
          inlineSpoiler: editor.isActive('inlineSpoiler'),
          link: editor.isActive('link'),
          h2: editor.isActive('heading', { level: 2 }),
          h3: editor.isActive('heading', { level: 3 }),
          blockquote: editor.isActive('blockquote'),
        }
      : null;

  const toolbarAriaLabel = gallerySelection
    ? 'ギャラリー設定ツールバー'
    : tableSelection
      ? 'テーブル操作ツールバー'
      : '選択テキスト書式ツールバー';

  return (
    <>
      <AnimatePresence>
        {toolbarOpen && bar && editor && activeState ? (
          <motion.div
            key="floating-selection-toolbar"
            ref={toolbarRef}
            data-toolbar={uid}
            role="toolbar"
            aria-label={toolbarAriaLabel}
            className={rteStyles.toolbar}
            data-below={bar.below || undefined}
            style={
              {
                left: tx,
                top: ty,
                width: tw,
                height: th,
                visibility: toolbarVisibility,
                transformOrigin: bar.below ? '50% 0' : '50% 100%',
              } as unknown as CSSProperties
            }
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: bar.below ? -4 : 4 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reduced
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    scale: 0.96,
                    transition: { duration: duration.exit * 0.8, ease: standard },
                  }
            }
            transition={
              reduced
                ? { duration: duration.fast }
                : {
                    ...spring.snappy,
                    opacity: { duration: duration.fast, ease: enter },
                  }
            }
            onKeyDown={handleToolbarKeyDown}
          >
            <AnimatePresence initial={false} custom={direction}>
              {gallerySelection ? (
                <ToolbarFace
                  key="gallery"
                  direction={direction}
                  reduced={reduced}
                  onSize={onFaceSize}
                >
                  <div className={rteStyles.row}>
                    <FloatingToolButton
                      label="グリッド表示"
                      pressed={gallerySelection.layout === 'grid'}
                      onPress={() => updateSelectedGalleryAttrs({ layout: 'grid' })}
                    >
                      <Grid size={15} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label="カルーセル表示"
                      pressed={gallerySelection.layout === 'carousel'}
                      onPress={() => updateSelectedGalleryAttrs({ layout: 'carousel' })}
                    >
                      <CarouselH size={15} aria-hidden="true" />
                    </FloatingToolButton>

                    {gallerySelection.layout === 'grid' ? (
                      <>
                        <span
                          className={rteStyles.divider}
                          role="separator"
                          aria-orientation="vertical"
                        />
                        {GALLERY_COLUMN_OPTIONS.map((cols) => (
                          <FloatingToolButton
                            key={cols}
                            label={`${cols} 列グリッド`}
                            pressed={gallerySelection.columns === cols}
                            onPress={() =>
                              updateSelectedGalleryAttrs({ columns: cols })
                            }
                          >
                            <span
                              style={{
                                fontSize: 'var(--text-xs)',
                                fontWeight: 500,
                                fontVariantNumeric: 'tabular-nums',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {cols}列
                            </span>
                          </FloatingToolButton>
                        ))}
                      </>
                    ) : null}

                    <span
                      className={rteStyles.divider}
                      role="separator"
                      aria-orientation="vertical"
                    />
                    <FloatingToolButton
                      label="ギャラリーへ画像を追加"
                      pressed={false}
                      onPress={handleOpenGalleryPicker}
                    >
                      <GalleryAdd size={15} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label="ギャラリーを削除"
                      pressed={false}
                      onPress={handleDeleteSelectedGallery}
                    >
                      <Trash size={15} aria-hidden="true" />
                    </FloatingToolButton>
                  </div>
                </ToolbarFace>
              ) : tableSelection ? (
                <ToolbarFace
                  key="table"
                  direction={direction}
                  reduced={reduced}
                  onSize={onFaceSize}
                >
                  <div className={rteStyles.row}>
                    <FloatingToolButton
                      label="下に行を追加"
                      pressed={false}
                      onPress={() => editor.chain().focus().addRowAfter().run()}
                    >
                      <Rows2PlusBottom size={15} strokeWidth={1.75} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label="右に列を追加"
                      pressed={false}
                      onPress={() => editor.chain().focus().addColumnAfter().run()}
                    >
                      <Columns2PlusRight
                        size={15}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </FloatingToolButton>
                    <TableMoreMenu
                      editor={editor}
                      tableContext={tableSelection}
                      open={tableMenuOpen}
                      onOpenChange={handleTableMenuOpenChange}
                    />
                  </div>
                </ToolbarFace>
              ) : face === 'format' ? (
                <ToolbarFace
                  key="format"
                  direction={direction}
                  reduced={reduced}
                  onSize={onFaceSize}
                >
                  <div className={rteStyles.row}>
                    <FloatingToolButton
                      label="太字"
                      pressed={activeState.bold}
                      shortcut="⌘B"
                      onPress={() => editor.chain().focus().toggleBold().run()}
                    >
                      <Bold size={15} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label="斜体"
                      pressed={activeState.italic}
                      shortcut="⌘I"
                      onPress={() => editor.chain().focus().toggleItalic().run()}
                    >
                      <Italic size={15} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label="打ち消し線"
                      pressed={activeState.strike}
                      shortcut="⌘⇧X"
                      onPress={() => editor.chain().focus().toggleStrike().run()}
                    >
                      <Strikethrough size={15} strokeWidth={1.75} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label="インラインコード"
                      pressed={activeState.code}
                      shortcut="⌘E"
                      onPress={() => editor.chain().focus().toggleCode().run()}
                    >
                      <Code size={15} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label="インラインスポイラー"
                      pressed={activeState.inlineSpoiler}
                      onPress={() =>
                        editor.chain().focus().toggleMark('inlineSpoiler').run()
                      }
                    >
                      <EyeOff size={15} aria-hidden="true" />
                    </FloatingToolButton>
                    <FloatingToolButton
                      label={activeState.link ? 'リンクを編集' : 'リンクを追加'}
                      pressed={activeState.link}
                      onPress={openLinkFace}
                    >
                      <Link2 size={15} aria-hidden="true" />
                    </FloatingToolButton>

                    {!inTable ? (
                      <span className={rteStyles.blockTools}>
                        <span
                          className={rteStyles.divider}
                          role="separator"
                          aria-orientation="vertical"
                        />
                        <FloatingToolButton
                          label="見出し 2"
                          pressed={activeState.h2}
                          onPress={() =>
                            editor.chain().focus().toggleHeading({ level: 2 }).run()
                          }
                        >
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}>
                            H2
                          </span>
                        </FloatingToolButton>
                        <FloatingToolButton
                          label="見出し 3"
                          pressed={activeState.h3}
                          onPress={() =>
                            editor.chain().focus().toggleHeading({ level: 3 }).run()
                          }
                        >
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}>
                            H3
                          </span>
                        </FloatingToolButton>
                        <FloatingToolButton
                          label="引用"
                          pressed={activeState.blockquote}
                          onPress={() =>
                            editor.chain().focus().toggleBlockquote().run()
                          }
                        >
                          <QuoteUp size={15} aria-hidden="true" />
                        </FloatingToolButton>
                      </span>
                    ) : null}
                  </div>
                </ToolbarFace>
              ) : (
                <ToolbarFace
                  key="link"
                  direction={direction}
                  reduced={reduced}
                  onSize={onFaceSize}
                >
                  <div className={rteStyles.linkRow}>
                    <button
                      type="button"
                      className={rteStyles.tool}
                      aria-label="書式メニューに戻る"
                      onClick={() => closeLinkFace(true)}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                    </button>
                    <input
                      ref={linkInputRef}
                      className={rteStyles.linkInput}
                      value={linkDraft}
                      onChange={(event) => setLinkDraft(event.target.value)}
                      onKeyDown={handleLinkInputKeyDown}
                      placeholder="URL を貼り付けまたは入力"
                      aria-label="リンク先 URL"
                      inputMode="url"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {activeState.link ? (
                      <button
                        type="button"
                        className={rteStyles.tool}
                        aria-label="リンクを解除"
                        onClick={() => applyLink(true)}
                      >
                        <LinkOff size={15} aria-hidden="true" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={rteStyles.apply}
                      aria-label="リンクを適用"
                      data-ready={Boolean(linkDraft.trim()) || undefined}
                      onClick={() => applyLink(false)}
                    >
                      <Check size={15} aria-hidden="true" />
                    </button>
                  </div>
                </ToolbarFace>
              )}
            </AnimatePresence>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* フローティングツールバーからのギャラリー画像追加用メディアピッカー */}
      <MediaPickerDialog
        open={galleryPickerOpen}
        onOpenChange={(nextOpen) => {
          galleryPickerOpenRef.current = nextOpen;
          setGalleryPickerOpen(nextOpen);
        }}
        folder={mediaFolder}
        title="ギャラリーへ画像を追加"
        multiple
        onSelect={(url, key) => {
          const fallbackAlt = key
            ? deriveAltFromFileName(key.split('/').pop() ?? '')
            : '';
          handleAppendGalleryImages([{ src: url, alt: fallbackAlt }]);
        }}
        onSelectMultiple={(selectedItems) => {
          handleAppendGalleryImages(
            selectedItems.map((entry) => ({
              src: entry.url,
              alt: deriveAltFromFileName(entry.key.split('/').pop() ?? ''),
            })),
          );
        }}
      />
    </>
  );
}
