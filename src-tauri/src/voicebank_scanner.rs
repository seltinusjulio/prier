use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};

const MAX_SCAN_DEPTH: usize = 3;
const HASH_READ_CAP_BYTES: usize = 65_536; // Hash up to 64 KB per key asset for fast deterministic integrity fingerprint

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalVoicebankInfoNative {
    pub id: String,
    pub name: String,
    pub path: String,
    pub has_acoustic_model: bool,
    pub has_vocoder: bool,
    pub status: String, // "ready" | "missing-vocoder" | "incomplete"
    pub total_bytes: u64,
    pub file_count: usize,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoicebankScanResponse {
    pub root_folder: String,
    pub voicebanks: Vec<LocalVoicebankInfoNative>,
    pub scan_time_ms: u64,
}

/// Zero-dependency FIPS 180-4 SHA-256 implementation for offline voicebank integrity checks.
pub struct Sha256 {
    state: [u32; 8],
    bit_len: u64,
    buffer: [u8; 64],
    buffer_len: usize,
}

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

impl Sha256 {
    pub fn new() -> Self {
        Self {
            state: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
            ],
            bit_len: 0,
            buffer: [0u8; 64],
            buffer_len: 0,
        }
    }

    pub fn update(&mut self, mut data: &[u8]) {
        self.bit_len = self.bit_len.wrapping_add((data.len() as u64).wrapping_mul(8));

        if self.buffer_len > 0 {
            let need = 64 - self.buffer_len;
            if data.len() < need {
                self.buffer[self.buffer_len..self.buffer_len + data.len()].copy_from_slice(data);
                self.buffer_len += data.len();
                return;
            }
            self.buffer[self.buffer_len..64].copy_from_slice(&data[..need]);
            let block = self.buffer;
            self.compress(&block);
            self.buffer_len = 0;
            data = &data[need..];
        }

        while data.len() >= 64 {
            let mut block = [0u8; 64];
            block.copy_from_slice(&data[..64]);
            self.compress(&block);
            data = &data[64..];
        }

        if !data.is_empty() {
            self.buffer[..data.len()].copy_from_slice(data);
            self.buffer_len = data.len();
        }
    }

    pub fn finalize_hex(mut self) -> String {
        let total_bits = self.bit_len;
        self.buffer[self.buffer_len] = 0x80;
        self.buffer_len += 1;

        if self.buffer_len > 56 {
            for b in &mut self.buffer[self.buffer_len..64] {
                *b = 0;
            }
            let block = self.buffer;
            self.compress(&block);
            self.buffer = [0u8; 64];
            self.buffer_len = 0;
        } else {
            for b in &mut self.buffer[self.buffer_len..56] {
                *b = 0;
            }
        }

        self.buffer[56..64].copy_from_slice(&total_bits.to_be_bytes());
        let block = self.buffer;
        self.compress(&block);

        let mut hex = String::with_capacity(64);
        for word in self.state {
            use std::fmt::Write;
            let _ = write!(&mut hex, "{:08x}", word);
        }
        hex
    }

    fn compress(&mut self, block: &[u8; 64]) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            let j = i * 4;
            w[i] = u32::from_be_bytes([block[j], block[j + 1], block[j + 2], block[j + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = self.state;

        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(SHA256_K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        self.state[0] = self.state[0].wrapping_add(a);
        self.state[1] = self.state[1].wrapping_add(b);
        self.state[2] = self.state[2].wrapping_add(c);
        self.state[3] = self.state[3].wrapping_add(d);
        self.state[4] = self.state[4].wrapping_add(e);
        self.state[5] = self.state[5].wrapping_add(f);
        self.state[6] = self.state[6].wrapping_add(g);
        self.state[7] = self.state[7].wrapping_add(h);
    }
}

fn collect_files_confined(
    base_canonical: &Path,
    current: &Path,
    depth: usize,
    out: &mut Vec<(String, PathBuf, u64)>,
) {
    if depth > MAX_SCAN_DEPTH {
        return;
    }
    let Ok(entries) = fs::read_dir(current) else {
        return;
    };

    for entry in entries.flatten() {
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        // Skip symlinks to prevent directory escape / symlink loops
        if file_type.is_symlink() {
            continue;
        }
        let path = entry.path();
        if file_type.is_dir() {
            collect_files_confined(base_canonical, &path, depth + 1, out);
        } else if file_type.is_file() {
            let Ok(canonical) = fs::canonicalize(&path) else {
                continue;
            };
            if !canonical.starts_with(base_canonical) {
                continue;
            }
            let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
            let rel = canonical
                .strip_prefix(base_canonical)
                .map(|p| p.to_string_lossy().replace('\\', "/"))
                .unwrap_or_else(|_| entry.file_name().to_string_lossy().to_string());
            out.push((rel, canonical, size));
        }
    }
}

fn inspect_voicebank_dir(folder_name: &str, folder_path: &Path) -> Option<LocalVoicebankInfoNative> {
    let canonical = fs::canonicalize(folder_path).ok()?;
    let mut files = Vec::new();
    collect_files_confined(&canonical, &canonical, 0, &mut files);
    if files.is_empty() {
        return None;
    }

    files.sort_by(|a, b| a.0.cmp(&b.0));

    let mut has_onnx = false;
    let mut has_ds_config = false;
    let mut has_vocoder = false;
    let mut total_bytes: u64 = 0;

    let mut hasher = Sha256::new();
    let mut read_buf = vec![0u8; HASH_READ_CAP_BYTES];

    for (rel_path, abs_path, size) in &files {
        total_bytes = total_bytes.saturating_add(*size);
        let lower = rel_path.to_ascii_lowercase();
        let file_name = lower.rsplit('/').next().unwrap_or(&lower);

        if file_name.ends_with(".onnx") {
            has_onnx = true;
        }
        if matches!(
            file_name,
            "dsconfig.yaml" | "dsmain.yaml" | "character.yaml" | "character.txt"
        ) {
            has_ds_config = true;
        }
        if lower.contains("hifigan")
            || lower.contains("vocoder")
            || file_name == "dsvocoder"
            || file_name.ends_with("vocoder.onnx")
        {
            has_vocoder = true;
        }

        // Feed deterministic path + file size into SHA-256
        hasher.update(rel_path.as_bytes());
        hasher.update(&size.to_le_bytes());

        // Hash leading bytes of config/model files for tamper/corruption detection
        let is_key_file = file_name.ends_with(".yaml")
            || file_name.ends_with(".yml")
            || file_name.ends_with(".txt")
            || file_name.ends_with(".onnx")
            || file_name.ends_with(".json");
        if is_key_file {
            if let Ok(mut f) = File::open(abs_path) {
                if let Ok(n) = f.read(&mut read_buf) {
                    hasher.update(&read_buf[..n]);
                }
            }
        }
    }

    let has_acoustic_model = has_onnx || has_ds_config;
    if !has_acoustic_model {
        return None;
    }

    let status = if has_acoustic_model && has_vocoder {
        "ready"
    } else if has_acoustic_model {
        "missing-vocoder"
    } else {
        "incomplete"
    };

    let slug: String = folder_name
        .to_ascii_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    let path_str = canonical.to_string_lossy().to_string();

    Some(LocalVoicebankInfoNative {
        id: format!("{}_{}", slug, path_str.len()),
        name: folder_name.to_string(),
        path: path_str,
        has_acoustic_model,
        has_vocoder,
        status: status.to_string(),
        total_bytes,
        file_count: files.len(),
        sha256: hasher.finalize_hex(),
    })
}

pub fn scan_voicebanks_core(root_dir: &Path) -> Result<VoicebankScanResponse, String> {
    let started = std::time::Instant::now();
    let canonical_root = fs::canonicalize(root_dir)
        .map_err(|_| "Folder paket suara tidak ditemukan atau tidak dapat diakses.".to_string())?;
    if !canonical_root.is_dir() {
        return Err("Jalur yang dipilih bukan sebuah direktori.".to_string());
    }

    let mut voicebanks = Vec::new();
    let entries = fs::read_dir(&canonical_root)
        .map_err(|e| format!("Gagal membaca isi folder paket suara: {}", e))?;

    for entry in entries.flatten() {
        let Ok(ft) = entry.file_type() else {
            continue;
        };
        if ft.is_symlink() || !ft.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if let Some(info) = inspect_voicebank_dir(&name, &entry.path()) {
            voicebanks.push(info);
        }
    }

    // If no child voicebanks were found, check if the selected root folder itself is a voicebank
    if voicebanks.is_empty() {
        let root_name = canonical_root
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "Voicebank".to_string());
        if let Some(info) = inspect_voicebank_dir(&root_name, &canonical_root) {
            voicebanks.push(info);
        }
    }

    voicebanks.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    Ok(VoicebankScanResponse {
        root_folder: canonical_root.to_string_lossy().to_string(),
        voicebanks,
        scan_time_ms: started.elapsed().as_millis().max(1) as u64,
    })
}

#[tauri::command]
pub async fn scan_voicebanks_native(root_dir: String) -> Result<VoicebankScanResponse, String> {
    tauri::async_runtime::spawn_blocking(move || scan_voicebanks_core(Path::new(&root_dir)))
        .await
        .map_err(|e| format!("Gagal menjalankan pemindaian Rust: {}", e))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sha256_matches_nist_vectors() {
        let empty = Sha256::new().finalize_hex();
        assert_eq!(
            empty,
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );

        let mut h = Sha256::new();
        h.update(b"abc");
        assert_eq!(
            h.finalize_hex(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn scans_voicebanks_and_computes_deterministic_checksum() {
        let base = std::env::temp_dir().join(format!(
            "harmoninot_vb_test_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&base);
        let sop = base.join("Soprano_ID");
        let alt = base.join("Alto_ID");
        fs::create_dir_all(&sop).unwrap();
        fs::create_dir_all(&alt).unwrap();

        fs::write(sop.join("dsconfig.yaml"), b"sample_rate: 44100\n").unwrap();
        fs::write(sop.join("acoustic.onnx"), b"fake-onnx-bytes").unwrap();
        fs::write(sop.join("nsf_hifigan_vocoder.onnx"), b"fake-vocoder").unwrap();
        fs::write(alt.join("dsconfig.yaml"), b"sample_rate: 44100\n").unwrap();

        let result = scan_voicebanks_core(&base).expect("scan should succeed");
        assert_eq!(result.voicebanks.len(), 2);
        assert_eq!(result.voicebanks[0].name, "Alto_ID");
        assert_eq!(result.voicebanks[0].status, "missing-vocoder");
        assert_eq!(result.voicebanks[1].name, "Soprano_ID");
        assert_eq!(result.voicebanks[1].status, "ready");
        assert_eq!(result.voicebanks[1].sha256.len(), 64);
        assert!(result.voicebanks[1].total_bytes > 0);

        let _ = fs::remove_dir_all(&base);
    }
}
