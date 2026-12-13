# Changelog

Seluruh perubahan penting pada **HarmoniNot** dicatat pada berkas ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/) dan penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Ditambahkan
- **export**: Add vector PDF export and binary file bridge support (`a27ecb0`, 2026-12-12)

## [1.0.1] - 2026-12-11

### Ditambahkan
- Dukungan rilis portabel Windows offline murni berbasis Tauri v2 (`HarmoniNot.exe` tanpa installer).
- Bundel lokal seluruh 7 jenis huruf tipografi partitur (`@fontsource/*`) sehingga aplikasi berjalan 100% tanpa koneksi internet.
- Jembatan berkas ganda (*Web + Tauri*) yang otomatis memakai dialog *Open/Save* asli Windows saat dijalankan secara portabel.
- Workflow GitHub Actions untuk CI kualitas kode dan rilis otomatis paket portabel Windows (`.zip` + `SHA256SUMS.txt`).
- Sistem otomatisasi changelog dan sinkronisasi versi lintas `package.json`, `tauri.conf.json`, dan `Cargo.toml`.

### Diubah
- **dsp**: Explicitly type float literals in attack calculation (`62c13f2`, 2026-12-11)

## [1.0.0] - 2026-11-28

### Ditambahkan
- **Smart Layout Engine** untuk mengoptimalkan jarak antar-not, lirik, akor, dan garis birama secara otomatis di seluruh preset tipografi.
- **4 Partitur Paduan Suara SATB Autentik**: *Indonesia Raya*, *Bagimu Negeri*, *Ibu Kita Kartini*, dan *Ode to Joy*.
- **Mode Lipat Panel Atas (`F`)** lengkap dengan bilah kendali pemutaran ringkas dan penyeragaman seluruh tombol lipat/buka (`PanelToggleButton`).
- **Sistem Stabilitas & Pengujian**: analisis statis Oxlint + pemeriksaan tipe TypeScript, `ErrorBoundary` pemulihan lembar kerja, validator & sanitasi berkas impor `.notangka`/MusicXML, serta 88+ pengujian unit, integrasi, dan *property-based fuzzing* (`fast-check`) dengan cakupan >90%.

### Diperbaiki
- Memperbaiki tombol *Pause* dan *Stop* agar memutus suara Web Audio secara seketika melalui `playbackMasterGain` dan pelacakan osilator aktif.
- Memperbaiki galat `RangeError` pada `exponentialRampToValueAtTime` saat volume jalur suara diatur ke `0`.
- Mengganti seluruh dialog `window.alert` pemblokir dengan notifikasi *toast* dan umpan balik *inline*.
- Memperbaiki pelanggaran aturan React Hooks pada modal serta menjadikan riwayat Undo/Redo atomik menggunakan `useReducer`.

### Diubah
- Remove legacy peer dependency flags and update dependencies (`9a71c28`, 2026-12-11)
- **deps**: Add legacy-peer-deps and cleanup eslint packages (`a684f0b`, 2026-12-11)
- **ci**: Upgrade GitHub Actions workflows and update file import tests (`4f86d0a`, 2026-12-11)
- Setup CI/CD pipelines and repository config (`1e14438`, 2026-12-05)
- Initial commit (`aadbe3d`, 2026-12-05)
