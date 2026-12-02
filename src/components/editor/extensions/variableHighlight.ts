import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { VARIABLE_PATTERN, VARIABLE_TOKEN_CLASS } from '../../../utils/html';

const variableHighlightKey = new PluginKey<DecorationSet>('variableHighlight');

// A paragraph's text that wasn't edited is the same object: scanned once.
const found = new WeakMap<object, { at: number; token: string }[]>();

const placeholdersIn = (node: { text?: string }) => {
  let list = found.get(node);
  if (!list) found.set(node, (list = Array.from((node.text ?? '').matchAll(VARIABLE_PATTERN), (m) => ({ at: m.index, token: m[0] }))));
  return list;
};

const findVariableDecorations = (document: Parameters<typeof DecorationSet.create>[0]) => {
  const decorations: Decoration[] = [];

  document.descendants((node, position, parent) => {
    if (!node.isText || parent?.type.name === 'codeBlock') return;

    for (const { at, token } of placeholdersIn(node)) {
      decorations.push(Decoration.inline(position + at, position + at + token.length, {
        class: VARIABLE_TOKEN_CLASS,
        'data-variable': token.slice(2, -2).trim(),
      }));
    }
  });

  return DecorationSet.create(document, decorations);
};

export const variableHighlight = Extension.create({
  name: 'variableHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: variableHighlightKey,
        state: {
          init: (_config, state) => findVariableDecorations(state.doc),
          apply: (transaction, decorations) => transaction.docChanged
            ? findVariableDecorations(transaction.doc)
            : decorations.map(transaction.mapping, transaction.doc),
        },
        props: {
          decorations: (state) => variableHighlightKey.getState(state) ?? DecorationSet.empty,
        },
      }),
    ];
  },
});
