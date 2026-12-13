// Stands in for npm in tests: records its arguments and writes the marker a real install leaves.
// FAKE_NPM_EXIT_CODE makes it fail like a dropped connection.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const exitCode = Number(process.env.FAKE_NPM_EXIT_CODE ?? '0');
if (exitCode !== 0) {
  console.error('npm error network request failed (fake)');
  process.exit(exitCode);
}
const modules = path.join(process.cwd(), 'node_modules');
mkdirSync(modules, { recursive: true });
writeFileSync(path.join(modules, '.package-lock.json'), '{}\n');
writeFileSync(path.join(modules, '.fake-npm-args.json'), JSON.stringify(process.argv.slice(2)));
