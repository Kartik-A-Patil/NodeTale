//! NodeTale's story logic. Each export takes and returns JSON text, so the
//! TypeScript side keeps its own types and only these functions cross over.

mod read;

use wasm_bindgen::prelude::*;

fn parse<T: serde::de::DeserializeOwned>(json: &str) -> Result<T, JsError> {
    serde_json::from_str(json).map_err(|e| JsError::new(&e.to_string()))
}

/// The refusal message is the error, word for word, for the user to read.
#[wasm_bindgen]
pub fn read_project(json: &str) -> Result<String, JsError> {
    read::read_project(parse(json)?).map(|p| p.to_string()).map_err(|why| JsError::new(&why))
}
