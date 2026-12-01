import { useEffect, useRef, useState } from 'react';
import { createChannel, WorkerLike } from '../core/engine/channel';
import type { JobInput, JobKind, JobOutput } from '../core/engine/jobs';

const spawn = (): WorkerLike | null =>
  typeof Worker === 'undefined'
    ? null
    : (new Worker(new URL('../core/engine/engine.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike);

/**
 * `input`'s result, computed off the main thread. Keep `input` the same object
 * until it really changes. While a newer one is computed the previous result is
 * still returned, with `pending` true; a null input clears it.
 */
export function useEngine<K extends JobKind>(kind: K, input: JobInput<K> | null): { output: JobOutput<K> | null; pending: boolean } {
  const [state, setState] = useState<{ input: JobInput<K>; output: JobOutput<K> | null } | null>(null);
  const channel = useRef<ReturnType<typeof createChannel<K>> | null>(null);

  useEffect(() => () => {
    channel.current?.close();
    channel.current = null;
  }, []);

  useEffect(() => {
    if (input === null) {
      // Whatever is still being computed is no longer wanted.
      channel.current?.close();
      setState(null);
      return;
    }
    channel.current ??= createChannel(kind, spawn, (done, output) => setState({ input: done, output }));
    channel.current.send(input);
  }, [kind, input]);

  return { output: input === null ? null : state?.output ?? null, pending: input !== null && state?.input !== input };
}
