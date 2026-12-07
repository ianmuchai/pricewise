const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
for (const file of ['index.html', 'css/styles.css', 'js/app.js']) {
  const target = path.join(root, 'public', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, file), target);
}
console.log('Built public assets (HTML, CSS and JavaScript only).');
