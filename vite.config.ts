import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Viteの設定ファイル（ReactおよびTailwind CSS v4を有効化）
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
