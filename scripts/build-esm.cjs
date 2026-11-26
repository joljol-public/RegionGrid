'use strict';
// Keep the browser/CommonJS implementation as the single maintained source.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'regiongrid.js'), 'utf8');
const start = source.indexOf("  'use strict';");
const end = source.lastIndexOf('  return RegionGrid;');
if (start < 0 || end < start) throw new Error('RegionGrid wrapper boundaries not found.');
fs.writeFileSync(path.join(root, 'regiongrid.mjs'), source.slice(0, source.indexOf('\n')) + '\n' + source.slice(start, end) + '\nexport { RegionGrid };\nexport default RegionGrid;\n');
console.log('regiongrid.mjs generated from regiongrid.js');
