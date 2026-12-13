use crate::dsp_engine::encode_base64;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};

const MAX_OUTPUT_WAV_BYTES: u64 = 50 * 1024 * 1024; // 50 MB safety limit
const MAX_CLI_RENDER_TIMEOUT_SECS: u64 = 600; // 10 minutes max

const FORBIDDEN_SHELL_BINARIES: &[&str] = &[
    "cmd",
    "cmd.exe",
    "powershell",
    "powershell.exe",
    "pwsh",
    "pwsh.exe",
    "sh",
    "bash",
    "zsh",
    "fish",
    "dash",
    "wsl",
    "wsl.exe",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum CliEngineKind {
    Openutau,
    Diffsinger,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliExecutableCheck {
    pub valid: bool,
    pub canonical_path: Option<String>,
    pub detected_name: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliRenderRequest {
    pub engine: CliEngineKind,
    pub executable_path: String,
    pub voicebank_path: Option<String>,
    pub project_file_name: String,
    pub project_content: String,
    pub output_file_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliRenderProgressEvent {
    pub stage: String, // "preparing" | "rendering" | "loading-audio" | "completed" | "cancelled" | "error"
    pub progress_percent: u8,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliRenderResult {
    pub wav_base64: String,
    pub file_name: String,
    pub wav_byte_length: usize,
    pub render_time_ms: u64,
}

pub struct CliRenderManager {
    cancel_flag: Arc<AtomicBool>,
    running_lock: Arc<Mutex<bool>>,
}

impl CliRenderManager {
    pub fn new() -> Self {
        Self {
            cancel_flag: Arc::new(AtomicBool::new(false)),
            running_lock: Arc::new(Mutex::new(false)),
        }
    }

    pub fn request_cancel(&self) -> bool {
        let was_running = self
            .running_lock
            .lock()
            .map(|guard| *guard)
            .unwrap_or(false);
        self.cancel_flag.store(true, Ordering::SeqCst);
        was_running
    }
}

pub fn sanitize_file_name(raw: &str, expected_ext: &str) -> String {
    let stem: String = raw
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = stem.trim_matches('_');
    let safe_stem = if trimmed.is_empty() { "partitur" } else { trimmed };
    let clean_ext = expected_ext.trim_start_matches('.');
    if safe_stem
        .to_ascii_lowercase()
        .ends_with(&format!(".{}", clean_ext.to_ascii_lowercase()))
    {
        safe_stem.to_string()
    } else {
        format!("{}.{}", safe_stem, clean_ext)
    }
}

pub fn validate_cli_executable_core(raw_path: &str) -> CliExecutableCheck {
    let trimmed = raw_path.trim();
    if trimmed.is_empty() {
        return CliExecutableCheck {
            valid: false,
            canonical_path: None,
            detected_name: None,
            message: "Lokasi berkas eksekusi CLI belum dipilih.".to_string(),
        };
    }

    let path = Path::new(trimmed);
    let Ok(canonical) = fs::canonicalize(path) else {
        return CliExecutableCheck {
            valid: false,
            canonical_path: None,
            detected_name: None,
            message: "Berkas eksekusi tidak ditemukan pada lokasi tersebut.".to_string(),
        };
    };

    let Ok(meta) = fs::metadata(&canonical) else {
        return CliExecutableCheck {
            valid: false,
            canonical_path: None,
            detected_name: None,
            message: "Tidak dapat membaca metadata berkas eksekusi.".to_string(),
        };
    };

    if !meta.is_file() {
        return CliExecutableCheck {
            valid: false,
            canonical_path: None,
            detected_name: None,
            message: "Jalur harus menunjuk ke berkas eksekusi, bukan folder.".to_string(),
        };
    }

    let file_name = canonical
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let lower_name = file_name.to_ascii_lowercase();

    if FORBIDDEN_SHELL_BINARIES.contains(&lower_name.as_str()) {
        return CliExecutableCheck {
            valid: false,
            canonical_path: None,
            detected_name: Some(file_name),
            message: "Interpreter shell tidak diizinkan. Pilih berkas eksekusi OpenUTAU atau DiffSinger secara langsung.".to_string(),
        };
    }

    CliExecutableCheck {
        valid: true,
        canonical_path: Some(canonical.to_string_lossy().to_string()),
        detected_name: Some(file_name),
        message: "Berkas eksekusi lokal terverifikasi dan siap digunakan.".to_string(),
    }
}

pub fn build_cli_arguments(
    engine: &CliEngineKind,
    project_path: &Path,
    output_wav_path: &Path,
    voicebank_path: Option<&Path>,
) -> Vec<String> {
    let mut args = Vec::new();
    match engine {
        CliEngineKind::Openutau => {
            // OpenUTAU headless render flags: render <project.ustx> --output <out.wav>
            args.push("render".to_string());
            args.push(project_path.to_string_lossy().to_string());
            args.push("--output".to_string());
            args.push(output_wav_path.to_string_lossy().to_string());
            if let Some(vb) = voicebank_path {
                args.push("--singer".to_string());
                args.push(vb.to_string_lossy().to_string());
            }
        }
        CliEngineKind::Diffsinger => {
            // DiffSinger CLI flags: --input <score.ds> --output <out.wav> [--voicebank <dir>]
            args.push("--input".to_string());
            args.push(project_path.to_string_lossy().to_string());
            args.push("--output".to_string());
            args.push(output_wav_path.to_string_lossy().to_string());
            if let Some(vb) = voicebank_path {
                args.push("--voicebank".to_string());
                args.push(vb.to_string_lossy().to_string());
            }
        }
    }
    args
}

fn create_confined_job_dir() -> Result<PathBuf, String> {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let base = std::env::temp_dir().join("harmoninot_cli_jobs");
    fs::create_dir_all(&base)
        .map_err(|e| format!("Gagal menyiapkan direktori kerja sementara: {}", e))?;
    let job_dir = base.join(format!("job_{}_{}", std::process::id(), ts));
    fs::create_dir_all(&job_dir)
        .map_err(|e| format!("Gagal membuat folder kerja sementara: {}", e))?;
    fs::canonicalize(&job_dir)
        .map_err(|e| format!("Gagal memverifikasi jalur folder kerja sementara: {}", e))
}

fn emit_progress(app: &AppHandle, stage: &str, progress_percent: u8, message: &str) {
    let _ = app.emit(
        "vocal-render-progress",
        CliRenderProgressEvent {
            stage: stage.to_string(),
            progress_percent,
            message: message.to_string(),
        },
    );
}

#[tauri::command]
pub async fn validate_cli_executable(executable_path: String) -> Result<CliExecutableCheck, String> {
    tauri::async_runtime::spawn_blocking(move || validate_cli_executable_core(&executable_path))
        .await
        .map_err(|e| format!("Gagal memvalidasi berkas eksekusi: {}", e))
}

#[tauri::command]
pub async fn cancel_cli_vocal_render(
    state: State<'_, CliRenderManager>,
) -> Result<bool, String> {
    Ok(state.request_cancel())
}

#[tauri::command]
pub async fn run_cli_vocal_render(
    app: AppHandle,
    state: State<'_, CliRenderManager>,
    request: CliRenderRequest,
) -> Result<CliRenderResult, String> {
    // Prevent concurrent CLI renders on the same workspace
    {
        let mut running = state
            .running_lock
            .lock()
            .map_err(|_| "Gagal mengunci status render CLI.".to_string())?;
        if *running {
            return Err("Proses render suara manusia masih berjalan. Tunggu selesai atau batalkan terlebih dahulu.".to_string());
        }
        *running = true;
    }

    state.cancel_flag.store(false, Ordering::SeqCst);
    let cancel_flag = Arc::clone(&state.cancel_flag);
    let running_lock = Arc::clone(&state.running_lock);

    let result = tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        emit_progress(&app, "preparing", 10, "Memvalidasi mesin CLI dan menyiapkan proyek...");

        let check = validate_cli_executable_core(&request.executable_path);
        if !check.valid {
            emit_progress(&app, "error", 0, &check.message);
            return Err(check.message);
        }
        let exe_path = PathBuf::from(check.canonical_path.unwrap_or_default());

        let validated_voicebank = if let Some(ref vb_raw) = request.voicebank_path {
            let trimmed = vb_raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                let vb_canon = fs::canonicalize(trimmed).map_err(|_| {
                    "Folder paket suara yang dipilih tidak ditemukan di komputer.".to_string()
                })?;
                if !vb_canon.is_dir() {
                    return Err("Jalur paket suara harus berupa folder.".to_string());
                }
                Some(vb_canon)
            }
        } else {
            None
        };

        let job_dir = create_confined_job_dir()?;
        let ext = match request.engine {
            CliEngineKind::Openutau => "ustx",
            CliEngineKind::Diffsinger => "ds",
        };
        let safe_project_name = sanitize_file_name(&request.project_file_name, ext);
        let safe_output_name = sanitize_file_name(&request.output_file_name, "wav");

        let project_path = job_dir.join(&safe_project_name);
        let output_wav_path = job_dir.join(&safe_output_name);

        let write_res = fs::write(&project_path, request.project_content.as_bytes());
        if let Err(err) = write_res {
            let _ = fs::remove_dir_all(&job_dir);
            return Err(format!("Gagal menulis berkas proyek sementara: {}", err));
        }

        let args = build_cli_arguments(
            &request.engine,
            &project_path,
            &output_wav_path,
            validated_voicebank.as_deref(),
        );

        emit_progress(
            &app,
            "rendering",
            25,
            "Menjalankan mesin suara manusia lokal secara offline...",
        );

        // Execute binary directly without any shell interpolation (prevents command injection)
        let mut child = match Command::new(&exe_path)
            .args(&args)
            .current_dir(&job_dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
        {
            Ok(c) => c,
            Err(err) => {
                let _ = fs::remove_dir_all(&job_dir);
                let msg = format!("Gagal memulai proses CLI lokal: {}", err);
                emit_progress(&app, "error", 0, &msg);
                return Err(msg);
            }
        };

        let mut progress_tick: u8 = 25;
        let exit_status = loop {
            if cancel_flag.load(Ordering::SeqCst) {
                let _ = child.kill();
                let _ = child.wait();
                let _ = fs::remove_dir_all(&job_dir);
                emit_progress(&app, "cancelled", 0, "Render suara manusia dibatalkan.");
                return Err("Render suara manusia dibatalkan oleh pengguna.".to_string());
            }

            if started.elapsed().as_secs() >= MAX_CLI_RENDER_TIMEOUT_SECS {
                let _ = child.kill();
                let _ = child.wait();
                let _ = fs::remove_dir_all(&job_dir);
                let msg = "Render CLI melebihi batas waktu 10 menit dan dihentikan otomatis.";
                emit_progress(&app, "error", 0, msg);
                return Err(msg.to_string());
            }

            match child.try_wait() {
                Ok(Some(status)) => break status,
                Ok(None) => {
                    if progress_tick < 85 {
                        progress_tick = progress_tick.saturating_add(3).min(85);
                        emit_progress(
                            &app,
                            "rendering",
                            progress_tick,
                            "Merender vokal suara manusia secara offline...",
                        );
                    }
                    std::thread::sleep(Duration::from_millis(200));
                }
                Err(err) => {
                    let _ = child.kill();
                    let _ = fs::remove_dir_all(&job_dir);
                    let msg = format!("Gangguan saat memantau proses CLI: {}", err);
                    emit_progress(&app, "error", 0, &msg);
                    return Err(msg);
                }
            }
        };

        if !exit_status.success() {
            let mut stderr_snippet = String::new();
            if let Some(mut err_pipe) = child.stderr.take() {
                use std::io::Read;
                let mut buf = [0u8; 2048];
                if let Ok(n) = err_pipe.read(&mut buf) {
                    stderr_snippet = String::from_utf8_lossy(&buf[..n]).trim().to_string();
                }
            }
            let _ = fs::remove_dir_all(&job_dir);
            let msg = if stderr_snippet.is_empty() {
                format!(
                    "Proses CLI berhenti dengan kode kesalahan ({}).",
                    exit_status.code().unwrap_or(-1)
                )
            } else {
                let short: String = stderr_snippet.chars().take(180).collect();
                format!("Proses CLI gagal: {}", short)
            };
            emit_progress(&app, "error", 0, &msg);
            return Err(msg);
        }

        emit_progress(
            &app,
            "loading-audio",
            92,
            "Memverifikasi dan memuat berkas audio .wav hasil render...",
        );

        let canonical_out = match fs::canonicalize(&output_wav_path) {
            Ok(p) if p.starts_with(&job_dir) => p,
            _ => {
                let _ = fs::remove_dir_all(&job_dir);
                let msg = "Mesin CLI selesai namun berkas keluaran .wav tidak ditemukan di folder kerja.";
                emit_progress(&app, "error", 0, msg);
                return Err(msg.to_string());
            }
        };

        let meta = fs::metadata(&canonical_out)
            .map_err(|e| format!("Gagal membaca ukuran berkas WAV: {}", e))?;
        if meta.len() == 0 || meta.len() > MAX_OUTPUT_WAV_BYTES {
            let _ = fs::remove_dir_all(&job_dir);
            let msg = "Ukuran berkas WAV hasil render tidak valid (kosong atau melebihi 50 MB).";
            emit_progress(&app, "error", 0, msg);
            return Err(msg.to_string());
        }

        let wav_bytes = fs::read(&canonical_out)
            .map_err(|e| format!("Gagal membaca berkas WAV hasil render: {}", e))?;
        let _ = fs::remove_dir_all(&job_dir);

        let wav_byte_length = wav_bytes.len();
        let wav_base64 = encode_base64(&wav_bytes);
        let render_time_ms = started.elapsed().as_millis().max(1) as u64;

        emit_progress(
            &app,
            "completed",
            100,
            "Audio suara manusia siap diputar sinkron dengan partitur.",
        );

        Ok(CliRenderResult {
            wav_base64,
            file_name: safe_output_name,
            wav_byte_length,
            render_time_ms,
        })
    })
    .await
    .map_err(|e| format!("Gagal menjalankan thread render CLI: {}", e));

    if let Ok(mut running) = running_lock.lock() {
        *running = false;
    }

    result?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_filenames_against_path_traversal() {
        assert_eq!(sanitize_file_name("../evil/song.ustx", "ustx"), "evil_song_ustx.ustx");
        assert_eq!(sanitize_file_name("Indonesia Raya", "wav"), "Indonesia_Raya.wav");
        assert_eq!(sanitize_file_name("   ", "ds"), "partitur.ds");
    }

    #[test]
    fn rejects_shell_interpreters() {
        let dir = std::env::temp_dir().join(format!("harmoninot_cli_test_{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let fake_shell = dir.join("bash");
        fs::write(&fake_shell, b"stub").unwrap();

        let check = validate_cli_executable_core(&fake_shell.to_string_lossy());
        assert!(!check.valid);
        assert!(check.message.contains("shell"));

        let fake_ou = dir.join("OpenUtau.Core");
        fs::write(&fake_ou, b"stub").unwrap();
        let ok_check = validate_cli_executable_core(&fake_ou.to_string_lossy());
        assert!(ok_check.valid);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn builds_safe_argument_vectors() {
        let proj = Path::new("/tmp/job/song.ustx");
        let out = Path::new("/tmp/job/song.wav");
        let vb = Path::new("/voicebanks/Soprano");

        let ou_args = build_cli_arguments(&CliEngineKind::Openutau, proj, out, Some(vb));
        assert_eq!(ou_args[0], "render");
        assert_eq!(ou_args[2], "--output");
        assert_eq!(ou_args[4], "--singer");

        let ds_args = build_cli_arguments(&CliEngineKind::Diffsinger, proj, out, Some(vb));
        assert_eq!(ds_args[0], "--input");
        assert_eq!(ds_args[2], "--output");
        assert_eq!(ds_args[4], "--voicebank");
    }
}
