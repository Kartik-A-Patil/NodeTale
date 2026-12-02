mod store;

use std::sync::Mutex;
use store::Store;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{Manager, State};
use tauri_plugin_dialog::DialogExt;

/// One lock: autosave and a manual save must not write the same file at once.
struct App(Mutex<Store>);

type Reply<T> = Result<T, String>;

fn with<T>(app: &State<App>, run: impl FnOnce(&Store) -> std::io::Result<T>) -> Reply<T> {
    let store = app.0.lock().map_err(|e| e.to_string())?;
    run(&store).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_project(app: State<App>, id: String, json: String) -> Reply<()> {
    with(&app, |s| s.save_project(&id, &json))
}

#[tauri::command]
fn load_project(app: State<App>, id: String) -> Reply<Option<String>> {
    with(&app, |s| s.load_project(&id))
}

#[tauri::command]
fn all_projects(app: State<App>) -> Reply<Vec<String>> {
    with(&app, |s| s.all_projects())
}

#[tauri::command]
fn delete_project(app: State<App>, id: String) -> Reply<()> {
    with(&app, |s| s.delete_project(&id))
}

#[tauri::command]
fn load_summaries(app: State<App>) -> Reply<String> {
    with(&app, |s| s.summaries())
}

#[tauri::command]
fn save_summaries(app: State<App>, json: String) -> Reply<()> {
    with(&app, |s| s.save_summaries(&json))
}

/// A header the page set, percent-encoded there so any name survives.
fn header(request: &Request, name: &str) -> Reply<String> {
    let value = request.headers().get(name).and_then(|v| v.to_str().ok()).ok_or_else(|| format!("missing {name}"))?;
    let mut bytes = Vec::new();
    let mut rest = value.bytes();
    while let Some(b) = rest.next() {
        if b != b'%' {
            bytes.push(b);
            continue;
        }
        let hex = [rest.next(), rest.next()];
        let [Some(a), Some(b)] = hex else { return Err("bad header".into()) };
        let code = std::str::from_utf8(&[a, b]).ok().and_then(|h| u8::from_str_radix(h, 16).ok()).ok_or("bad header")?;
        bytes.push(code);
    }
    String::from_utf8(bytes).map_err(|e| e.to_string())
}

fn body<'a>(request: &'a Request) -> Reply<&'a [u8]> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err("expected raw bytes".into()),
    }
}

/// The file's bytes are the body, so media isn't turned into text on the way.
#[tauri::command]
fn save_asset(app: State<App>, request: Request) -> Reply<()> {
    let (id, mime, bytes) = (header(&request, "id")?, header(&request, "mime")?, body(&request)?);
    with(&app, |s| s.save_asset(&id, &mime, bytes))
}

#[tauri::command]
fn read_asset(app: State<App>, id: String) -> Reply<Response> {
    with(&app, |s| s.read_asset(&id)).map(Response::new)
}

#[tauri::command]
fn asset_type(app: State<App>, id: String) -> Reply<String> {
    with(&app, |s| s.asset_type(&id))
}

#[tauri::command]
fn delete_asset(app: State<App>, id: String) -> Reply<()> {
    with(&app, |s| s.delete_asset(&id))
}

/// "Save as" for an export: this webview has no downloads of its own.
/// False when the author cancels. Async, so the dialog doesn't block the window.
#[tauri::command]
async fn export_file(app: tauri::AppHandle, request: Request<'_>) -> Reply<bool> {
    let name = header(&request, "name")?;
    let bytes = body(&request)?.to_vec();
    let Some(path) = app.dialog().file().set_file_name(&name).blocking_save_file() else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, bytes).map_err(|e| e.to_string())?;
    Ok(true)
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // ~/.config/nodetale on Linux: stories made with the earlier desktop app are here.
            let root = app.path().config_dir()?.join("nodetale");
            app.manage(App(Mutex::new(Store::open(root)?)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            save_project, load_project, all_projects, delete_project, load_summaries, save_summaries,
            save_asset, read_asset, asset_type, delete_asset, export_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running NodeTale");
}
