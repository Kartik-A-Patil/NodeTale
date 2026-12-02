//! Stories and media as files, in the same places and shapes the Electron app
//! used, so stories made with it open unchanged:
//!   projects/<id>.json, assets/<id> with assets/<id>.meta (its type),
//!   project-summaries.json (the dashboard's list).

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

pub struct Store {
    root: PathBuf,
}

/// Only the last part of an id is ever used as a file name, so no id can reach
/// outside the app's folders.
fn file_name(id: &str) -> io::Result<&str> {
    Path::new(id)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| *n == id)
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "not a valid id"))
}

/// Written beside the target, then renamed over it: a crash can't leave half a file.
fn write_atomic(target: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut temp = target.as_os_str().to_owned();
    temp.push(format!(".{}.tmp", std::process::id()));
    fs::write(&temp, bytes)?;
    fs::rename(&temp, target)
}

fn if_missing<T>(result: io::Result<T>) -> io::Result<Option<T>> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

impl Store {
    pub fn open(root: PathBuf) -> io::Result<Self> {
        fs::create_dir_all(root.join("projects"))?;
        fs::create_dir_all(root.join("assets"))?;
        Ok(Store { root })
    }

    fn project(&self, id: &str) -> io::Result<PathBuf> {
        Ok(self.root.join("projects").join(format!("{}.json", file_name(id)?)))
    }

    fn asset(&self, id: &str) -> io::Result<PathBuf> {
        Ok(self.root.join("assets").join(file_name(id)?))
    }

    pub fn save_project(&self, id: &str, json: &str) -> io::Result<()> {
        write_atomic(&self.project(id)?, json.as_bytes())
    }

    /// Every story's text; one that can't be read is left out.
    pub fn all_projects(&self) -> io::Result<Vec<String>> {
        let mut all = Vec::new();
        for entry in fs::read_dir(self.root.join("projects"))? {
            let path = entry?.path();
            if path.extension().is_some_and(|e| e == "json") {
                if let Ok(text) = fs::read_to_string(&path) {
                    all.push(text);
                }
            }
        }
        Ok(all)
    }

    /// By id, or by name (old links use the story's name).
    pub fn load_project(&self, id_or_name: &str) -> io::Result<Option<String>> {
        if let Ok(path) = self.project(id_or_name) {
            if let Some(text) = if_missing(fs::read_to_string(path))? {
                return Ok(Some(text));
            }
        }
        Ok(self.all_projects()?.into_iter().find(|text| {
            serde_json::from_str::<serde_json::Value>(text)
                .is_ok_and(|p| p["name"].as_str() == Some(id_or_name))
        }))
    }

    pub fn delete_project(&self, id: &str) -> io::Result<()> {
        if_missing(fs::remove_file(self.project(id)?)).map(|_| ())
    }

    pub fn summaries(&self) -> io::Result<String> {
        Ok(if_missing(fs::read_to_string(self.root.join("project-summaries.json")))?
            .unwrap_or_else(|| "[]".into()))
    }

    pub fn save_summaries(&self, json: &str) -> io::Result<()> {
        write_atomic(&self.root.join("project-summaries.json"), json.as_bytes())
    }

    pub fn save_asset(&self, id: &str, mime: &str, bytes: &[u8]) -> io::Result<()> {
        let path = self.asset(id)?;
        write_atomic(&path, bytes)?;
        fs::write(path.with_file_name(format!("{id}.meta")), mime)
    }

    pub fn read_asset(&self, id: &str) -> io::Result<Vec<u8>> {
        fs::read(self.asset(id)?)
    }

    /// Empty if it was never recorded.
    pub fn asset_type(&self, id: &str) -> io::Result<String> {
        let meta = self.asset(id)?.with_file_name(format!("{}.meta", file_name(id)?));
        Ok(if_missing(fs::read_to_string(meta))?.unwrap_or_default().trim().to_string())
    }

    pub fn delete_asset(&self, id: &str) -> io::Result<()> {
        if_missing(fs::remove_file(self.asset(id)?)).map(|_| ())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(name: &str) -> Store {
        let root = std::env::temp_dir().join(format!("nodetale-store-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        Store::open(root).unwrap()
    }

    #[test]
    fn keeps_projects_and_finds_them_by_id_or_name() {
        let s = store("projects");
        s.save_project("abc", r#"{"id":"abc","name":"My story"}"#).unwrap();
        assert!(s.load_project("abc").unwrap().unwrap().contains("My story"));
        assert!(s.load_project("My story").unwrap().unwrap().contains("abc"));
        assert_eq!(s.load_project("nothing").unwrap(), None);
        s.delete_project("abc").unwrap();
        s.delete_project("abc").unwrap();
        assert!(s.all_projects().unwrap().is_empty());
    }

    #[test]
    fn keeps_media_with_its_type() {
        let s = store("assets");
        s.save_asset("a1", "audio/mpeg", &[1, 2, 3]).unwrap();
        assert_eq!(s.read_asset("a1").unwrap(), vec![1, 2, 3]);
        assert_eq!(s.asset_type("a1").unwrap(), "audio/mpeg");
        assert_eq!(s.asset_type("other").unwrap(), "");
        s.delete_asset("a1").unwrap();
        assert!(s.read_asset("a1").is_err());
    }

    #[test]
    fn starts_with_an_empty_list() {
        let s = store("list");
        assert_eq!(s.summaries().unwrap(), "[]");
        s.save_summaries("[1]").unwrap();
        assert_eq!(s.summaries().unwrap(), "[1]");
    }

    #[test]
    fn refuses_ids_that_point_elsewhere() {
        let s = store("escape");
        for id in ["../x", "a/b", "/etc/passwd", "..", ""] {
            assert!(s.save_project(id, "{}").is_err(), "{id}");
            assert!(s.read_asset(id).is_err(), "{id}");
        }
    }
}
