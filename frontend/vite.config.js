import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/devpulse-ai-reviewer/',
  plugins: [react()],
});
