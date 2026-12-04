'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');

// Check mode never writes files, so CI can detect stale committed artifacts.
function writeGenerated(relativePath, content) {
  const target = path.join(root, relativePath);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
      throw new Error(`${relativePath} is out of date. Run npm run build.`);
    }
  } else {
    fs.writeFileSync(target, content);
  }
}

module.exports = { root, writeGenerated };
