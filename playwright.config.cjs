const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:8099', channel: 'msedge', headless: true },
  webServer: { command: 'node server.js', env: { PORT: '8099' }, url: 'http://127.0.0.1:8099', reuseExistingServer: false }
});
