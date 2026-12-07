require('./build.cjs');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
fs.cpSync(path.join(root, 'public'), path.join(root, 'public-pages'), { recursive: true });
fs.copyFileSync(path.join(root, 'deployment/pages/worker.js'), path.join(root, 'public-pages/_worker.js'));
fs.writeFileSync(path.join(root, 'public-pages/404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found</title><h1>Page not found</h1><a href="/">Back to Pricewise</a></html>');
console.log('Built Cloudflare Pages site with private API service binding.');
