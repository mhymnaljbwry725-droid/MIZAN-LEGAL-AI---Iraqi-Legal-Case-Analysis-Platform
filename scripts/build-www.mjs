// ينسخ ملفات الموقع إلى مجلد www ليغلّفها Capacitor داخل تطبيق أندرويد.
import { cpSync, rmSync, mkdirSync } from 'node:fs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www', { recursive: true });
for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'icon.svg']) cpSync(f, `www/${f}`);
cpSync('src', 'www/src', { recursive: true });
console.log('www ready');
