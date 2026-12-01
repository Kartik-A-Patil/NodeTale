import { runJob } from './jobs';
import type { Reply, Request } from './channel';

self.onmessage = ({ data }: MessageEvent<Request>) => {
  let reply: Reply;
  try {
    reply = { id: data.id, output: runJob(data.kind, data.input as never) };
  } catch (error) {
    reply = { id: data.id, error: String(error) };
  }
  self.postMessage(reply);
};
