//! A story from outside the app (an imported file, a share link) is checked here
//! before anything uses or saves it. What older files leave out is filled in; a
//! file that is damaged is refused, never partly kept.

use serde_json::{json, Map, Value};

type Bag = Map<String, Value>;

fn refuse<T>(why: &str) -> Result<T, String> {
    Err(format!("This isn’t a NodeTale project that can be opened: {why}."))
}

fn bag(v: Value, what: &str) -> Result<Bag, String> {
    match v {
        Value::Object(m) => Ok(m),
        _ => refuse(&format!("{what} is damaged")),
    }
}

/// A list that may be left out, but must be a list if it is there.
fn list(v: Option<Value>, what: &str) -> Result<Vec<Value>, String> {
    match v {
        None | Some(Value::Null) => Ok(Vec::new()),
        Some(Value::Array(a)) => Ok(a),
        _ => refuse(&format!("{what} is not a list")),
    }
}

fn text(m: &Bag, key: &str, what: &str) -> Result<(), String> {
    match m.get(key) {
        Some(Value::String(s)) if !s.is_empty() => Ok(()),
        _ => refuse(&format!("{what} is missing")),
    }
}

fn node(v: Value) -> Result<Value, String> {
    let mut node = bag(v, "a scene")?;
    text(&node, "id", "a scene’s id")?;
    text(&node, "type", "a scene’s kind")?;
    if !node.get("position").is_some_and(Value::is_object) {
        node.insert("position".into(), json!({ "x": 0, "y": 0 }));
    }
    if !node.get("data").is_some_and(Value::is_object) {
        node.insert("data".into(), json!({}));
    }
    Ok(Value::Object(node))
}

fn edge(v: Value) -> Result<Value, String> {
    let edge = bag(v, "a connection")?;
    for end in ["id", "source", "target"] {
        text(&edge, end, &format!("a connection’s {end}"))?;
    }
    Ok(Value::Object(edge))
}

fn board(v: Value) -> Result<Value, String> {
    let mut board = bag(v, "a board")?;
    text(&board, "id", "a board’s id")?;
    if !board.get("name").is_some_and(Value::is_string) {
        board.insert("name".into(), "Board".into());
    }
    let nodes = list(board.remove("nodes"), "a board’s scenes")?.into_iter().map(node).collect::<Result<_, _>>()?;
    board.insert("nodes".into(), Value::Array(nodes));
    let edges = list(board.remove("edges"), "a board’s connections")?.into_iter().map(edge).collect::<Result<_, _>>()?;
    board.insert("edges".into(), Value::Array(edges));
    Ok(Value::Object(board))
}

/// `value` as a complete project, or the reason it can't be opened.
pub fn read_project(value: Value) -> Result<Value, String> {
    let mut project = bag(value, "the file")?;
    text(&project, "name", "the story’s name")?;
    let boards: Vec<Value> = list(project.remove("boards"), "the boards")?.into_iter().map(board).collect::<Result<_, _>>()?;
    if boards.is_empty() {
        return refuse("it has no boards");
    }
    let first = boards[0]["id"].clone();
    let active_ok = boards.iter().any(|b| Some(&b["id"]) == project.get("activeBoardId"));
    project.insert("boards".into(), Value::Array(boards));
    for key in ["variables", "assets", "folders"] {
        let what = format!("the {key}");
        let items = list(project.remove(key), &what)?
            .into_iter()
            .map(|x| bag(x, &format!("one of the {key}")).map(Value::Object))
            .collect::<Result<_, _>>()?;
        project.insert(key.into(), Value::Array(items));
    }
    if !active_ok {
        project.insert("activeBoardId".into(), first);
    }
    Ok(Value::Object(project))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn good() -> Value {
        json!({ "name": "S", "boards": [{ "id": "b", "name": "B", "nodes": [{ "id": "n", "type": "elementNode", "position": { "x": 1, "y": 2 }, "data": { "label": "Start" } }], "edges": [] }] })
    }

    #[test]
    fn fills_what_older_files_leave_out() {
        let read = read_project(good()).unwrap();
        assert_eq!((&read["variables"], &read["assets"], &read["folders"], &read["activeBoardId"]), (&json!([]), &json!([]), &json!([]), &json!("b")));
        let bare = read_project(json!({ "name": "S", "boards": [{ "id": "b", "nodes": [{ "id": "n", "type": "elementNode" }] }] })).unwrap();
        let b = &bare["boards"][0];
        assert_eq!((&b["name"], &b["edges"], &b["nodes"][0]["position"], &b["nodes"][0]["data"]), (&json!("Board"), &json!([]), &json!({ "x": 0, "y": 0 }), &json!({})));
    }

    #[test]
    fn keeps_a_valid_active_board() {
        let mut p = good();
        p["boards"].as_array_mut().unwrap().push(json!({ "id": "c", "nodes": [] }));
        p["activeBoardId"] = json!("c");
        assert_eq!(read_project(p).unwrap()["activeBoardId"], json!("c"));
    }

    #[test]
    fn refuses_damaged_files() {
        let boards = good()["boards"].clone();
        let mut vars = good();
        vars["variables"] = json!({});
        let cases = [
            (json!("hello"), "the file is damaged"),
            (json!([]), "the file is damaged"),
            (json!({ "boards": boards }), "the story’s name is missing"),
            (json!({ "name": "S", "boards": [] }), "it has no boards"),
            (json!({ "name": "S", "boards": "x" }), "the boards is not a list"),
            (json!({ "name": "S", "boards": [{ "nodes": [] }] }), "a board’s id is missing"),
            (json!({ "name": "S", "boards": [{ "id": "b", "nodes": {} }] }), "a board’s scenes is not a list"),
            (json!({ "name": "S", "boards": [{ "id": "b", "nodes": [{ "type": "elementNode" }] }] }), "a scene’s id is missing"),
            (json!({ "name": "S", "boards": [{ "id": "b", "nodes": [{ "id": "n" }] }] }), "a scene’s kind is missing"),
            (json!({ "name": "S", "boards": [{ "id": "b", "nodes": [], "edges": [{ "id": "e", "source": "n" }] }] }), "a connection’s target is missing"),
            (vars, "the variables is not a list"),
        ];
        for (value, why) in cases {
            assert_eq!(read_project(value), Err(format!("This isn’t a NodeTale project that can be opened: {why}.")));
        }
    }
}
