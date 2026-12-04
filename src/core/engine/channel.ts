// One line to a worker. One job runs at a time; of the requests made while it
// does, only the latest is run next, and answers nobody waits for are dropped.
import type { JobInput, JobKind, JobOutput } from './jobs';

export interface Request { id: number; kind: JobKind; input: unknown }
export interface Reply { id: number; output?: unknown; error?: string }

export interface WorkerLike {
  postMessage: (message: Request) => void;
  terminate: () => void;
  onmessage: ((event: { data: Reply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export function createChannel<K extends JobKind>(
  kind: K,
  spawn: () => WorkerLike | null,
  done: (input: JobInput<K>, output: JobOutput<K> | null) => void,
) {
  let worker: WorkerLike | null | undefined;
  let running: Request | null = null;
  let waiting: Request | null = null;
  let id = 0;
  let closed = false;

  const answer = (request: Request, reply: Reply) => {
    if (reply.error) console.error(reply.error);
    done(request.input as JobInput<K>, reply.error ? null : (reply.output as JobOutput<K>));
  };

  /** Without a worker the job still runs, just on this thread. The engine is
   *  fetched only then: it is otherwise the worker's alone. */
  const here = async (request: Request) => {
    let reply: Reply;
    try {
      const { runJob } = await import('./jobs');
      reply = { id: request.id, output: runJob(kind, request.input as JobInput<K>) };
    } catch (error) {
      reply = { id: request.id, error: String(error) };
    }
    finish(reply);
  };

  const start = (request: Request) => {
    running = request;
    if (worker === undefined) {
      worker = spawn();
      if (worker) {
        worker.onmessage = ({ data }) => finish(data);
        // It couldn't load or died: do the work here from now on.
        worker.onerror = () => {
          worker?.terminate();
          worker = null;
          if (running) void here(running);
        };
      }
    }
    if (worker) worker.postMessage(request);
    else void here(request);
  };

  function finish(reply: Reply) {
    const request = running;
    if (closed || !request || reply.id !== request.id) return;
    running = null;
    const next = waiting;
    waiting = null;
    if (next) start(next);
    else answer(request, reply);
  }

  return {
    send(input: JobInput<K>) {
      closed = false;
      const request = { id: ++id, kind, input };
      if (running) waiting = request;
      else start(request);
    },
    close() {
      closed = true;
      worker?.terminate();
      worker = undefined;
      running = waiting = null;
    },
  };
}
