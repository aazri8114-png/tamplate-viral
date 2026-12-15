# Template Preset (web)

Jalankan (Termux atau server):
    OWNER_USER=usernamemu OWNER_PASS=passwordmu node server/server.js

- Galeri publik: http://localhost:3000  (tanpa login)
- Admin: http://localhost:3000/admin  (login owner)
- Sinkron otomatis butuh yt-dlp: `pkg install python && pip install yt-dlp`. Interval: `SYNC_HOURS` (default 6, 0 = mati).
- Data ada di server/data.json, thumbnail di server/thumbs.
