import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * 複数のクラス名・条件付きクラス指定を結合し、競合するTailwind CSSクラスを安全にマージする。
 *
 * @param inputs 結合対象のクラス値（文字列・配列・オブジェクト等）
 * @returns 最適化された単一のクラス文字列
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
