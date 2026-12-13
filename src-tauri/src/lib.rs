pub mod cli_renderer;
pub mod dsp_engine;
pub mod voicebank_scanner;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeBackendInfo {
    pub runtime: String,
    pub version: String,
    pub cpu_threads: usize,
    pub capabilities: Vec<String>,
}

#[tauri::command]
fn get_native_backend_info() -> NativeBackendInfo {
    let cpu_threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(1);

    NativeBackendInfo {
        runtime: "rust-tauri".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        cpu_threads,
        capabilities: vec![
            "dsp-parallel-wav".to_string(),
            "voicebank-sha256".to_string(),
            "cli-human-render".to_string(),
        ],
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(cli_renderer::CliRenderManager::new())
        .invoke_handler(tauri::generate_handler![
            get_native_backend_info,
            dsp_engine::render_vocal_dsp_native,
            dsp_engine::render_vocal_wav_to_file,
            voicebank_scanner::scan_voicebanks_native,
            cli_renderer::validate_cli_executable,
            cli_renderer::run_cli_vocal_render,
            cli_renderer::cancel_cli_vocal_render,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Prier application");
}
