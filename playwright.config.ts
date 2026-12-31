import { defineConfig } from '@playwright/test'

const port = Number(process.env.TEST_PORT ?? 4173)
export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://127.0.0.1:' + port },
  webServer: {
    command: 'pnpm --filter @guitar/web preview --host 127.0.0.1 --port ' + port + ' --strictPort',
    url: 'http://127.0.0.1:' + port,
  },
})
