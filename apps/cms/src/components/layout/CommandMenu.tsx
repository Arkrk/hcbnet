'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Transition } from 'motion/react';
import {
  Award,
  CodeSquare,
  Devices,
  DocumentText,
  Gallery,
  Home2,
  Notebook,
  Plus,
  UserSquare,
} from 'reicon-react';
import {
  CommandPalette,
  type CommandItem,
} from '@/components/arc/command-palette/command-palette';
import { motionTokens } from '@/components/arc/lib/motion-tokens';
import { CMS_NAV_ITEMS, type NavItem } from './navigation';

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const instantFade: Transition = { duration: motionTokens.duration.instant };
const overlayEnter: Transition = {
  duration: motionTokens.duration.standard,
  ease: [...motionTokens.ease.enter],
};
const fastLeave: Transition = {
  duration: motionTokens.duration.fast,
  ease: [...motionTokens.ease.standard],
};

/**
 * ナビゲーション種別に応じた Reicon アイコンを返す。
 *
 * @param icon ナビゲーションアイコン識別子
 * @returns 16px の Reicon アイコン要素
 */
export function renderNavIcon(icon: NavItem['icon']) {
  switch (icon) {
    case 'dashboard':
      return <Home2 size={16} aria-hidden="true" />;
    case 'blog':
      return <DocumentText size={16} aria-hidden="true" />;
    case 'diary':
      return <Notebook size={16} aria-hidden="true" />;
    case 'works':
      return <CodeSquare size={16} aria-hidden="true" />;
    case 'girls':
      return <Award size={16} aria-hidden="true" />;
    case 'gadgets':
      return <Devices size={16} aria-hidden="true" />;
    case 'about':
      return <UserSquare size={16} aria-hidden="true" />;
    case 'media':
      return <Gallery size={16} aria-hidden="true" />;
  }
}

/**
 * `⌘K` / `Ctrl+K` で開閉できる CMS 全体のコマンドパレット。
 * 外枠カードや重複ヘッダーを持たない透明なモーダルオーバーレイ上に
 * Arc `CommandPalette` 本体を直接浮かべて表示する。
 *
 * @param props 開閉制御プロパティ
 * @returns コマンドパレットモーダル要素
 */
export function CommandMenu({ open, onOpenChange }: CommandMenuProps) {
  const router = useRouter();
  const reduced = useReducedMotion();

  useEffect(() => {
    /**
     * グローバルキーボードショートカット（Cmd/Ctrl + K）でコマンドパレットをトグルする。
     */
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  const items = useMemo<CommandItem[]>(() => {
    const navCommands: CommandItem[] = CMS_NAV_ITEMS.map((item) => ({
      id: `nav:${item.href}`,
      label: item.label,
      description: item.description,
      group: 'ページ移動',
      icon: renderNavIcon(item.icon),
      keywords: [item.id, item.label, item.description],
    }));

    const quickCreate: CommandItem[] = [
      {
        id: 'nav:/blog/new',
        label: '新しいブログ記事を作成',
        description: 'Blog エディタを開く',
        group: 'クイック作成',
        icon: <Plus size={16} aria-hidden="true" />,
        keywords: ['blog', 'new', 'ブログ', '新規', '記事'],
      },
      {
        id: 'nav:/diary/new',
        label: '新しい日記を作成',
        description: 'Diary エディタを開く',
        group: 'クイック作成',
        icon: <Plus size={16} aria-hidden="true" />,
        keywords: ['diary', 'new', '日記', '新規'],
      },
      {
        id: 'nav:/works/new',
        label: '新しい制作物を追加',
        description: 'Works エディタを開く',
        group: 'クイック作成',
        icon: <Plus size={16} aria-hidden="true" />,
        keywords: ['works', 'new', '制作', '新規'],
      },
    ];

    return [...quickCreate, ...navCommands];
  }, []);

  /**
   * 選択されたコマンドに対応するルートへ遷移しパレットを閉じる。
   *
   * @param item 選択されたコマンドアイテム
   */
  function handleSelect(item: CommandItem) {
    onOpenChange(false);
    if (item.id.startsWith('nav:')) {
      const target = item.id.slice(4);
      router.push(target);
    }
  }

  /**
   * 検索入力にクエリが残っている間の Esc キーは CommandPalette のクエリクリアを優先し、
   * モーダル自体が誤って閉じられないようにする。
   *
   * @param event Radix Dialog の Escape キーイベント
   */
  function handleEscapeKeyDown(event: KeyboardEvent) {
    const target = event.target;
    if (
      target instanceof HTMLInputElement &&
      target.getAttribute('role') === 'combobox' &&
      target.value.length > 0
    ) {
      event.preventDefault();
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <DialogPrimitive.Portal key="command-menu" forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50"
                style={{
                  background:
                    'color-mix(in oklab, var(--neutral-11) 46%, transparent)',
                  WebkitBackdropFilter: 'blur(7px)',
                  backdropFilter: 'blur(7px)',
                  pointerEvents: open ? 'auto' : 'none',
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: reduced ? instantFade : fastLeave }}
                transition={reduced ? instantFade : overlayEnter}
              />
            </DialogPrimitive.Overlay>

            <DialogPrimitive.Content
              asChild
              forceMount
              onEscapeKeyDown={handleEscapeKeyDown}
            >
              <motion.div
                className="fixed inset-x-4 z-[51] mx-auto max-w-[560px]"
                style={{
                  top: 'min(14vh, 120px)',
                  maxHeight: 'calc(100dvh - 2rem)',
                  pointerEvents: open ? 'auto' : 'none',
                }}
                initial={false}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  reduced
                    ? { opacity: 0, transition: instantFade }
                    : { opacity: 0, y: 4, scale: 0.98, transition: fastLeave }
                }
              >
                <DialogPrimitive.Title className="sr-only">
                  クイック移動
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">
                  ページ移動や新規作成をキーボードで素早く実行できます。
                </DialogPrimitive.Description>
                <CommandPalette
                  items={items}
                  placeholder="ページ名や操作を検索..."
                  label="クイック移動コマンドパレット"
                  autoFocus
                  onSelect={handleSelect}
                  onClose={() => onOpenChange(false)}
                />
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
