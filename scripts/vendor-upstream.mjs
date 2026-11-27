#!/usr/bin/env node
// Copies a pinned, clean Git checkout. No dependency installation, build, or
// upstream code execution is needed to reproduce the snapshot.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { digestFile, projectRoot, verifyUpstream } from './verify-upstream.mjs'

const repository = 'https://github.com/Ebony-Vinyl/dsh-our-free-model.git'
const pinnedCommit = 'b1142bd4cb46dadfb6f5729f5e21025eca19f094'
const json = value => `${JSON.stringify(value, null, 2)}\n`
const options = { commit: pinnedCommit }
for (let index = 2; index < process.argv.length; index++) {
  const flag = process.argv[index]
  if (flag === '--help') {
    console.log('Usage: node scripts/vendor-upstream.mjs --source <clean-checkout> [--commit <full-commit-SHA>]')
    process.exit(0)
  }
  if (!['--source', '--commit'].includes(flag) || !process.argv[index + 1]) throw new Error(`Unknown option or missing value: ${flag}`)
  options[flag.slice(2)] = process.argv[++index]
}
if (!options.source) throw new Error('--source <clean-checkout> is required')
if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(options.commit)) throw new Error('--commit must be a full Git commit SHA')
const source = path.resolve(options.source)
const git = args => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }).trimEnd()
if (git(['rev-parse', 'HEAD']) !== options.commit) throw new Error(`Source HEAD must be exactly ${options.commit}`)
if (git(['status', '--porcelain', '--untracked-files=no'])) throw new Error('Source has tracked changes; use a clean checkout')
const algorithm = git(['rev-parse', '--show-object-format'])
if (!['sha1', 'sha256'].includes(algorithm)) throw new Error(`Unsupported Git object format: ${algorithm}`)
const excluded = new Set(['.git', 'node_modules', 'dist'])
const records = git(['ls-tree', '-r', '-z', options.commit]).split('\0').filter(Boolean).map(record => {
  const match = /^(\d+) (\w+) ([a-f0-9]+)\t([\s\S]+)$/.exec(record)
  if (!match) throw new Error('Invalid git ls-tree output')
  return { mode: match[1], type: match[2], gitBlob: match[3], path: match[4] }
}).filter(entry => !entry.path.split('/').some(part => excluded.has(part))).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
const vendor = path.join(projectRoot, 'vendor')
fs.mkdirSync(vendor, { recursive: true })
const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-ofm-snapshot-'))
const manifest = { schema: 'pi-our-free-model/upstream-files/v1', commit: options.commit, gitObjectFormat: algorithm, files: [] }
try {
  for (const entry of records) {
    if (entry.type !== 'blob' || !['100644', '100755'].includes(entry.mode) ||
        entry.path.split('/').some(part => part === '.' || part === '..' || !part) || entry.path.includes('\\')) {
      throw new Error(`Unsupported upstream entry: ${entry.path}`)
    }
    const input = path.join(source, entry.path)
    const stat = fs.lstatSync(input)
    if (!stat.isFile()) throw new Error(`Not a regular file: ${entry.path}`)
    if (stat.size >= 100 * 1024 * 1024) throw new Error(`File exceeds GitHub's 100 MiB limit: ${entry.path}`)
    const output = path.join(staging, entry.path)
    fs.mkdirSync(path.dirname(output), { recursive: true })
    fs.copyFileSync(input, output)
    fs.chmodSync(output, entry.mode === '100755' ? 0o755 : 0o644)
    const hash = await digestFile(output, { gitAlgorithm: algorithm, size: stat.size })
    if (hash.gitBlob !== entry.gitBlob) throw new Error(`Source content differs from pinned Git blob: ${entry.path}`)
    manifest.files.push({ path: entry.path, mode: entry.mode, size: stat.size, gitBlob: entry.gitBlob, sha256: hash.sha256 })
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(staging, 'package.json'), 'utf8'))
  const destination = path.join(vendor, 'our-free-model')
  const backup = path.join(vendor, '.our-free-model.previous')
  if (fs.existsSync(backup)) throw new Error(`Previous snapshot backup exists: ${backup}`)
  const hadPrevious = fs.existsSync(destination)
  if (hadPrevious) fs.renameSync(destination, backup)
  try { fs.cpSync(staging, destination, { recursive: true, preserveTimestamps: false }) }
  catch (error) {
    fs.rmSync(destination, { recursive: true, force: true })
    if (hadPrevious) fs.renameSync(backup, destination)
    throw error
  }
  if (hadPrevious) fs.rmSync(backup, { recursive: true })
  const manifestText = json(manifest)
  fs.writeFileSync(path.join(vendor, 'our-free-model.manifest.json'), manifestText)
  fs.writeFileSync(path.join(projectRoot, 'UPSTREAM.json'), json({
    schema: 'pi-our-free-model/upstream-snapshot/v1',
    repository, commit: options.commit, version: pkg.version,
    directory: 'vendor/our-free-model', manifest: 'vendor/our-free-model.manifest.json',
    manifestSha256: createHash('sha256').update(manifestText).digest('hex'),
    fileCount: manifest.files.length, totalBytes: manifest.files.reduce((sum, file) => sum + file.size, 0),
    policy: 'Complete tracked upstream source, tests, prebuilt UI, engines and license notices; no local credentials, .git, node_modules or dist.',
    reproduce: `node scripts/vendor-upstream.mjs --source <clean-checkout> --commit ${options.commit}`,
  }))
  const result = await verifyUpstream()
  console.log(`Vendored upstream ${result.version} @ ${result.commit}: ${result.files} files, ${result.bytes} bytes`)
} finally {
  fs.rmSync(staging, { recursive: true, force: true })
}
