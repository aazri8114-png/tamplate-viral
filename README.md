# Template Preset

## Tes di Termux (localhost)
    pkg install nodejs
    cd template-preset
    OWNER_USER=usernamemu OWNER_PASS=passwordmu node server/server.js
Buka http://localhost:3000 lalu login owner. Jangan taruh password owner di file/repo.

## Build APK lewat GitHub
1. Buat repo GitHub (PRIVATE), push semua isi folder ini.
2. Tab Actions > Build APK > tunggu selesai > unduh artifact TemplatePreset-apk.
3. Sebelum push, isi `www/config.js` -> API dengan alamat server publik (https). APK tidak bisa memakai server Termux orang lain.

## Login Google (opsional, perlu setup)
- Google Cloud Console: buat OAuth Client ID tipe Web dan tipe Android (package com.azri.templatepreset + SHA-1 keystore).
- Isi Web Client ID di `capacitor.config.json` (serverClientId) dan jalankan server dengan `GOOGLE_CLIENT_ID=<web client id>`.
- Tanpa ini, login key dan owner tetap jalan.

## Sinkron otomatis
Butuh yt-dlp di server: `pkg install python && pip install yt-dlp`. Atur interval dengan `SYNC_HOURS` (default 6, 0 = mati).
