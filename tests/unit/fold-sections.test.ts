import { expect, it } from 'vitest';
import { foldSections } from '../../src/core/canvas/foldSections';

const n = (id: string, parentNode?: string, data = {}, type = 'elementNode') => ({ id, type, parentNode, data });
const e = (source: string, target: string) => ({ id: `${source}${target}`, source, target, sourceHandle: 'x' });
const nodes = (outer = true) => [n('s', undefined, { collapsed: outer }, 'sectionNode'), n('t', 's', { collapsed: true }, 'sectionNode'), n('a', 's'), n('b', 't'), n('out')];
const edges = [e('a', 'b'), e('out', 'a'), e('out', 'b'), e('b', 'out')];

it('hides what is inside and ends crossing connections on the section, once per pair', () => {
  const f = foldSections(nodes(), edges);
  expect(f.nodes.filter((x) => 'hidden' in x && x.hidden).map((x) => x.id)).toEqual(['t', 'a', 'b']);
  expect(f.edges.map((x) => [x.source, x.target, x.sourceHandle])).toEqual([['out', 's', 'x'], ['s', 'out', null]]);
});

it('a collapsed section inside an open one folds by itself, and opening shows everything again', () => {
  expect(foldSections(nodes(false), edges).edges.map((x) => `${x.source}>${x.target}`)).toEqual(['a>t', 'out>a', 'out>t', 't>out']);
  const open = foldSections(nodes(), edges).nodes.map((x) => ({ ...x, data: {} }));
  expect(foldSections(open, edges).nodes.some((x) => 'hidden' in x && x.hidden)).toBe(false);
});
