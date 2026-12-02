// A stored file as an HTTP response, read in pieces from disk. Audio and video
// ask for byte ranges: without answers they can't seek, and reading the whole
// file for every request kept large media in memory.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

/** `range` is the request's Range header; only a single range is understood. */
export async function fileResponse(file: string, type: string, range: string | null): Promise<Response> {
  const size = await stat(file).then((s) => (s.isFile() ? s.size : null), () => null);
  if (size === null) return new Response(null, { status: 404 });

  let start = 0, end = size - 1;
  const asked = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  const part = !!asked && !!(asked[1] || asked[2]);
  if (part) {
    // "-500" is the last 500 bytes.
    if (!asked![1]) start = Math.max(0, size - Number(asked![2]));
    else {
      start = Number(asked![1]);
      if (asked![2]) end = Math.min(end, Number(asked![2]));
    }
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }

  const headers: Record<string, string> = { 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1) };
  if (type) headers['Content-Type'] = type;
  if (part) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  const body = size ? (Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream) : null;
  return new Response(body, { status: part ? 206 : 200, headers });
}
