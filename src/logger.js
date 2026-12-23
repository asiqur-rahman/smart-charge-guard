const fs = require('fs');
const path = require('path');
const config = require('./config');

const FILE = path.join(config.DIR, 'app.log');
const MAX_BYTES = 1024 * 1024; // keep app.log under ~1 MB, plus one older file

function rotateIfLarge() {
  try {
    if (fs.statSync(FILE).size > MAX_BYTES) fs.renameSync(FILE, FILE + '.1');
  } catch {}
}

let writes = 0;

// Logging must never take the app down, so every failure here is swallowed.
function log(msg) {
  const line = `${new Date().toISOString()} ${msg}`;
  console.log(line);
  try {
    fs.mkdirSync(config.DIR, { recursive: true });
    if (writes++ % 200 === 0) rotateIfLarge();
    fs.appendFileSync(FILE, line + '\n');
  } catch {}
}

module.exports = { log, FILE };
