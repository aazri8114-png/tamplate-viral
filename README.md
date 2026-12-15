# Template Preset (localhost)

Termux:
    pkg install nodejs
    unzip template-preset.zip && cd template-preset
    ADMIN_PASS=passwordmu node server.js

Buka http://localhost:3000  | Admin: http://localhost:3000/admin
(password default: admin). Data tersimpan di data.json, thumbnail di public/thumbs.
