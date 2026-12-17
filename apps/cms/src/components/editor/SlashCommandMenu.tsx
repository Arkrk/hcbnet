'use client';

import type { ReactNode } from 'react';
import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import type { AnimationPlaybackControls, Transition } from 'motion/react';
import {
  AlertCircle,
  CarouselH,
  CodeSquare,
  DocAdd,
  EyeOff,
  Gallery,
  Globe,
  Grid,
  Grid2,
  Minus,
  OrderedList,
  QuoteUp,
  Text,
  UnorderedList,
  Video,
} from 'reicon-react';
import { motionTokens } from '@/components/arc/lib/motion-tokens';
import rteStyles from '@/components/arc/rich-text-editor/rich-text-editor.module.css';

export interface SlashCommandItem {
  id: string;
  label: string;
  hint: string;
  description: string;
  keywords: string[];
  icon: ReactNode;
  /** テーブルセル内でも挿入可能なコマンドであれば `true` */
  allowInTable?: boolean;
}

export interface SlashMenuAnchor {
  left: number;
  top: number;
  bottom: number;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'paragraph',
    label: 'テキスト',
    hint: '',
    description: '通常の段落テキストに戻す',
    keywords: ['text', 'p', 'paragraph', 'テキスト', '段落'],
    icon: <Text size={16} aria-hidden="true" />,
    allowInTable: true,
  },
  {
    id: 'h2',
    label: '見出し 2',
    hint: '##',
    description: 'セクションの大見出し',
    keywords: ['h2', 'heading', '見出し'],
    icon: <span style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}>H2</span>,
  },
  {
    id: 'h3',
    label: '見出し 3',
    hint: '###',
    description: 'サブセクションの中見出し',
    keywords: ['h3', 'heading', '見出し'],
    icon: <span style={{ fontSize: 'var(--text-xs)', fontWeight: 500 }}>H3</span>,
  },
  {
    id: 'bulletList',
    label: '箇条書きリスト',
    hint: '-',
    description: '記号付きのリストを作成',
    keywords: ['list', 'ul', 'bullet', '箇条書き'],
    icon: <UnorderedList size={16} aria-hidden="true" />,
  },
  {
    id: 'orderedList',
    label: '番号付きリスト',
    hint: '1.',
    description: '連番付きのリストを作成',
    keywords: ['list', 'ol', 'number', '番号'],
    icon: <OrderedList size={16} aria-hidden="true" />,
  },
  {
    id: 'blockquote',
    label: '引用',
    hint: '>',
    description: '引用ブロック',
    keywords: ['quote', 'blockquote', '引用'],
    icon: <QuoteUp size={16} aria-hidden="true" />,
  },
  {
    id: 'codeBlock',
    label: 'コードブロック',
    hint: '```',
    description: 'シンタックスハイライト対応コード枠',
    keywords: ['code', 'pre', 'コード'],
    icon: <CodeSquare size={16} aria-hidden="true" />,
  },
  {
    id: 'table',
    label: 'テーブル',
    hint: '| |',
    description: '3×3 の GFM テーブルを挿入',
    keywords: ['table', 'grid', '表', 'テーブル'],
    icon: <Grid2 size={16} aria-hidden="true" />,
  },
  {
    id: 'footnote',
    label: '脚注',
    hint: '[^1]',
    description: '参照番号と記事末尾の注釈を挿入',
    keywords: ['footnote', 'note', 'ref', '脚注', '注釈'],
    icon: <DocAdd size={16} aria-hidden="true" />,
    allowInTable: true,
  },
  {
    id: 'image',
    label: 'R2 画像',
    hint: '![]( )',
    description: 'ライブラリ選択または新規アップロード',
    keywords: ['image', 'img', 'r2', '画像'],
    icon: <Gallery size={16} aria-hidden="true" />,
  },
  {
    id: 'gridGallery',
    label: 'グリッドギャラリー',
    hint: ':::gallery',
    description: '複数画像を正方形グリッドで並べる',
    keywords: ['gallery', 'grid', 'photo', 'image', 'ギャラリー', 'グリッド', '画像'],
    icon: <Grid size={16} aria-hidden="true" />,
  },
  {
    id: 'carouselGallery',
    label: 'カルーセルギャラリー',
    hint: ':::carousel',
    description: '複数画像を元の比率で横スクロール表示する',
    keywords: ['carousel', 'slider', 'gallery', 'photo', 'カルーセル', 'スライド', 'ギャラリー'],
    icon: <CarouselH size={16} aria-hidden="true" />,
  },
  {
    id: 'callout',
    label: 'コールアウト',
    hint: ':::note',
    description: '補足・重要・注意ブロック',
    keywords: ['callout', 'note', 'warning', 'important', '注意', 'メモ'],
    icon: <AlertCircle size={16} aria-hidden="true" />,
  },
  {
    id: 'linkCard',
    label: 'OGP リンクカード',
    hint: '::link',
    description: 'URL から OGP 情報付きカードを挿入',
    keywords: ['link', 'card', 'ogp', 'リンク'],
    icon: <Globe size={16} aria-hidden="true" />,
  },
  {
    id: 'youtube',
    label: 'YouTube 埋め込み',
    hint: '::yt',
    description: 'レスポンシブ動画埋め込み',
    keywords: ['youtube', 'video', '動画'],
    icon: <Video size={16} aria-hidden="true" />,
  },
  {
    id: 'blockSpoiler',
    label: 'スポイラーブロック',
    hint: ':::sp',
    description: 'クリックでぼかしを解除するネタバレ領域',
    keywords: ['spoiler', 'blur', 'ネタバレ', 'ぼかし', '折りたたみ'],
    icon: <EyeOff size={16} aria-hidden="true" />,
  },
  {
    id: 'hr',
    label: '区切り線',
    hint: '---',
    description: '水平区切り線',
    keywords: ['hr', 'divider', 'line', '区切り'],
    icon: <Minus size={16} aria-hidden="true" />,
  },
];

export interface SlashCommandMenuProps {
  items: SlashCommandItem[];
  selectedIndex: number;
  anchor: SlashMenuAnchor;
  onSelect: (item: SlashCommandItem) => void;
  onHighlightIndex?: (index: number) => void;
  onClose: () => void;
}

const POPOVER_WIDTH = 304;
const POPOVER_MAX_HEIGHT = 320;
const OPTION_ROW_HEIGHT = 34;
const PANEL_BODY_PADDING_Y = 12;
const VIEWPORT_MARGIN = 12;
const CARET_GAP = 6;

const { spring, duration, ease } = motionTokens;
const enter = [...ease.enter] as [number, number, number, number];
const standard = [...ease.standard] as [number, number, number, number];

/**
 * 視覚的な継続時間から臨界減衰物理スプリング設定を生成する。
 *
 * @param visualDuration 視覚的な遷移秒数
 * @returns Motion のスプリング遷移設定
 */
function createDampedSpring(visualDuration: number): Transition {
  const root = (2 * Math.PI) / (visualDuration * 1.2);
  return {
    type: 'spring',
    stiffness: root * root,
    damping: 2 * root,
    mass: 1,
  };
}

const GLIDE = createDampedSpring(spring.morph.visualDuration);
const GROW = createDampedSpring(spring.smooth.visualDuration);

/**
 * キャレットのビューポート座標から、画面端ではみ出さない安全なポップオーバー位置・幅と
 * 上下どちらに開くべきかを計算する。
 *
 * @param anchor キャレットのクライアント座標（left, top, bottom）
 * @returns `position: fixed` の `left` / `top` / `width`、上開きフラグ、許容最大高さ
 */
function computeSlashGeometry(anchor: SlashMenuAnchor): {
  left: number;
  top: number;
  width: number;
  above: boolean;
  maxHeight: number;
} {
  if (typeof window === 'undefined') {
    return {
      left: anchor.left,
      top: anchor.bottom + CARET_GAP,
      width: POPOVER_WIDTH,
      above: false,
      maxHeight: POPOVER_MAX_HEIGHT,
    };
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const menuWidth = Math.min(POPOVER_WIDTH, vw - VIEWPORT_MARGIN * 2);

  const clampedLeft = Math.max(
    VIEWPORT_MARGIN,
    Math.min(anchor.left - 8, vw - menuWidth - VIEWPORT_MARGIN),
  );

  const spaceBelow = vh - anchor.bottom - VIEWPORT_MARGIN;
  const spaceAbove = anchor.top - VIEWPORT_MARGIN;
  const above = spaceBelow < POPOVER_MAX_HEIGHT && spaceAbove > spaceBelow;
  const room = above ? spaceAbove - CARET_GAP : spaceBelow - CARET_GAP;

  return {
    left: clampedLeft,
    top: above ? anchor.top - CARET_GAP : anchor.bottom + CARET_GAP,
    width: menuWidth,
    above,
    maxHeight: Math.max(150, Math.min(POPOVER_MAX_HEIGHT, room)),
  };
}

/**
 * Arc UI `RichTextEditor` のスラッシュメニューデザインとモーションを継承した
 * キャレット追従型フローティングコマンドメニュー。
 * フィルタリングに応じてパネル高さがスプリング伸縮し、選択ハイライトが滑らかに追従する。
 *
 * @param props 絞り込み済み候補一覧・選択中インデックス・キャレット座標・選択/ハイライト/閉じるハンドラ
 * @returns スラッシュコマンドポップオーバー JSX 要素
 */
export function SlashCommandMenu({
  items,
  selectedIndex,
  anchor,
  onSelect,
  onHighlightIndex,
  onClose,
}: SlashCommandMenuProps) {
  const uid = useId();
  const reduced = Boolean(useReducedMotion());
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pointerMoveRef = useRef(false);
  const highlightPlacedRef = useRef(false);
  const panelSizedRef = useRef(false);
  const heightAnimRef = useRef<AnimationPlaybackControls | null>(null);

  const open = items.length > 0;
  const safeIndex = Math.min(selectedIndex, Math.max(0, items.length - 1));
  const geometry = computeSlashGeometry(anchor);

  const hy = useMotionValue(0);
  const hh = useMotionValue(0);
  // 文字列 "auto" を渡すと Motion が非アニメーション値警告を出すため、初期値から数値で管理する
  const initialPanelHeight = Math.min(
    items.length * OPTION_ROW_HEIGHT + PANEL_BODY_PADDING_Y,
    geometry.maxHeight,
  );
  const panelHeight = useMotionValue<number>(initialPanelHeight);

  // アクティブ行の変化に合わせてハイライトバーの位置・高さを追従
  useLayoutEffect(() => {
    if (!open) {
      highlightPlacedRef.current = false;
      return;
    }
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${safeIndex}"]`,
    );
    if (!row) {
      return;
    }

    if (reduced || !highlightPlacedRef.current || hh.get() === 0) {
      hy.jump(row.offsetTop);
      hh.jump(row.offsetHeight);
      highlightPlacedRef.current = true;
    } else if (pointerMoveRef.current) {
      animate(hy, row.offsetTop, GLIDE);
      animate(hh, row.offsetHeight, GLIDE);
    } else {
      hy.jump(row.offsetTop);
      hh.jump(row.offsetHeight);
    }

    pointerMoveRef.current = false;

    const panel = panelRef.current;
    if (panel) {
      const top = row.offsetTop + 6;
      const bottom = top + row.offsetHeight;
      if (top - 6 < panel.scrollTop) {
        panel.scrollTop = top - 6;
      } else if (bottom + 6 > panel.scrollTop + panel.clientHeight) {
        panel.scrollTop = bottom + 6 - panel.clientHeight;
      }
    }
  }, [hh, hy, items, open, reduced, safeIndex]);

  // 候補数変化に応じてパネル高さをスプリング伸縮
  useLayoutEffect(() => {
    if (!open) {
      panelSizedRef.current = false;
      heightAnimRef.current?.stop();
      heightAnimRef.current = null;
      return;
    }
    const body = bodyRef.current;
    if (!body) {
      return;
    }
    const fit = () => {
      const target = Math.min(body.offsetHeight, geometry.maxHeight);
      if (target <= 0) {
        return;
      }
      const current = panelHeight.get();
      if (!panelSizedRef.current || reduced || current <= 0) {
        heightAnimRef.current?.stop();
        panelHeight.jump(target);
        panelSizedRef.current = true;
        return;
      }
      if (Math.abs(current - target) < 0.5) {
        return;
      }
      heightAnimRef.current?.stop();
      heightAnimRef.current = animate(panelHeight, target, GROW);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(fit);
    observer.observe(body);
    return () => {
      observer.disconnect();
      heightAnimRef.current?.stop();
      heightAnimRef.current = null;
    };
  }, [geometry.maxHeight, open, panelHeight, reduced]);

  // 外側クリックでポップオーバーを閉じる
  useEffect(() => {
    if (!open) {
      return;
    }
    /**
     * ポップオーバー外のポインター操作を検知してメニューを閉じる。
     */
    function handlePointerDown(event: PointerEvent) {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        onClose();
      }
    }

    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [onClose, open]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="slash-menu"
          ref={panelRef}
          className={rteStyles.slash}
          data-above={geometry.above || undefined}
          style={{
            position: 'fixed',
            zIndex: 50,
            width: geometry.width,
            left: geometry.left,
            top: geometry.top,
            height: panelHeight,
            maxHeight: geometry.maxHeight,
            transformOrigin: geometry.above ? '16px 100%' : '16px 0',
          }}
          initial={
            reduced
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.96, y: geometry.above ? 4 : -4 }
          }
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={
            reduced
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  scale: 0.97,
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
          onMouseDown={(event) => event.preventDefault()}
        >
          <div ref={bodyRef} className={rteStyles.slashBody}>
            <ul
              ref={listRef}
              id={`${uid}-slash`}
              role="listbox"
              aria-label="ブロック挿入コマンド"
              className={rteStyles.slashList}
              style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}
            >
              <motion.li
                aria-hidden="true"
                className={rteStyles.slashHighlight}
                style={{ y: hy, height: hh }}
              />
              {items.map((item, index) => (
                <li
                  key={item.id}
                  id={`${uid}-slash-${index}`}
                  role="option"
                  aria-selected={index === safeIndex}
                  data-index={index}
                  title={item.description}
                  className={rteStyles.slashOption}
                  style={{ minWidth: 0 }}
                  onPointerMove={() => {
                    if (index !== safeIndex) {
                      pointerMoveRef.current = true;
                      onHighlightIndex?.(index);
                    }
                  }}
                  onClick={() => onSelect(item)}
                >
                  <span className={rteStyles.slashIcon}>{item.icon}</span>
                  <span className={rteStyles.slashLabel}>{item.label}</span>
                  {item.hint ? (
                    <kbd className={rteStyles.slashHint}>{item.hint}</kbd>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
