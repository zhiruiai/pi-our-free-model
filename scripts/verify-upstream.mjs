#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const projectRoot = fileURLToPath(new URL('..', import.meta.url))

export async function digestFile(file, { gitAlgorithm, size } = {}) {
  const sha256 = createHash('sha256')
  const git = gitAlgorithm ? createHash(gitAlgorithm).update(`blob ${size}\0`) : undefined
  for await (const bytes of fs.createReadStream(file)) {
    sha256.update(bytes)
    git?.update(bytes)
  }
  return { sha256: sha256.digest('hex'), gitBlob: git?.digest('hex') }
}

function validRelative(file) {
  return typeof file === 'string' && file !== '' && !file.includes('\\') &&
    !path.posix.isAbsolute(file) && file.split('/').every(part => part !== '' && part !== '.' && part !== '..')
}

export async function verifyUpstream({ root = projectRoot } = {}) {
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'UPSTREAM.json'), 'utf8'))
  if (metadata.schema !== 'pi-our-free-model/upstream-snapshot/v1' || !validRelative(metadata.directory) ||
      !validRelative(metadata.manifest) || !/^[a-f0-9]{40,64}$/.test(metadata.commit)) {
    throw new Error('Invalid upstream snapshot metadata')
  }
  const manifestBytes = fs.readFileSync(path.join(root, metadata.manifest))
  if (createHash('sha256').update(manifestBytes).digest('hex') !== metadata.manifestSha256) {
    throw new Error('Upstream manifest SHA-256 does not match UPSTREAM.json')
  }
  const manifest = JSON.parse(manifestBytes)
  if (manifest.commit !== metadata.commit || !Array.isArray(manifest.files) || manifest.files.length !== metadata.fileCount) {
    throw new Error('Upstream manifest metadata does not match UPSTREAM.json')
  }
  const directory = path.join(root, metadata.directory)
  const expected = new Set()
  let totalBytes = 0
  for (const entry of manifest.files) {
    if (!validRelative(entry.path) || expected.has(entry.path) ||
        !/^[a-f0-9]{64}$/.test(entry.sha256) || !Number.isSafeInteger(entry.size) || entry.size < 0) {
      throw new Error(`Invalid upstream manifest entry: ${entry.path}`)
    }
    expected.add(entry.path)
    const file = path.join(directory, entry.path)
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.size !== entry.size) throw new Error(`Upstream file type/size mismatch: ${entry.path}`)
    const actual = await digestFile(file)
    if (actual.sha256 !== entry.sha256) throw new Error(`Upstream file SHA-256 mismatch: ${entry.path}`)
    totalBytes += stat.size
  }
  // Build/install output is intentionally outside the tracked snapshot. Every
  // other extra file is a drift, including accidental credentials or edits.
  const ignored = new Set(['.git', 'node_modules', 'dist'])
  const walk = relative => {
    for (const item of fs.readdirSync(path.join(directory, relative), { withFileTypes: true })) {
      if (ignored.has(item.name)) continue
      const file = relative ? `${relative}/${item.name}` : item.name
      if (item.isDirectory()) walk(file)
      else if (!expected.has(file)) throw new Error(`Unrecorded file in upstream snapshot: ${file}`)
    }
  }
  walk('')
  if (totalBytes !== metadata.totalBytes) throw new Error('Upstream snapshot byte count does not match UPSTREAM.json')
  return { commit: metadata.commit, version: metadata.version, files: expected.size, bytes: totalBytes }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  verifyUpstream().then(result => console.log(`Verified upstream ${result.version} @ ${result.commit}: ${result.files} files, ${result.bytes} bytes`))
    .catch(error => { console.error(error.message); process.exitCode = 1 })
}
