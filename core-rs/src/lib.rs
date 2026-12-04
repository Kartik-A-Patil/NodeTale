//! NodeTale's story logic. Each export takes and returns JSON text, so the
//! TypeScript side keeps its own types and only these functions cross over.

mod read;

use wasm_bindgen::prelude::*;

/// The refusal message is the error, word for word, for the user to read.
#[wasm_bindgen]
pub fn read_project(json: &str) -> Result<String, JsError> {
    let value = serde_json::from_str(json).map_err(|e| JsError::new(&e.to_string()))?;
    read::read_project(value).map(|p| p.to_string()).map_err(|why| JsError::new(&why))
}
