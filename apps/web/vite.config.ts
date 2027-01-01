import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import {fileURLToPath} from 'node:url'

export default defineConfig({
  base: './',
  plugins: [vue()],
  resolve:{alias:{
    '@guitar/core':fileURLToPath(new URL('../../packages/core/src/index.ts',import.meta.url)),
    '@guitar/gp-adapter':fileURLToPath(new URL('../../packages/gp-adapter/src/index.ts',import.meta.url))
  }}
})
