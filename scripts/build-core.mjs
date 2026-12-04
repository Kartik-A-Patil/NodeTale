// Builds the Rust story core (core-rs) to WASM for the app and the tests.
import { execFileSync } from 'node:child_process';

execFileSync('wasm-pack', ['build', 'core-rs', '--target', 'web', '--out-dir', '../src/core/wasm/pkg', '--no-pack'], { stdio: 'inherit' });
