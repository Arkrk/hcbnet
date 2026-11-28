import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import { getClassList } from '../utils/hast.js';

/**
 * `<table>` 要素を横スクロール可能なアクセシブル領域（`.md-table-wrapper`）でラップする rehype プラグインを生成する。
 *
 * @returns HASTツリーを変換するプラグイン関数
 */
export function rehypeTableWrapper() {
  return (tree: Root) => {
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName !== 'table' || !parent || typeof index !== 'number') {
        return;
      }
      if (
        parent.type === 'element' &&
        getClassList(parent).includes('md-table-wrapper')
      ) {
        return;
      }

      const wrapper: Element = {
        type: 'element',
        tagName: 'div',
        properties: {
          className: ['md-table-wrapper'],
          tabIndex: 0,
          role: 'region',
          ariaLabel: 'データテーブル',
        },
        children: [node],
      };

      parent.children[index] = wrapper;
    });
  };
}
