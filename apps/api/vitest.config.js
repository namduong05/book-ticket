import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env.test') });

export default defineConfig({
  test: {
    fileParallelism: false,
    globalSetup: ['./test/global-setup.js'],
    setupFiles: ['./test/setup.js'],
  },
});
