'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { root, writeGenerated } = require('./lib/generated.cjs');
const source = fs.readFileSync(path.join(root, 'src/regiongrid.js'), 'utf8');
const start = source.indexOf("  'use strict';");
const end = source.lastIndexOf('  return RegionGrid;');
if (start < 0 || end < start) throw new Error('RegionGrid wrapper boundaries not found.');
const header = source.slice(0, source.indexOf('\n'));
const notice = '/* Generated from src/regiongrid.js. Run npm run build. */\n';

writeGenerated('regiongrid.js', header + '\n' + notice + source.slice(source.indexOf('\n') + 1));
writeGenerated('regiongrid.mjs', header + '\n' + notice + source.slice(start, end) + '\nexport { RegionGrid };\nexport default RegionGrid;\n');
console.log('Browser/CommonJS and ES Modules builds are ready.');
