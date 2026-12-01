import { it, expect, vi } from 'vitest';
import { createChannel, Reply, Request, WorkerLike } from '../../src/core/engine/channel';
import { smartLayout, LARGE_BOARD } from '../../src/core/layout/smartLayout';
import { item } from './layout-helpers';

const fake = () => {
  const sent: Request[] = [];
  const worker: WorkerLike = { postMessage: (m) => { sent.push(m); }, terminate: vi.fn(), onmessage: null, onerror: null };
  const reply = (r: Reply) => worker.onmessage!({ data: r });
  return { sent, worker, reply };
};
const input = (n: number) => ({ project: { n } as never });

it('runs one job at a time, then only the latest of those that waited', () => {
  const { sent, worker, reply } = fake();
  const done = vi.fn();
  const channel = createChannel('analysis', () => worker, done);
  channel.send(input(1));
  channel.send(input(2));
  channel.send(input(3));
  expect(sent).toHaveLength(1);
  reply({ id: sent[0].id, output: 'one' });
  // Superseded: nobody hears about it.
  expect(done).not.toHaveBeenCalled();
  expect(sent.map((s) => s.input)).toEqual([input(1), input(3)]);
  reply({ id: sent[1].id, output: 'three' });
  expect(done).toHaveBeenCalledWith(input(3), 'three');
});

it('says nothing once closed', () => {
  const { sent, worker, reply } = fake();
  const done = vi.fn();
  const channel = createChannel('analysis', () => worker, done);
  channel.send(input(1));
  channel.close();
  reply({ id: sent[0].id, output: 'late' });
  expect(done).not.toHaveBeenCalled();
  expect(worker.terminate).toHaveBeenCalled();
});

const boxes = (n: number) => Array.from({ length: n }, (_, i) => item(`s${i}`, i * 10, 0));
const options = { direction: 'auto' as const, spacing: 'normal' as const, screen: { width: 1400, height: 900 } };
const work = { items: boxes(3), links: [{ source: 's0', target: 's1' }], options };

it.each([
  ['there is no worker', () => null],
  ['the worker fails to start', () => {
    const { worker } = fake();
    worker.postMessage = () => queueMicrotask(() => worker.onerror!(new Error('blocked')));
    return worker;
  }],
])('does the work itself when %s', async (_, spawn) => {
  const result = await new Promise((resolve) => createChannel('layout', spawn, (_i, output) => resolve(output)).send(work));
  expect(result).toEqual(smartLayout(work.items, work.links, options));
});

it('tries one direction only on a large board, the one that suits the screen', () => {
  const links = Array.from({ length: LARGE_BOARD }, (_, i) => ({ source: `s${i}`, target: `s${i + 1}` }));
  const wide = smartLayout(boxes(LARGE_BOARD + 1), links, options);
  const tall = smartLayout(boxes(LARGE_BOARD + 1), links, { ...options, screen: { width: 600, height: 1200 } });
  expect([wide.direction, tall.direction]).toEqual(['LR', 'TB']);
});
