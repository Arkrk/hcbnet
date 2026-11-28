import type { Element } from 'hast';

/**
 * HAST要素ノードに設定されているCSSクラス名の一覧を配列として取得する。
 * `className` と `class` の両方のプロパティ形式に対応する。
 *
 * @param node 対象のHAST要素ノード
 * @returns クラス名文字列の配列
 */
export function getClassList(node: Element): string[] {
  const cls = node.properties?.className ?? node.properties?.class;
  if (Array.isArray(cls)) return cls.map(String);
  if (cls !== undefined && cls !== null) {
    return String(cls).split(/\s+/).filter(Boolean);
  }
  return [];
}
