pub mod analysis;
pub mod event_mapper;
pub mod parser;
pub mod search;

use analysis::{analyze_file_access_chains, SessionAnalysis};
use parser::{Event, EventDisplay};
use search::SearchEngine;
use std::sync::Mutex;
use tauri::State;

struct AppState {
    search_engine: Mutex<Option<SearchEngine>>,
}

#[tauri::command]
fn analyze_attack_chains(
    include_direct_access: bool, 
    state: State<'_, AppState>
) -> Result<Vec<SessionAnalysis>, String> {
    let engine = state.search_engine.lock().unwrap();
    if let Some(engine) = &*engine {
        Ok(analyze_file_access_chains(engine.get_events_slice(), include_direct_access))
    } else {
        Ok(Vec::new())
    }
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
async fn open_file(path: String, state: State<'_, AppState>) -> Result<usize, String> {
    // This might be slow, so async is good.
    // However, Mutex lock is synchronous.
    // Ideally we run parsing in a blocking thread.

    let events = tauri::async_runtime::spawn_blocking(move || parser::parse_file(&path))
        .await
        .map_err(|e| e.to_string())??;

    let count = events.len();
    let engine = SearchEngine::new(events);
    *state.search_engine.lock().unwrap() = Some(engine);
    Ok(count)
}

#[tauri::command]
fn get_events(
    page: usize,
    page_size: usize,
    state: State<'_, AppState>,
) -> Result<(Vec<EventDisplay>, usize), String> {
    let engine = state.search_engine.lock().unwrap();
    if let Some(engine) = &*engine {
        Ok(engine.search("", page, page_size, None, None, None, None))
    } else {
        Ok((Vec::new(), 0))
    }
}

#[tauri::command]
fn search_events(
    query: String,
    page: usize,
    page_size: usize,
    start_date: Option<String>,
    end_date: Option<String>,
    sort_by: Option<String>,
    sort_order: Option<String>,
    state: State<'_, AppState>,
) -> Result<(Vec<EventDisplay>, usize), String> {
    let engine = state.search_engine.lock().unwrap();
    if let Some(engine) = &*engine {
        let start = start_date.and_then(|s| {
            chrono::DateTime::parse_from_rfc3339(&s)
                .ok()
                .map(|dt| dt.with_timezone(&chrono::Utc))
        });
        let end = end_date.and_then(|s| {
            chrono::DateTime::parse_from_rfc3339(&s)
                .ok()
                .map(|dt| dt.with_timezone(&chrono::Utc))
        });

        Ok(engine.search(&query, page, page_size, start, end, sort_by, sort_order))
    } else {
        Ok((Vec::new(), 0))
    }
}

#[tauri::command]
fn get_event_by_index(index: usize, state: State<'_, AppState>) -> Result<Option<Event>, String> {
    let engine = state.search_engine.lock().unwrap();
    if let Some(engine) = &*engine {
        Ok(engine.get_event(index))
    } else {
        Ok(None)
    }
}

#[tauri::command]
fn export_events(
    query: String,
    start_date: Option<String>,
    end_date: Option<String>,
    sort_by: Option<String>,
    sort_order: Option<String>,
    path: String,
    format: String,
    state: State<'_, AppState>,
) -> Result<usize, String> {
    let engine = state.search_engine.lock().unwrap();
    if let Some(engine) = &*engine {
        let start = start_date.and_then(|s| {
            chrono::DateTime::parse_from_rfc3339(&s)
                .ok()
                .map(|dt| dt.with_timezone(&chrono::Utc))
        });
        let end = end_date.and_then(|s| {
            chrono::DateTime::parse_from_rfc3339(&s)
                .ok()
                .map(|dt| dt.with_timezone(&chrono::Utc))
        });

        engine.export(&query, start, end, sort_by, sort_order, &path, &format)
    } else {
        Err("No file loaded".to_string())
    }
}

use search::TimelineBucket;

#[tauri::command]
fn get_timeline_data(
    query: String,
    start_date: Option<String>,
    end_date: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<TimelineBucket>, String> {
    let engine = state.search_engine.lock().unwrap();
    if let Some(engine) = &*engine {
        let start = start_date.and_then(|s| {
            chrono::DateTime::parse_from_rfc3339(&s)
                .ok()
                .map(|dt| dt.with_timezone(&chrono::Utc))
        });
        let end = end_date.and_then(|s| {
            chrono::DateTime::parse_from_rfc3339(&s)
                .ok()
                .map(|dt| dt.with_timezone(&chrono::Utc))
        });

        Ok(engine.get_timeline_data(&query, start, end))
    } else {
        Ok(Vec::new())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            search_engine: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            open_file,
            get_events,
            search_events,
            get_event_by_index,
            get_timeline_data,
            export_events,
            analyze_attack_chains
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
