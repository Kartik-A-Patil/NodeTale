// Every unit test runs with the Rust core loaded, as the app does.
import fs from 'node:fs';
import { loadCore } from '../../src/core/rust';

await loadCore(fs.readFileSync('src/core/wasm/pkg/nodetale_core_bg.wasm'));
