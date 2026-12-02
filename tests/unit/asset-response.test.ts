// @vitest-environment node
import { it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileResponse } from '../../electron/fileResponse';

let dir = '';
let file = '';
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nt-asset-'));
  file = path.join(dir, 'a');
  fs.writeFileSync(file, 'abcdefghij');
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const ask = async (range: string | null, target = file) => {
  const r = await fileResponse(target, 'video/mp4', range);
  return [r.status, await r.text(), r.headers.get('content-range'), r.headers.get('content-length')];
};

it('sends the whole file when no part is asked for', async () => {
  expect(await ask(null)).toEqual([200, 'abcdefghij', null, '10']);
});

it.each([
  ['bytes=2-4', 'cde', 'bytes 2-4/10'],
  ['bytes=7-', 'hij', 'bytes 7-9/10'],
  ['bytes=-3', 'hij', 'bytes 7-9/10'],
  ['bytes=8-99', 'ij', 'bytes 8-9/10'],
])('sends just the part asked for by %s, so media can seek', async (range, body, content) => {
  expect(await ask(range)).toEqual([206, body, content, String(body.length)]);
});

it('says when the part does not exist', async () => {
  expect(await ask('bytes=20-')).toEqual([416, '', 'bytes */10', null]);
});

it('says when the file does not exist', async () => {
  expect((await ask(null, path.join(dir, 'nope')))[0]).toBe(404);
});
