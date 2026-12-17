"use client";

import {
  Children,
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type {
  ComponentPropsWithoutRef,
  CSSProperties,
  FocusEvent,
  ReactNode,
} from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { motionTokens } from "../lib/motion-tokens";
import styles from "./dropdown-menu.module.css";

export interface DropdownItem {
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  destructive?: boolean;
  separatorBefore?: boolean;
}

export interface DropdownMenuLegacyProps
  extends Omit<ComponentPropsWithoutRef<typeof DropdownPrimitive.Root>, "children"> {
  label: string;
  items: DropdownItem[];
  icon?: ReactNode;
  children?: never;
}

export interface DropdownMenuCompoundProps
  extends ComponentPropsWithoutRef<typeof DropdownPrimitive.Root> {
  children: ReactNode;
  label?: never;
  items?: never;
  icon?: never;
}

export type DropdownMenuProps = DropdownMenuLegacyProps | DropdownMenuCompoundProps;

export type DropdownMenuTriggerProps = ComponentPropsWithoutRef<
  typeof DropdownPrimitive.Trigger
>;

export type DropdownMenuContentProps = ComponentPropsWithoutRef<
  typeof DropdownPrimitive.Content
>;

export type DropdownMenuGroupProps = ComponentPropsWithoutRef<
  typeof DropdownPrimitive.Group
>;

export type DropdownMenuLabelProps = ComponentPropsWithoutRef<
  typeof DropdownPrimitive.Label
>;

export interface DropdownMenuItemProps
  extends ComponentPropsWithoutRef<typeof DropdownPrimitive.Item> {
  icon?: ReactNode;
  destructive?: boolean;
  trailing?: ReactNode;
}

export interface DropdownMenuCheckboxItemProps
  extends ComponentPropsWithoutRef<typeof DropdownPrimitive.CheckboxItem> {
  icon?: ReactNode;
  destructive?: boolean;
  trailing?: ReactNode;
  indicator?: ReactNode;
}

export type DropdownMenuRadioGroupProps = ComponentPropsWithoutRef<
  typeof DropdownPrimitive.RadioGroup
>;

export interface DropdownMenuRadioItemProps
  extends ComponentPropsWithoutRef<typeof DropdownPrimitive.RadioItem> {
  icon?: ReactNode;
  trailing?: ReactNode;
  indicator?: ReactNode;
}

export type DropdownMenuSeparatorProps = ComponentPropsWithoutRef<
  typeof DropdownPrimitive.Separator
>;

type Highlight = {
  top: number;
  height: number;
  danger: boolean;
  glide: boolean;
};

interface DropdownMenuContextValue {
  highlight: Highlight | null;
  setPointerMode: (isPointer: boolean) => void;
  onMenuFocus: (event: FocusEvent<HTMLDivElement>) => void;
}

const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]';

const DropdownMenuContext = createContext<DropdownMenuContextValue | null>(null);

/**
 * 従来モードのトリガーラベル変更時に、新しい文言を下から浮上させながら
 * ボタン幅をスプリングアニメーションで滑らかに追従させる内部コンポーネント。
 *
 * @param props 表示テキスト
 * @returns モーション付きラベル要素
 */
function TriggerLabel({ text }: { text: string }) {
  const reduced = useReducedMotion();
  const measure = useRef<HTMLSpanElement>(null);
  const measured = useRef<string | null>(null);
  const [size, setSize] = useState<{ width: number | "auto"; animate: boolean }>({
    width: "auto",
    animate: false,
  });

  useLayoutEffect(() => {
    const node = measure.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const current = node.textContent;
      // テキスト内容が変化したときのみ幅をモーフィングし、初回計測やフォント切替は即反映する
      const animate = measured.current !== null && measured.current !== current;
      measured.current = current;
      setSize({
        width: Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth),
        animate,
      });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.span
      className={styles.label}
      initial={false}
      animate={{ width: size.width }}
      transition={
        size.animate && !reduced ? motionTokens.spring.morph : { duration: 0 }
      }
    >
      <span ref={measure} className={styles.labelMeasure} aria-hidden="true">
        {text}
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          className={styles.labelText}
          initial={
            reduced
              ? false
              : {
                  opacity: 0,
                  y: "0.3em",
                  filter: `blur(${motionTokens.blur.soft}px)`,
                }
          }
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0 } }
              : {
                  opacity: 0,
                  y: "-0.3em",
                  filter: `blur(${motionTokens.blur.subtle}px)`,
                  transition: {
                    duration: motionTokens.duration.fast,
                    ease: [...motionTokens.ease.standard],
                  },
                }
          }
          transition={{
            duration: motionTokens.duration.standard,
            ease: [...motionTokens.ease.enter],
          }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

/**
 * メニュー内のフォーカス移動を監視して滑走ハイライトの位置・高さ・危険トーンを管理する内部フック。
 *
 * @returns ハイライト状態・ポインター判定 Ref・フォーカスハンドラ・リセット関数
 */
function useMenuHighlight() {
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const pointerRef = useRef(false);
  const clearTimerRef = useRef(0);

  useEffect(() => () => window.clearTimeout(clearTimerRef.current), []);

  /**
   * メニューが開いた際に前回のハイライト残像と遅延タイマーを初期化する。
   */
  const resetHighlight = useCallback(() => {
    window.clearTimeout(clearTimerRef.current);
    setHighlight(null);
  }, []);

  /**
   * 項目フォーカス変化時に滑走ハイライトの座標と高さを更新する。
   *
   * @param event フォーカスイベント
   */
  const onMenuFocus = useCallback((event: FocusEvent<HTMLDivElement>) => {
    const item =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>(MENU_ITEM_SELECTOR)
        : null;
    window.clearTimeout(clearTimerRef.current);
    if (!item) {
      // セパレータや隙間を横切る一瞬だけ猶予を設け、ハイライトの点滅を防ぐ
      clearTimerRef.current = window.setTimeout(
        () => setHighlight(null),
        pointerRef.current ? 70 : 0,
      );
      return;
    }
    const next = {
      top: item.offsetTop,
      height: item.offsetHeight,
      danger: item.dataset.tone === "danger",
    };
    const glide = pointerRef.current;
    setHighlight((current) => ({ ...next, glide: glide && current !== null }));
  }, []);

  /**
   * 現在の入力手段（ポインター操作かキーボード操作か）を記録する。
   *
   * @param isPointer ポインター移動由来の場合は `true`
   */
  const setPointerMode = useCallback((isPointer: boolean) => {
    pointerRef.current = isPointer;
  }, []);

  return { highlight, setPointerMode, onMenuFocus, resetHighlight };
}

/**
 * `DropdownMenu` に渡されたプロパティが従来の簡易指定モード（`items` 配列渡し）かを判定する型ガード。
 *
 * @param props `DropdownMenu` のプロパティ
 * @returns 簡易指定モードの場合は `true`
 */
function isLegacyDropdownMenuProps(
  props: DropdownMenuProps,
): props is DropdownMenuLegacyProps {
  return "items" in props && Array.isArray(props.items);
}

/**
 * Arc UI ドロップダウンメニューのルートコンポーネント。
 * 従来の簡易指定（`label` と `items`）およびコンパウンド構成（`DropdownMenuTrigger` / `DropdownMenuContent` 等）の双方に対応する。
 *
 * @param props 簡易指定またはコンパウンド構成のプロパティ
 * @returns ドロップダウンメニュールート要素
 */
function DropdownMenuRoot(props: DropdownMenuProps) {
  const { highlight, setPointerMode, onMenuFocus, resetHighlight } =
    useMenuHighlight();

  if (isLegacyDropdownMenuProps(props)) {
    const { label, items, icon, onOpenChange, ...rootProps } = props;
    return (
      <DropdownMenuContext.Provider
        value={{ highlight, setPointerMode, onMenuFocus }}
      >
        <DropdownPrimitive.Root
          {...rootProps}
          onOpenChange={(open) => {
            if (open) {
              resetHighlight();
            }
            onOpenChange?.(open);
          }}
        >
          <DropdownPrimitive.Trigger className={styles.trigger} type="button">
            {icon ? (
              <span className={styles.triggerIcon} aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <TriggerLabel text={label} />
            <ChevronDown
              className={styles.chevron}
              size={15}
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </DropdownPrimitive.Trigger>
          <DropdownMenuContent>
            {items.map((item) => (
              <Fragment key={item.label}>
                {item.separatorBefore ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem
                  icon={item.icon}
                  destructive={item.destructive}
                  disabled={item.disabled}
                  onSelect={item.onSelect}
                >
                  {item.label}
                </DropdownMenuItem>
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownPrimitive.Root>
      </DropdownMenuContext.Provider>
    );
  }

  const { children, onOpenChange, ...rootProps } = props;
  return (
    <DropdownMenuContext.Provider
      value={{ highlight, setPointerMode, onMenuFocus }}
    >
      <DropdownPrimitive.Root
        {...rootProps}
        onOpenChange={(open) => {
          if (open) {
            resetHighlight();
          }
          onOpenChange?.(open);
        }}
      >
        {children}
      </DropdownPrimitive.Root>
    </DropdownMenuContext.Provider>
  );
}

/**
 * ドロップダウンメニューを開くトリガー要素。
 * `asChild` を指定すると任意のアイコンボタンや Arc `Button` をトリガーとして合成できる。
 *
 * @param props Radix Trigger プロパティ
 * @returns トリガー JSX 要素
 */
export function DropdownMenuTrigger({
  asChild,
  className,
  type,
  ...props
}: DropdownMenuTriggerProps) {
  if (asChild) {
    return <DropdownPrimitive.Trigger asChild {...props} />;
  }
  return (
    <DropdownPrimitive.Trigger
      type={type ?? "button"}
      className={[styles.trigger, className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}

/**
 * メニューコンテンツ内の項目・セクション見出し・セパレータへ表示順の CSS 変数 `--i` を再帰的に付与する。
 * `DropdownMenuGroup` / `DropdownMenuRadioGroup` / `Fragment` の入れ子も貫通して連番を振り、
 * 項目数が多いメニューでも全体の入場アニメーションが約 0.4 秒以内に収まるよう 1 行あたりの遅延幅を自動調整する。
 *
 * @param children 走査対象の ReactNode
 * @returns `--i` 付与済みの ReactNode と 1 行あたりの遅延時間（ミリ秒）
 */
function prepareStaggeredMenuChildren(children: ReactNode): {
  nodes: ReactNode;
  staggerMs: number;
} {
  let index = 0;

  /**
   * ReactNode ツリーを再帰的に走査し、対象要素へ `--i` を付与する。
   *
   * @param node 走査中の ReactNode
   * @returns 変換後の ReactNode
   */
  function visit(node: ReactNode): ReactNode {
    return Children.map(node, (child) => {
      if (
        !isValidElement<{ children?: ReactNode; style?: CSSProperties }>(child)
      ) {
        return child;
      }

      if (
        child.type === DropdownMenuItem ||
        child.type === DropdownMenuCheckboxItem ||
        child.type === DropdownMenuRadioItem ||
        child.type === DropdownMenuLabel
      ) {
        const currentIndex = index;
        index += 1;
        const existingStyle = child.props.style;
        if (
          existingStyle !== undefined &&
          "--i" in (existingStyle as Record<string, unknown>)
        ) {
          return child;
        }
        return cloneElement(child, {
          style: {
            "--i": currentIndex,
            ...existingStyle,
          } as CSSProperties,
        });
      }

      if (child.type === DropdownMenuSeparator) {
        const existingStyle = child.props.style;
        if (
          existingStyle !== undefined &&
          "--i" in (existingStyle as Record<string, unknown>)
        ) {
          return child;
        }
        return cloneElement(child, {
          style: {
            "--i": Math.max(0, index - 1),
            ...existingStyle,
          } as CSSProperties,
        });
      }

      if (
        child.type === Fragment ||
        child.type === DropdownMenuGroup ||
        child.type === DropdownMenuRadioGroup
      ) {
        return cloneElement(child, undefined, visit(child.props.children));
      }

      return child;
    });
  }

  const nodes = visit(children);
  const steps = Math.max(1, Math.min(index - 1, 16));
  const staggerMs =
    index <= 7 ? 35 : Math.max(14, Math.min(35, Math.round(220 / steps)));
  return { nodes, staggerMs };
}

/**
 * Portal 経由で描画されるドロップダウンメニュー本体パネル。
 * ポインター移動で滑走しキーボード移動で即時追従する Arc 共通のハイライトと、
 * 上の項目から順に表示される自動 stagger アニメーションを内包する。
 *
 * @param props Radix Content プロパティ
 * @returns メニューコンテンツ JSX 要素
 */
export function DropdownMenuContent({
  className,
  style,
  sideOffset = 6,
  align = "end",
  collisionPadding = 12,
  loop = true,
  onFocus,
  onPointerMoveCapture,
  onKeyDownCapture,
  children,
  ...props
}: DropdownMenuContentProps) {
  const reduced = useReducedMotion() ?? false;
  const ctx = useContext(DropdownMenuContext);
  const { nodes: staggeredChildren, staggerMs } =
    prepareStaggeredMenuChildren(children);

  return (
    <DropdownPrimitive.Portal>
      <DropdownPrimitive.Content
        {...props}
        className={[styles.menu, className].filter(Boolean).join(" ")}
        style={
          {
            "--menu-stagger": `${staggerMs}ms`,
            ...style,
          } as CSSProperties
        }
        sideOffset={sideOffset}
        align={align}
        collisionPadding={collisionPadding}
        loop={loop}
        onFocus={(event) => {
          ctx?.onMenuFocus(event);
          onFocus?.(event);
        }}
        onPointerMoveCapture={(event) => {
          ctx?.setPointerMode(true);
          onPointerMoveCapture?.(event);
        }}
        onKeyDownCapture={(event) => {
          ctx?.setPointerMode(false);
          onKeyDownCapture?.(event);
        }}
      >
        {ctx ? (
          <motion.span
            className={styles.highlight}
            data-tone={ctx.highlight?.danger ? "danger" : undefined}
            aria-hidden="true"
            initial={false}
            animate={
              ctx.highlight
                ? { y: ctx.highlight.top, height: ctx.highlight.height, opacity: 1 }
                : { opacity: 0 }
            }
            transition={{
              default:
                ctx.highlight?.glide && !reduced
                  ? motionTokens.spring.morph
                  : { duration: 0 },
              opacity: { duration: reduced ? 0 : motionTokens.duration.instant },
            }}
          />
        ) : null}
        {staggeredChildren}
      </DropdownPrimitive.Content>
    </DropdownPrimitive.Portal>
  );
}

/**
 * 関連するメニュー項目をまとめるグループコンテナ。
 *
 * @param props Radix Group プロパティ
 * @returns グループ JSX 要素
 */
export function DropdownMenuGroup(props: DropdownMenuGroupProps) {
  return <DropdownPrimitive.Group {...props} />;
}

/**
 * メニュー内のセクション見出しラベル。
 *
 * @param props Radix Label プロパティ
 * @returns セクションラベル JSX 要素
 */
export function DropdownMenuLabel({ className, ...props }: DropdownMenuLabelProps) {
  return (
    <DropdownPrimitive.Label
      className={[styles.groupLabel, className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}

/**
 * 単発アクションを実行するメニュー項目。
 * アイコン・危険アクション表現・右寄せ補助要素（ショートカット等）に対応する。
 *
 * @param props 項目プロパティ
 * @returns メニュー項目 JSX 要素
 */
export function DropdownMenuItem({
  icon,
  destructive = false,
  trailing,
  asChild,
  className,
  children,
  ...props
}: DropdownMenuItemProps) {
  const classes = [styles.item, destructive ? styles.destructive : "", className]
    .filter(Boolean)
    .join(" ");

  if (asChild) {
    return (
      <DropdownPrimitive.Item
        asChild
        className={classes}
        data-tone={destructive ? "danger" : undefined}
        {...props}
      >
        {children}
      </DropdownPrimitive.Item>
    );
  }

  return (
    <DropdownPrimitive.Item
      className={classes}
      data-tone={destructive ? "danger" : undefined}
      {...props}
    >
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={styles.itemLabel}>{children}</span>
      {trailing !== undefined && trailing !== null ? (
        <span className={styles.trailing}>{trailing}</span>
      ) : null}
    </DropdownPrimitive.Item>
  );
}

/**
 * オン／オフ状態を切り替えられるチェックボックス付きメニュー項目。
 * 先頭に固定幅のインジケータ領域を確保し、アイコン付き項目とテキスト開始位置を揃える。
 *
 * @param props チェックボックス項目プロパティ
 * @returns チェックボックスメニュー項目 JSX 要素
 */
export function DropdownMenuCheckboxItem({
  icon,
  destructive = false,
  trailing,
  indicator,
  className,
  children,
  ...props
}: DropdownMenuCheckboxItemProps) {
  const classes = [styles.item, destructive ? styles.destructive : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <DropdownPrimitive.CheckboxItem
      className={classes}
      data-tone={destructive ? "danger" : undefined}
      {...props}
    >
      <span className={styles.indicator} aria-hidden="true">
        <DropdownPrimitive.ItemIndicator>
          {indicator ?? <Check size={14} strokeWidth={1.75} aria-hidden="true" />}
        </DropdownPrimitive.ItemIndicator>
      </span>
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={styles.itemLabel}>{children}</span>
      {trailing !== undefined && trailing !== null ? (
        <span className={styles.trailing}>{trailing}</span>
      ) : null}
    </DropdownPrimitive.CheckboxItem>
  );
}

/**
 * 排他選択を行うラジオ項目のグループコンテナ。
 *
 * @param props Radix RadioGroup プロパティ
 * @returns ラジオグループ JSX 要素
 */
export function DropdownMenuRadioGroup(props: DropdownMenuRadioGroupProps) {
  return <DropdownPrimitive.RadioGroup {...props} />;
}

/**
 * `DropdownMenuRadioGroup` 内で単一選択を行うラジオメニュー項目。
 * 選択中の項目はチェックマークと強調色で状態を示す。
 *
 * @param props ラジオ項目プロパティ
 * @returns ラジオメニュー項目 JSX 要素
 */
export function DropdownMenuRadioItem({
  icon,
  trailing,
  indicator,
  className,
  children,
  ...props
}: DropdownMenuRadioItemProps) {
  const classes = [styles.item, styles.selectable, className]
    .filter(Boolean)
    .join(" ");

  return (
    <DropdownPrimitive.RadioItem className={classes} {...props}>
      <span className={styles.indicator} aria-hidden="true">
        <DropdownPrimitive.ItemIndicator>
          {indicator ?? <Check size={14} strokeWidth={1.75} aria-hidden="true" />}
        </DropdownPrimitive.ItemIndicator>
      </span>
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={styles.itemLabel}>{children}</span>
      {trailing !== undefined && trailing !== null ? (
        <span className={styles.trailing}>{trailing}</span>
      ) : null}
    </DropdownPrimitive.RadioItem>
  );
}

/**
 * メニュー内のグループを区切る水平セパレータ。
 *
 * @param props Radix Separator プロパティ
 * @returns セパレータ JSX 要素
 */
export function DropdownMenuSeparator({
  className,
  ...props
}: DropdownMenuSeparatorProps) {
  return (
    <DropdownPrimitive.Separator
      className={[styles.separator, className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}

export const DropdownMenu = Object.assign(DropdownMenuRoot, {
  Trigger: DropdownMenuTrigger,
  Content: DropdownMenuContent,
  Group: DropdownMenuGroup,
  Label: DropdownMenuLabel,
  Item: DropdownMenuItem,
  CheckboxItem: DropdownMenuCheckboxItem,
  RadioGroup: DropdownMenuRadioGroup,
  RadioItem: DropdownMenuRadioItem,
  Separator: DropdownMenuSeparator,
});

export default DropdownMenu;
