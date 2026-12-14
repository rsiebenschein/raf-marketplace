// Stands in for npm in tests: records its arguments and writes the marker a real install leaves.
// FAKE_NPM_EXIT_CODE makes it fail like a dropped connection.
// `npm run <script>` writes a small built website to dist/ (a 600 KB picture without alt text, so the
// image audit has something to say); FAKE_NPM_BUILD_ERROR makes the build fail with that output.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const exitCode = Number(process.env.FAKE_NPM_EXIT_CODE ?? '0');
if (exitCode !== 0) {
  console.error('npm error network request failed (fake)');
  process.exit(exitCode);
}
if (args[0] === 'run') {
  fakeBuild();
} else {
  fakeInstall();
}

function fakeInstall() {
  const modules = path.join(process.cwd(), 'node_modules');
  mkdirSync(modules, { recursive: true });
  writeFileSync(path.join(modules, '.package-lock.json'), '{}\n');
  writeFileSync(path.join(modules, '.fake-npm-args.json'), JSON.stringify(args));
}

function fakeBuild() {
  if (process.env.FAKE_NPM_BUILD_ERROR) {
    process.stdout.write('> astro build\n');
    console.error(process.env.FAKE_NPM_BUILD_ERROR);
    process.exit(1);
  }
  const dist = path.join(process.cwd(), 'dist');
  mkdirSync(path.join(dist, 'about'), { recursive: true });
  mkdirSync(path.join(dist, 'images', 'home'), { recursive: true });
  writeFileSync(path.join(dist, 'index.html'), '<html><body><h1>Home</h1><img src="/images/home/big.webp" alt=""></body></html>\n');
  writeFileSync(path.join(dist, 'about', 'index.html'), '<html><body><img src="/images/home/big.webp" alt="The studio"></body></html>\n');
  writeFileSync(path.join(dist, 'images', 'home', 'big.webp'), Buffer.alloc(600 * 1024));
}
