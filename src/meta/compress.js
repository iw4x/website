// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Compress the static files ahead of time.
//
// The pages and the API compress as they go out (see middleware/render.js,
// which keeps the compressed copies), but for the static files that would
// mean compressing the same bytes for every request, several MB of work
// each time for a hero bundle. So we compress them once, here, and serve
// whichever copy the client accepts (see middleware/compressed.js).
//
// The copies go to build/compressed/ under the URL path of the file they
// are a copy of, plus .br or .gz. A copy that isn't at least a tenth
// smaller isn't worth the Content-Encoding and is not kept.
//

const fs = require ('fs');
const os = require ('os');
const path = require ('path');
const zlib = require ('zlib');
const util = require ('util');

const {paths} = require ('../constants');

const brotli = util.promisify (zlib.brotliCompress);
const gzip = util.promisify (zlib.gzip);

// The extensions worth compressing. Images and fonts are compressed
// already, scene.bin (vertex data, already through meshoptimizer) shrinks
// by about a quarter more, and the hero's wasm (the Basis transcoder) to
// less than half.
//
const extensions = new Set (['.js', '.css', '.json', '.svg', '.bin', '.txt',
                             '.wasm']);

// The directories we compress and the URL paths that serve them (see
// routes/index.js, which has to agree).
//
const roots =
[
  {dir: paths.build_public,
   url: '/assets/'},
  {dir: path.join (paths.public_dir, 'hero', 'maps'),
   url: '/assets/hero/maps/'}
];

// Return the brotli quality for a file of n bytes. The best (11) is slow
// enough that the 175 MB of hero bundles take minutes, for a few percent
// over 9, which takes seconds. For the client bundle it is worth it.
//
function quality (n)
{
  return n > 1024 * 1024 ? 9 : zlib.constants.BROTLI_MAX_QUALITY;
}

// Compress the file f into o.br and o.gz, unless they are already up to
// date. Return the number of copies written.
//
async function compress_file (f, o)
{
  const s = await fs.promises.stat (f);
  let n = 0;
  let b = null;

  const encoders =
  [
    ['.br', (x) => brotli (x, {params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: quality (s.size),
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: s.size}})],
    ['.gz', (x) => gzip (x, {level: zlib.constants.Z_BEST_COMPRESSION})]
  ];

  for (const [ext, z] of encoders)
  {
    const c = o + ext;
    const cs = await fs.promises.stat (c).catch (() => null);

    if (cs !== null && cs.mtimeMs >= s.mtimeMs)
      continue;

    b ??= await fs.promises.readFile (f);
    const r = await z (b);

    if (r.length < b.length * 0.9)
    {
      await fs.promises.mkdir (path.dirname (c), {recursive: true});
      await fs.promises.writeFile (c, r);
      n++;
    }
    else
      await fs.promises.rm (c, {force: true});
  }

  return n;
}

// Compress every file worth compressing under the roots into out.
//
// The build output changes with every build, so its copies would pile up.
// We start that part over each time (all of assets/ but hero/), while the
// hero bundles only change when they are regenerated, so there we only redo
// what is out of date.
//
async function compress (out = path.join (paths.build, 'compressed'))
{
  const assets = path.join (out, 'assets');

  for (const e of await fs.promises.readdir (assets).catch (() => []))
  {
    if (e !== 'hero')
      await fs.promises.rm (path.join (assets, e), {recursive: true,
                                                    force: true});
  }

  const jobs = [];

  for (const r of roots)
  {
    const files = await fs.promises.readdir (r.dir, {recursive: true})
      .catch (() => []);

    for (const f of files)
    {
      if (extensions.has (path.extname (f)))
        jobs.push ([path.join (r.dir, f), path.join (out, r.url, f)]);
    }
  }

  // Compress several files at once. zlib works on libuv's thread pool, so
  // one file at a time would leave all but one of its threads idle.
  //
  let n = 0;
  let next = 0;

  const worker = async () =>
  {
    while (next !== jobs.length)
    {
      const [f, o] = jobs[next++];
      n += await compress_file (f, o);
    }
  };

  await Promise.all (Array.from ({length: Math.min (os.availableParallelism (),
                                                    8)},
                                 worker));

  return n;
}

module.exports = {compress, extensions};
