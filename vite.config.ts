import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const certDir = path.join(__dirname, 'certs');

export default defineConfig({
    server: {
        https: {
            key: fs.readFileSync(path.join(certDir, 'localhost.key')),
            cert: fs.readFileSync(path.join(certDir, 'localhost.crt')),
        },
        host: true,
        port: 5173,
    },
});
