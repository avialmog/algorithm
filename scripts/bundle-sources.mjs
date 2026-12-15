// Packs the measured source of both halves of the project into two zips inside `public/`, which
// Vite copies verbatim into `dist/`, so the published site can offer the code rather than only the
// prose about it.
//
//   node scripts/bundle-sources.mjs [outputDirectory]
//
// It runs before the build, because it also writes `src/pages/source-bundles.json` — the sizes the
// download page labels its own links with. Reading those at build time is the only way the label
// cannot drift from the file. The checked-in manifest means a plain `vite build` still works
// without running this first; it would just label the links with the last measured sizes.
//
// What goes in: the algorithm modules and their tests, in each language, plus the shared NIST
// vector file and a README naming the commit. What stays out: the React pages, the build config,
// `node_modules`, `bin`, `obj` — anything that is scaffolding rather than a measurement. Somebody
// who downloads this should get the part of the repository the lessons are about.
//
// The zip is written out here rather than shelled out to, for three reasons. `Compress-Archive`
// is Windows-only and `zip` is not on Windows, so either choice breaks half the time. Node has
// DEFLATE in `node:zlib` and nothing above it, so the only missing pieces are a CRC and two
// record layouts, which is eighty lines. And it makes the output deterministic: a fixed timestamp
// means the same sources produce byte-identical archives, so republishing an unchanged site does
// not change the files it serves.
import { execFileSync } from 'node:child_process'
import { deflateRawSync } from 'node:zlib'
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, posix } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const outputDirectory = process.argv[2] ?? join(root, 'public')

// ---------------------------------------------------------------------------
// A minimal ZIP writer
// ---------------------------------------------------------------------------

/** CRC-32, table-driven, with the table built once from the reversed polynomial. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

const crc32 = (bytes) => {
  let c = 0xffffffff
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// 1980-01-01 00:00:00 in MS-DOS date and time, which is the earliest a zip can express. A fixed
// stamp is what makes the archive reproducible; a real mtime would change it on every checkout.
const DOS_TIME = 0
const DOS_DATE = 0x0021

/**
 * Build a zip from a list of `{ path, bytes }`.
 *
 * Deflate each entry, store it only if deflating made it bigger — which happens for the tiny
 * files — then write the central directory. No zip64, no encryption, no directory entries: the
 * paths carry the folders, which every extractor handles.
 */
function makeZip(entries) {
  const locals = []
  const central = []
  let offset = 0

  for (const { path, bytes } of entries) {
    const name = Buffer.from(path, 'utf8')
    const deflated = deflateRawSync(bytes, { level: 9 })
    const stored = deflated.length >= bytes.length
    const payload = stored ? bytes : deflated
    const method = stored ? 0 : 8
    const crc = crc32(bytes)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed
    local.writeUInt16LE(0x0800, 6) // UTF-8 names
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(payload.length, 18)
    local.writeUInt32LE(bytes.length, 22)
    local.writeUInt16LE(name.length, 26)
    locals.push(local, name, payload)

    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4) // version made by
    entry.writeUInt16LE(20, 6) // version needed
    entry.writeUInt16LE(0x0800, 8)
    entry.writeUInt16LE(method, 10)
    entry.writeUInt16LE(DOS_TIME, 12)
    entry.writeUInt16LE(DOS_DATE, 14)
    entry.writeUInt32LE(crc, 16)
    entry.writeUInt32LE(payload.length, 20)
    entry.writeUInt32LE(bytes.length, 24)
    entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(offset, 42)
    central.push(entry, name)

    offset += local.length + name.length + payload.length
  }

  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)

  return Buffer.concat([...locals, directory, end])
}

// ---------------------------------------------------------------------------
// What goes in each archive
// ---------------------------------------------------------------------------

const filesUnder = (directory, keep) => {
  const found = []
  const walk = (at, prefix) => {
    for (const name of readdirSync(at).sort()) {
      if (name === 'bin' || name === 'obj' || name === 'node_modules') continue
      const full = join(at, name)
      const relative = prefix ? posix.join(prefix, name) : name
      if (statSync(full).isDirectory()) walk(full, relative)
      else if (keep(name)) found.push({ full, relative })
    }
  }
  walk(join(root, directory), '')
  return found
}

const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).trim()

const readme = (language, note) =>
  Buffer.from(
    [
      `Algorithm — the ${language} half`,
      ''.padEnd(30, '='),
      '',
      note,
      '',
      `Commit:     ${commit}`,
      `Repository: ${remote.replace(/\.git$/, '')}`,
      '',
      'Every number quoted in the lessons is measured by the tests in this archive, and every',
      'module was written probe-first: a throwaway test measured the numbers before the prose',
      'was written, and where a measurement contradicted what was about to be written, the',
      'measurement was kept and the contradiction became a Finding box in the lesson and a',
      'comment in the test. Operation counts, not wall-clock time, are the default currency.',
      '',
      'vectors/ml-kem-acvp.json is a trimmed copy of NIST ACVP-Server test vectors for FIPS 203.',
      'NIST ACVP vectors are a work of the US Government and are in the public domain. Both',
      'halves of the project read that one file rather than transcribing it, because a',
      'transcription is a third implementation and would need a test of its own.',
      '',
      'The ML-KEM implementation is a measuring instrument. It is not constant-time and resists',
      'no side channel. Do not use it to protect anything.',
      '',
    ].join('\n'),
    'utf8',
  )

const vectors = filesUnder('vectors', (name) => name.endsWith('.json'))
  .map(({ full, relative }) => ({ path: posix.join('vectors', relative), bytes: readFileSync(full) }))

const archives = [
  {
    file: 'algorithm-typescript.zip',
    entries: [
      {
        path: 'README.txt',
        bytes: readme(
          'TypeScript',
          'The twelve algorithm modules and their tests. Run them with `npx vitest run`.',
        ),
      },
      ...filesUnder('src/algorithms', (name) => name.endsWith('.ts')).map(({ full, relative }) => ({
        path: posix.join('src/algorithms', relative),
        bytes: readFileSync(full),
      })),
      ...vectors,
    ],
  },
  {
    file: 'algorithm-csharp.zip',
    entries: [
      {
        path: 'README.txt',
        bytes: readme(
          'C#',
          'The same twelve modules, written a second time, and their tests. Run them with `dotnet test`.',
        ),
      },
      ...filesUnder('csharp', (name) => name.endsWith('.cs') || name.endsWith('.csproj') || name.endsWith('.slnx'))
        .map(({ full, relative }) => ({ path: posix.join('csharp', relative), bytes: readFileSync(full) })),
      ...vectors,
    ],
  },
]

mkdirSync(outputDirectory, { recursive: true })
const manifest = {}
for (const { file, entries } of archives) {
  const zip = makeZip(entries)
  writeFileSync(join(outputDirectory, file), zip)
  manifest[file] = { files: entries.length, bytes: zip.length }
  console.log(`${file}: ${entries.length} files, ${(zip.length / 1024).toFixed(0)} KB`)
}

// The page needs the sizes to label its own links, and reading them at build time is the only way
// the label cannot drift from the file.
writeFileSync(
  join(root, 'src/pages/source-bundles.json'),
  JSON.stringify(
    {
      commit,
      typescript: manifest['algorithm-typescript.zip'],
      csharp: manifest['algorithm-csharp.zip'],
    },
    null,
    2,
  ) + '\n',
)
