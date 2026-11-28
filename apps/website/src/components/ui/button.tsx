import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium',
    'border transition-colors duration-150 select-none cursor-pointer',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    'motion-safe:transition-[color,background-color,border-color,transform] motion-safe:active:not-disabled:scale-[0.97]',
    'disabled:pointer-events-none disabled:cursor-not-allowed',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: [
          'bg-primary text-primary-foreground border-transparent',
          'hover:bg-primary-hover active:bg-primary-active',
          'disabled:bg-disabled disabled:text-disabled-foreground disabled:border-disabled-border',
        ].join(' '),
        default: [
          'bg-primary text-primary-foreground border-transparent',
          'hover:bg-primary-hover active:bg-primary-active',
          'disabled:bg-disabled disabled:text-disabled-foreground disabled:border-disabled-border',
        ].join(' '),
        secondary: [
          'bg-secondary text-secondary-foreground border-transparent',
          'hover:bg-secondary-hover active:bg-secondary-active',
          'disabled:bg-disabled disabled:text-disabled-foreground disabled:border-disabled-border',
        ].join(' '),
        outline: [
          'bg-background text-foreground border-border',
          'hover:bg-outline-hover hover:border-border-hover active:bg-outline-active',
          'disabled:bg-disabled disabled:text-disabled-foreground disabled:border-disabled-border',
        ].join(' '),
        destructive: [
          'bg-destructive text-destructive-foreground border-transparent',
          'hover:bg-destructive-hover active:bg-destructive-active',
          'disabled:bg-disabled disabled:text-disabled-foreground disabled:border-disabled-border',
        ].join(' '),
        ghost: [
          'bg-transparent text-foreground border-transparent',
          'hover:bg-accent-hover hover:text-accent-foreground active:bg-accent-active',
          'disabled:bg-transparent disabled:text-disabled-foreground',
        ].join(' '),
        link: [
          'bg-transparent text-foreground border-transparent underline-offset-4',
          'hover:underline active:opacity-80',
          'disabled:text-disabled-foreground disabled:no-underline',
        ].join(' '),
      },
      size: {
        sm: 'h-8 px-3 text-xs rounded-md gap-1.5',
        md: 'h-9 px-4 text-sm rounded-lg gap-2',
        default: 'h-9 px-4 text-sm rounded-lg gap-2',
        lg: 'h-10 px-5 text-sm rounded-lg gap-2',
        icon: 'size-9 rounded-lg',
        'icon-sm': 'size-8 rounded-md',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    ref?: React.Ref<HTMLButtonElement>;
  };

/**
 * 独自UIライブラリの汎用ボタンコンポーネント。
 * `variant`（プライマリ・セカンダリ・ボーダー・破壊的・ゴースト・リンク）と `size` に応じて、
 * 通常／hover／active／disabled／focus-visible の各状態スタイルを統一トークンで適用する。
 *
 * @param props ボタン要素の標準属性および見た目指定プロパティ
 * @returns スタイリングされた `<button>` 要素
 */
export function Button({
  className,
  variant,
  size,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { buttonVariants };
