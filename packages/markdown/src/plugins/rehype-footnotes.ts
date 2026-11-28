import type { Root } from 'hast';
import { visit } from 'unist-util-visit';
import { getClassList } from '../utils/hast.js';

/**
 * `remark-gfm` が出力する脚注セクションおよび脚注参照／戻りリンクに対して
 * 共通スタイル用クラス（`.md-footnotes` / `.md-footnote-ref` / `.md-footnote-backref`）を付与する rehype プラグインを生成する。
 *
 * @returns HASTツリーを変換するプラグイン関数
 */
export function rehypeFootnotes() {
  return (tree: Root) => {
    visit(tree, 'element', (node) => {
      if (
        node.tagName === 'section' &&
        (node.properties?.dataFootnotes !== undefined ||
          node.properties?.['data-footnotes'] !== undefined ||
          getClassList(node).includes('footnotes'))
      ) {
        const classes = getClassList(node);
        node.properties = {
          ...node.properties,
          className: [...new Set([...classes, 'md-footnotes'])],
        };
        return;
      }

      if (node.tagName === 'a') {
        const classes = getClassList(node);
        if (
          node.properties?.dataFootnoteRef !== undefined ||
          node.properties?.['data-footnote-ref'] !== undefined
        ) {
          node.properties = {
            ...node.properties,
            className: [...new Set([...classes, 'md-footnote-ref'])],
          };
        } else if (
          node.properties?.dataFootnoteBackref !== undefined ||
          node.properties?.['data-footnote-backref'] !== undefined
        ) {
          node.properties = {
            ...node.properties,
            className: [...new Set([...classes, 'md-footnote-backref'])],
          };
        }
      }
    });
  };
}
