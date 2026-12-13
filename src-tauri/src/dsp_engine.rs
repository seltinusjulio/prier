use serde::{Deserialize, Serialize};
use std::f64::consts::PI;
use std::fs;
use std::path::Path;
use std::thread;
use std::time::Instant;

const MAX_RENDER_DURATION_SEC: f64 = 600.0; // 10-minute safety cap per offline render
const MAX_SAMPLE_RATE: u32 = 96_000;
const MIN_SAMPLE_RATE: u32 = 8_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderNoteEvent {
    pub midi_pitch: f64,
    pub start_sec: f64,
    pub duration_sec: f64,
    pub vowel: String,
    pub secondary_vowel: Option<String>,
    pub onset_consonant: String,
    pub is_melisma: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderTrackPayload {
    pub track_id: String,
    pub volume: f64,
    pub brightness: f64,
    pub gender_shift: f64,
    pub vibrato_depth: f64,
    pub events: Vec<RenderNoteEvent>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DspRenderRequest {
    pub sample_rate: u32,
    pub duration_seconds: f64,
    pub tracks: Vec<RenderTrackPayload>,
    pub include_wav_base64: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DspRenderResponse {
    pub sample_rate: u32,
    pub duration_seconds: f64,
    pub voice_count: usize,
    pub event_count: usize,
    pub peak_amplitude: f64,
    pub peak_db: f64,
    pub rms_db: f64,
    pub clipped_samples: usize,
    pub non_finite_samples: usize,
    pub render_time_ms: u64,
    pub wav_byte_length: usize,
    pub waveform_peaks: Vec<f64>,
    pub wav_base64: Option<String>,
    pub saved_path: Option<String>,
}

#[derive(Debug, Clone, Copy)]
struct FormantTargets {
    f1: f64,
    f2: f64,
    f3: f64,
    q1: f64,
    q2: f64,
    q3: f64,
}

#[derive(Debug, Clone, Copy)]
struct BandpassCoeffs {
    b0: f64,
    b2: f64,
    a1: f64,
    a2: f64,
}

fn base_vowel_formants(vowel: &str) -> (f64, f64, f64) {
    match vowel {
        "a" => (730.0, 1180.0, 2640.0),
        "e" => (500.0, 1920.0, 2680.0),
        "i" => (310.0, 2350.0, 3050.0),
        "o" => (480.0, 860.0, 2520.0),
        "u" => (330.0, 740.0, 2420.0),
        "schwa" => (520.0, 1450.0, 2560.0),
        _ => (730.0, 1180.0, 2640.0),
    }
}

fn satb_formant_scale(part: &str) -> f64 {
    match part {
        "soprano" => 1.14,
        "alto" => 1.03,
        "tenor" => 0.94,
        "bass" => 0.85,
        _ => 1.0,
    }
}

fn get_vowel_formants(vowel: &str, part: &str, brightness: f64, gender_shift: f64) -> FormantTargets {
    let (bf1, bf2, bf3) = base_vowel_formants(vowel);
    let part_scale = satb_formant_scale(part);
    let shift_mult = 2.0_f64.powf(gender_shift.clamp(-1.0, 1.0) * 0.18);
    let bright_mult = 1.0 + brightness.clamp(-1.0, 1.0) * 0.14;
    let total_scale = part_scale * shift_mult;

    FormantTargets {
        f1: (bf1 * total_scale).clamp(220.0, 1200.0),
        f2: (bf2 * total_scale * bright_mult).clamp(600.0, 3400.0),
        f3: (bf3 * total_scale * bright_mult).clamp(1800.0, 4200.0),
        q1: 5.5,
        q2: 7.5,
        q3: 9.0,
    }
}

fn create_bandpass_coeffs(freq_hz: f64, q: f64, sample_rate: f64) -> BandpassCoeffs {
    let safe_freq = freq_hz.clamp(80.0, sample_rate * 0.44);
    let safe_q = q.max(0.7);
    let w0 = (2.0 * PI * safe_freq) / sample_rate;
    let cos_w0 = w0.cos();
    let sin_w0 = w0.sin();
    let alpha = sin_w0 / (2.0 * safe_q);
    let a0 = 1.0 + alpha;

    BandpassCoeffs {
        b0: alpha / a0,
        b2: -alpha / a0,
        a1: (-2.0 * cos_w0) / a0,
        a2: (1.0 - alpha) / a0,
    }
}

fn synthesize_event_into_buffer(
    buffer: &mut [f32],
    sample_rate: f64,
    ev: &RenderNoteEvent,
    part: &str,
    gain_scale: f64,
    brightness: f64,
    gender_shift: f64,
    vibrato_depth: f64,
) {
    if ev.duration_sec <= 0.0 || ev.midi_pitch <= 0.0 {
        return;
    }

    let start_sample = (ev.start_sec.max(0.0) * sample_rate).floor() as usize;
    let length_samples = ((ev.duration_sec * sample_rate).floor() as usize).max(1);
    let end_sample = buffer.len().min(start_sample.saturating_add(length_samples));
    if end_sample <= start_sample {
        return;
    }

    let base_freq = 440.0 * 2.0_f64.powf((ev.midi_pitch - 69.0) / 12.0);
    let start_formants = get_vowel_formants(&ev.vowel, part, brightness, gender_shift);
    let has_diphthong = ev.secondary_vowel.is_some();
    let end_formants = match &ev.secondary_vowel {
        Some(sec) => get_vowel_formants(sec, part, brightness, gender_shift),
        None => start_formants,
    };

    let f1_start = create_bandpass_coeffs(start_formants.f1, start_formants.q1, sample_rate);
    let f2_start = create_bandpass_coeffs(start_formants.f2, start_formants.q2, sample_rate);
    let f3_start = create_bandpass_coeffs(start_formants.f3, start_formants.q3, sample_rate);

    let f1_end = if has_diphthong {
        create_bandpass_coeffs(end_formants.f1, end_formants.q1, sample_rate)
    } else {
        f1_start
    };
    let f2_end = if has_diphthong {
        create_bandpass_coeffs(end_formants.f2, end_formants.q2, sample_rate)
    } else {
        f2_start
    };
    let f3_end = if has_diphthong {
        create_bandpass_coeffs(end_formants.f3, end_formants.q3, sample_rate)
    } else {
        f3_start
    };

    let mut x1 = 0.0_f64;
    let mut x2 = 0.0_f64;
    let mut y1a = 0.0_f64;
    let mut y2a = 0.0_f64;
    let mut y1b = 0.0_f64;
    let mut y2b = 0.0_f64;
    let mut y1c = 0.0_f64;
    let mut y2c = 0.0_f64;

    let mut phase1 = 0.0_f64;
    let mut phase2 = 0.17_f64;
    let mut noise_seed: u64 = (((ev.midi_pitch as u64)
        .wrapping_mul(7919)
        .wrapping_add(start_sample as u64))
        % 2_147_483_647)
        .max(1337);

    let base_attack: f64 = if ev.is_melisma {
        0.025
    } else if ev.onset_consonant == "plosive" {
        0.018
    } else {
        0.045
    };
    let attack_samples = ((base_attack.min(ev.duration_sec * 0.25) * sample_rate).floor() as usize).max(1);
    let release_samples = ((0.06_f64.min(ev.duration_sec * 0.22) * sample_rate).floor() as usize).max(1);

    let is_fricative = ev.onset_consonant == "fricative";
    let is_plosive = ev.onset_consonant == "plosive";
    let has_burst = !ev.is_melisma && (is_fricative || is_plosive);
    let burst_samples = if has_burst {
        ((if is_fricative { 0.045_f64 } else { 0.024_f64 }) * sample_rate).floor() as usize
    } else {
        0
    };

    let total_n = end_sample - start_sample;
    let vib_enabled = ev.duration_sec >= 0.35 && vibrato_depth > 0.02;

    for i in 0..total_n {
        let t_sec = (i as f64) / sample_rate;
        let progress = (i as f64) / (total_n as f64);

        let inst_freq = if vib_enabled {
            let vib_ramp = (t_sec / 0.18).min(1.0);
            let vib_mod = (2.0 * PI * 5.3 * t_sec).sin() * 0.011 * vibrato_depth * vib_ramp;
            base_freq * (1.0 + vib_mod)
        } else {
            base_freq
        };

        phase1 = (phase1 + inst_freq / sample_rate) % 1.0;
        phase2 = (phase2 + (inst_freq * 1.003) / sample_rate) % 1.0;

        let saw = phase1 * 2.0 - 1.0;
        let tri = 4.0 * (phase2 - 0.5).abs() - 1.0;
        let glottal = saw * 0.65 + tri * 0.35;

        let glide_alpha = if has_diphthong {
            ((progress - 0.45) / 0.43).clamp(0.0, 1.0)
        } else {
            0.0
        };

        let c1b0 = f1_start.b0 + (f1_end.b0 - f1_start.b0) * glide_alpha;
        let c1b2 = f1_start.b2 + (f1_end.b2 - f1_start.b2) * glide_alpha;
        let c1a1 = f1_start.a1 + (f1_end.a1 - f1_start.a1) * glide_alpha;
        let c1a2 = f1_start.a2 + (f1_end.a2 - f1_start.a2) * glide_alpha;

        let c2b0 = f2_start.b0 + (f2_end.b0 - f2_start.b0) * glide_alpha;
        let c2b2 = f2_start.b2 + (f2_end.b2 - f2_start.b2) * glide_alpha;
        let c2a1 = f2_start.a1 + (f2_end.a1 - f2_start.a1) * glide_alpha;
        let c2a2 = f2_start.a2 + (f2_end.a2 - f2_start.a2) * glide_alpha;

        let c3b0 = f3_start.b0 + (f3_end.b0 - f3_start.b0) * glide_alpha;
        let c3b2 = f3_start.b2 + (f3_end.b2 - f3_start.b2) * glide_alpha;
        let c3a1 = f3_start.a1 + (f3_end.a1 - f3_start.a1) * glide_alpha;
        let c3a2 = f3_start.a2 + (f3_end.a2 - f3_start.a2) * glide_alpha;

        let out1 = c1b0 * glottal + c1b2 * x2 - c1a1 * y1a - c1a2 * y2a;
        let out2 = c2b0 * glottal + c2b2 * x2 - c2a1 * y1b - c2a2 * y2b;
        let out3 = c3b0 * glottal + c3b2 * x2 - c3a1 * y1c - c3a2 * y2c;

        x2 = x1;
        x1 = glottal;
        y2a = y1a;
        y1a = out1;
        y2b = y1b;
        y1b = out2;
        y2c = y1c;
        y1c = out3;

        let env = if i < attack_samples {
            (i as f64) / (attack_samples as f64)
        } else if i > total_n.saturating_sub(release_samples) {
            ((total_n - i) as f64 / (release_samples as f64)).max(0.0)
        } else {
            1.0
        };

        let mut sample = (out1 * 1.15 + out2 * 0.72 + out3 * 0.34) * env;

        if i < burst_samples {
            noise_seed = (noise_seed.wrapping_mul(16_807)) % 2_147_483_647;
            let white = ((noise_seed as f64) / 2_147_483_647.0) * 2.0 - 1.0;
            let burst_env = 1.0 - (i as f64) / (burst_samples as f64);
            sample += white * burst_env * if is_fricative { 0.08 } else { 0.05 };
        }

        buffer[start_sample + i] += (sample * gain_scale) as f32;
    }
}

pub fn encode_mono_pcm_to_wav(samples: &[f32], sample_rate: u32) -> Vec<u8> {
    let num_channels: u16 = 1;
    let bits_per_sample: u16 = 16;
    let bytes_per_sample: u32 = (bits_per_sample / 8) as u32;
    let data_byte_length: u32 = (samples.len() as u32).saturating_mul(bytes_per_sample);

    let mut out = Vec::with_capacity(44 + data_byte_length as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&36u32.saturating_add(data_byte_length).to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM format
    out.extend_from_slice(&num_channels.to_le_bytes());
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&(sample_rate * (num_channels as u32) * bytes_per_sample).to_le_bytes());
    out.extend_from_slice(&((num_channels as u16) * (bytes_per_sample as u16)).to_le_bytes());
    out.extend_from_slice(&bits_per_sample.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_byte_length.to_le_bytes());

    for &s in samples {
        let clamped = if s.is_finite() { s.clamp(-1.0, 1.0) } else { 0.0 };
        let int16 = if clamped < 0.0 {
            (clamped * 32768.0).round() as i32
        } else {
            (clamped * 32767.0).round() as i32
        }
        .clamp(i16::MIN as i32, i16::MAX as i32) as i16;
        out.extend_from_slice(&int16.to_le_bytes());
    }

    out
}

pub fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);

    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
    }

    out
}

pub fn render_vocal_dsp_core(
    request: &DspRenderRequest,
    output_path: Option<&Path>,
) -> Result<DspRenderResponse, String> {
    let started = Instant::now();
    let sample_rate = request.sample_rate.clamp(MIN_SAMPLE_RATE, MAX_SAMPLE_RATE);

    if !request.duration_seconds.is_finite() || request.duration_seconds <= 0.0 {
        return Err("Durasi render tidak valid.".to_string());
    }
    let duration_sec = request.duration_seconds.clamp(0.25, MAX_RENDER_DURATION_SEC);

    let active_tracks: Vec<&RenderTrackPayload> = request
        .tracks
        .iter()
        .filter(|t| !t.events.is_empty())
        .collect();

    if active_tracks.is_empty() {
        return Err("Tidak ada event not bernada untuk dirender.".to_string());
    }

    let total_samples = ((duration_sec * sample_rate as f64).floor() as usize).max(1);
    let voice_count = active_tracks.len();
    let event_count: usize = active_tracks.iter().map(|t| t.events.len()).sum();
    let headroom_norm = 0.42 / (voice_count as f64).sqrt();
    let sr_f64 = sample_rate as f64;

    // Synthesize each SATB track concurrently across OS threads via std::thread::scope
    let track_buffers: Vec<Vec<f32>> = thread::scope(|scope| {
        let handles: Vec<_> = active_tracks
            .iter()
            .map(|track| {
                scope.spawn(move || {
                    let mut buf = vec![0.0_f32; total_samples];
                    let gain_scale = headroom_norm * track.volume.clamp(0.0, 1.5);
                    for ev in &track.events {
                        synthesize_event_into_buffer(
                            &mut buf,
                            sr_f64,
                            ev,
                            &track.track_id,
                            gain_scale,
                            track.brightness,
                            track.gender_shift,
                            track.vibrato_depth,
                        );
                    }
                    buf
                })
            })
            .collect();

        handles
            .into_iter()
            .map(|h| h.join().unwrap_or_else(|_| vec![0.0_f32; total_samples]))
            .collect()
    });

    // Mix all parallel track buffers deterministically into master mono buffer
    let mut mix_buffer = vec![0.0_f32; total_samples];
    for tbuf in &track_buffers {
        for (dst, &src) in mix_buffer.iter_mut().zip(tbuf.iter()) {
            *dst += src;
        }
    }

    // Acoustic stability diagnostics
    let mut non_finite_samples = 0usize;
    let mut clipped_samples = 0usize;
    let mut peak_amplitude = 0.0_f64;
    let mut sum_sq = 0.0_f64;

    for sample in &mut mix_buffer {
        let s = *sample as f64;
        if !s.is_finite() {
            non_finite_samples += 1;
            *sample = 0.0;
            continue;
        }
        let abs = s.abs();
        if abs > peak_amplitude {
            peak_amplitude = abs;
        }
        if abs >= 0.995 {
            clipped_samples += 1;
        }
        sum_sq += s * s;
    }

    let rms = (sum_sq / (mix_buffer.len() as f64)).sqrt();
    let peak_db = if peak_amplitude > 1e-6 {
        20.0 * peak_amplitude.log10()
    } else {
        -96.0
    };
    let rms_db = if rms > 1e-6 { 20.0 * rms.log10() } else { -96.0 };

    // 40-bar normalized waveform preview
    let bar_count = 40usize;
    let stride = (mix_buffer.len() / bar_count).max(1);
    let mut waveform_peaks = Vec::with_capacity(bar_count);
    for b in 0..bar_count {
        let start = b * stride;
        let end = mix_buffer.len().min(start + stride);
        let mut bar_peak = 0.0_f64;
        for &s in &mix_buffer[start..end] {
            let a = (s as f64).abs();
            if a > bar_peak {
                bar_peak = a;
            }
        }
        let norm = if peak_amplitude > 1e-5 {
            (bar_peak / peak_amplitude).min(1.0)
        } else {
            0.0
        };
        waveform_peaks.push(norm);
    }

    let wav_bytes = encode_mono_pcm_to_wav(&mix_buffer, sample_rate);
    let wav_byte_length = wav_bytes.len();

    let saved_path = if let Some(dest) = output_path {
        let ext_ok = dest
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("wav"))
            .unwrap_or(false);
        if !ext_ok {
            return Err("Berkas keluaran harus berekstensi .wav.".to_string());
        }
        fs::write(dest, &wav_bytes)
            .map_err(|e| format!("Gagal menulis berkas WAV ke disk: {}", e))?;
        Some(dest.to_string_lossy().to_string())
    } else {
        None
    };

    let wav_base64 = if request.include_wav_base64 {
        Some(encode_base64(&wav_bytes))
    } else {
        None
    };

    let render_time_ms = started.elapsed().as_millis().max(1) as u64;

    Ok(DspRenderResponse {
        sample_rate,
        duration_seconds: duration_sec,
        voice_count,
        event_count,
        peak_amplitude,
        peak_db,
        rms_db,
        clipped_samples,
        non_finite_samples,
        render_time_ms,
        wav_byte_length,
        waveform_peaks,
        wav_base64,
        saved_path,
    })
}

#[tauri::command]
pub async fn render_vocal_dsp_native(
    request: DspRenderRequest,
) -> Result<DspRenderResponse, String> {
    tauri::async_runtime::spawn_blocking(move || render_vocal_dsp_core(&request, None))
        .await
        .map_err(|e| format!("Gagal menjalankan thread DSP Rust: {}", e))?
}

#[tauri::command]
pub async fn render_vocal_wav_to_file(
    request: DspRenderRequest,
    output_path: String,
) -> Result<DspRenderResponse, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dest = Path::new(&output_path);
        render_vocal_dsp_core(&request, Some(dest))
    })
    .await
    .map_err(|e| format!("Gagal menjalankan thread render WAV Rust: {}", e))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_valid_riff_wav_header() {
        let samples = vec![0.0_f32, 0.5, -0.5, 1.0, -1.0];
        let wav = encode_mono_pcm_to_wav(&samples, 44_100);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(&wav[8..12], b"WAVE");
        assert_eq!(&wav[12..16], b"fmt ");
        assert_eq!(&wav[36..40], b"data");
        assert_eq!(wav.len(), 44 + samples.len() * 2);
    }

    #[test]
    fn encodes_base64_correctly() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
        assert_eq!(encode_base64(b"HarmoniNot"), "SGFybW9uaU5vdA==");
    }

    #[test]
    fn renders_satb_chorus_stably_without_nan_or_clipping() {
        let req = DspRenderRequest {
            sample_rate: 22_050,
            duration_seconds: 1.5,
            include_wav_base64: true,
            tracks: vec![
                RenderTrackPayload {
                    track_id: "soprano".into(),
                    volume: 0.85,
                    brightness: 0.1,
                    gender_shift: 0.0,
                    vibrato_depth: 0.35,
                    events: vec![RenderNoteEvent {
                        midi_pitch: 72.0,
                        start_sec: 0.0,
                        duration_sec: 1.0,
                        vowel: "a".into(),
                        secondary_vowel: Some("i".into()),
                        onset_consonant: "fricative".into(),
                        is_melisma: false,
                    }],
                },
                RenderTrackPayload {
                    track_id: "bass".into(),
                    volume: 0.85,
                    brightness: -0.1,
                    gender_shift: 0.0,
                    vibrato_depth: 0.25,
                    events: vec![RenderNoteEvent {
                        midi_pitch: 48.0,
                        start_sec: 0.0,
                        duration_sec: 1.0,
                        vowel: "o".into(),
                        secondary_vowel: None,
                        onset_consonant: "plosive".into(),
                        is_melisma: false,
                    }],
                },
            ],
        };

        let res = render_vocal_dsp_core(&req, None).expect("render should succeed");
        assert_eq!(res.voice_count, 2);
        assert_eq!(res.event_count, 2);
        assert_eq!(res.non_finite_samples, 0);
        assert_eq!(res.clipped_samples, 0);
        assert!(res.peak_amplitude > 0.01);
        assert_eq!(res.waveform_peaks.len(), 40);
        assert!(res.wav_base64.is_some());
    }
}
