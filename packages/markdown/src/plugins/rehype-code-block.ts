import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import { getClassList } from '../utils/hast.js';

/**
 * `<pre>` 要素または内包する `<code>` 要素からプログラミング言語名を取得する。
 * 言語指定が見つからない場合はフォールバックとして `'text'` を返す。
 *
 * @param preNode 対象の `<pre>` HAST要素ノード
 * @returns 言語識別子（例: `'ts'`, `'bash'`, `'text'`）
 */
function extractLanguage(preNode: Element): string {
  const dataLang =
    preNode.properties?.dataLanguage ?? preNode.properties?.['data-language'];
  if (typeof dataLang === 'string' && dataLang.trim()) {
    return dataLang.trim();
  }

  for (const child of preNode.children) {
    if (child.type === 'element' && child.tagName === 'code') {
      const codeClasses = getClassList(child);
      const langClass = codeClasses.find((cls) => cls.startsWith('language-'));
      if (langClass) {
        return langClass.slice('language-'.length) || 'text';
      }
    }
  }

  return 'text';
}

/**
 * コードブロックのコピーボタン内に表示するクリップボード風SVGアイコンのHAST要素を生成する。
 *
 * @returns コピーアイコンを表す `<svg>` HAST要素ノード
 */
function makeCopyIcon(): Element {
  return {
    type: 'element',
    tagName: 'svg',
    properties: {
      xmlns: 'http://www.w3.org/2000/svg',
      width: '15',
      height: '15',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: '1.75',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      ariaHidden: 'true',
    },
    children: [
      {
        type: 'element',
        tagName: 'rect',
        properties: { x: '9', y: '9', width: '11', height: '11', rx: '2' },
        children: [],
      },
      {
        type: 'element',
        tagName: 'path',
        properties: {
          d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
        },
        children: [],
      },
    ],
  };
}

/**
 * `<pre>` 要素を言語名ヘッダーとコピーボタン付きのコンテナ（`.md-code-block`）でラップする rehype プラグインを生成する。
 *
 * @returns HASTツリーを変換するプラグイン関数
 */
export function rehypeCodeBlock() {
  return (tree: Root) => {
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName !== 'pre' || !parent || typeof index !== 'number') {
        return;
      }
      if (
        parent.type === 'element' &&
        getClassList(parent).includes('md-code-block')
      ) {
        return;
      }

      const language = extractLanguage(node);

      const wrapper: Element = {
        type: 'element',
        tagName: 'div',
        properties: {
          className: ['md-code-block'],
          'data-language': language,
        },
        children: [
          {
            type: 'element',
            tagName: 'div',
            properties: { className: ['md-code-header'] },
            children: [
              {
                type: 'element',
                tagName: 'span',
                properties: { className: ['md-code-lang'] },
                children: [{ type: 'text', value: language }],
              },
              {
                type: 'element',
                tagName: 'button',
                properties: {
                  type: 'button',
                  className: ['md-code-copy'],
                  'aria-label': 'コードをコピー',
                  'data-code-copy': 'true',
                },
                children: [
                  makeCopyIcon(),
                  {
                    type: 'element',
                    tagName: 'span',
                    properties: { className: ['md-code-copy-label'] },
                    children: [{ type: 'text', value: 'Copy' }],
                  },
                ],
              },
            ],
          },
          node,
        ],
      };

      parent.children[index] = wrapper;
    });
  };
}
