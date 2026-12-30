// Publishes the app's update next to the website: dist/app/web-<build>.zip (the game's web files)
// and dist/app/version.json (which build that is, and which app shell it needs).
// Run after `npm run build` with the same BUILD_ID the build used (the deploy workflow does this).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

const build = process.env.BUILD_ID;
if (!build) throw new Error('Set BUILD_ID to the stamp the build was made with.');
const native = Number(/versionCode\s+(\d+)/.exec(readFileSync('android/app/build.gradle', 'utf8'))?.[1] ?? 1);
const repo = process.env.GITHUB_REPOSITORY ?? 'JacobKjaerulffFurberg/unicorn-farm';

const zip = `web-${build}.zip`;
rmSync('dist/app', { recursive: true, force: true });
rmSync(zip, { force: true });
// Zipped outside dist first, so the update never contains itself.
execFileSync('zip', ['-qr', `../${zip}`, '.'], { cwd: 'dist', stdio: 'inherit' });
mkdirSync('dist/app', { recursive: true });
renameSync(zip, `dist/app/${zip}`);
// The updater only installs a zip whose SHA-256 matches this (lowercase hex).
const checksum = createHash('sha256').update(readFileSync(`dist/app/${zip}`)).digest('hex');
const apk = `https://github.com/${repo}/releases/download/android-latest/unicorn-farm.apk`;
writeFileSync('dist/app/version.json', JSON.stringify({ version: Number(build), url: zip, checksum, native, apk }, null, 2) + '\n');
console.log(`dist/app/version.json: build ${build}, needs app shell ${native}`);
