// The Rust story core (core-rs), built to WASM. It is loaded once before the
// app mounts, so every call here is synchronous.
import init, * as core from './wasm/pkg/nodetale_core';

let loading: Promise<unknown> | undefined;

/** Loads the core; in Node (tests) pass the .wasm bytes. Safe to call twice. */
export const loadCore = (wasm?: BufferSource) => (loading ??= init(wasm ? { module_or_path: wasm } : undefined));

/** Throws an Error whose message says why the story can't be opened. */
export function readProjectJson(json: string): unknown {
  try {
    return JSON.parse(core.read_project(json));
  } catch (e) {
    throw new Error(e instanceof Error ? e.message : String(e), { cause: e });
  }
}
