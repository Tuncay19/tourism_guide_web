'use strict';
// Backend və frontend-i bir komanda ilə qaldırır:  npm start   (layihənin kökündə)
const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const procs = [];

function run(name, cwd, args, color) {
  const p = spawn(process.execPath, args, { cwd: path.join(root, cwd), stdio: ['ignore', 'pipe', 'pipe'] });
  const tag = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = stream => { let buf = ''; stream.on('data', d => { buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop(); lines.forEach(l => console.log(tag + l)); }); };
  pipe(p.stdout); pipe(p.stderr);
  p.on('exit', code => { console.log(`${tag}dayandı (kod ${code})`); stop(code || 0); });
  procs.push(p);
}

function stop(code) { procs.forEach(p => { try { p.kill(); } catch {} }); process.exit(code); }
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

run('backend', 'backend', ['--disable-warning=ExperimentalWarning', 'server.js'], 36);
run('frontend', 'frontend', ['serve.js'], 32);
