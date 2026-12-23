#!/usr/bin/env node
const { run } = require('../src/index');

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`smart-charge-guard: keep your laptop battery between two levels with a smart plug

Usage:
  smart-charge-guard             start and open the settings page in your browser
  smart-charge-guard --no-open   start without opening the browser

Everything else (plug address, battery levels, device key, start with Windows)
is done on the settings page.`);
  process.exit(0);
}

run({ open: !args.includes('--no-open') }).catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
