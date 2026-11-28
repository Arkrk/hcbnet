import type { Element, Root } from 'hast';
import { toString as hastToString } from 'hast-util-to-string';
import { visit } from 'unist-util-visit';
import type { TocHeading } from '@hcbnet/types';
import { getClassList } from '../utils/hast.js';

const HEADING_DEPTH: Record<string, 2 | 3 | 4 | 5> = {
  h2: 2,
  h3: 3,
  h4: 4,
  h5: 5,
};

/**
 * 見出し要素から自動付与されたアンカーリンク（`.md-heading-anchor`）を除外した純粋な見出しテキストを抽出する。
 *
 * @param node 対象の見出しHAST要素ノード
 * @returns アンカー記号を除いた見出し文字列
 */
function extractHeadingTextWithoutAnchor(node: Element): string {
  const parts: string[] = [];
  for (const child of node.children) {
    if (child.type === 'element' && getClassList(child).includes('md-heading-anchor')) {
      continue;
    }
    parts.push(hastToString(child));
  }
  return parts.join('').trim();
}

/**
 * `h2`〜`h5` の見出し要素を走査し、目次（ToC）配列へ見出し情報を収集する rehype プラグインを生成する。
 *
 * @param headingsOut 抽出した見出し情報を追記する出力先配列
 * @returns HASTツリーを走査する変換関数
 */
export function rehypeHeadingsToc(headingsOut: TocHeading[]) {
  return (tree: Root) => {
    visit(tree, 'element', (node) => {
      const depth = HEADING_DEPTH[node.tagName];
      if (!depth) return;

      const id = node.properties?.id;
      if (typeof id !== 'string' || !id) return;

      const text = extractHeadingTextWithoutAnchor(node);
      if (!text) return;

      headingsOut.push({ id, text, depth });
    });
  };
}
