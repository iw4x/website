// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Compile the templates, the same as NodeBB's meta/templates.js: every
// src/views/<name>.tpl becomes build/public/templates/<name>.js, the
// module that Benchpress renders on the server and that webpack bundles
// for the client (see modules/benchpress.js), with a copy of the source
// next to it under the original name, which is what Express looks up
// before the view engine swaps in the .js (see webserver.js).
//
// Before compiling, we replace the
//
//   <!-- IMPORT partials/header.tpl -->
//
// lines with the partial they name. The other comments are for whoever
// edits the template, not for whoever reads the page, so we strip them,
// along with the indentation and empty lines, which make up about a fifth
// of a page.
//

const fs = require ('fs');
const path = require ('path');
const benchpress = require ('benchpressjs');

const {paths} = require ('../constants');

const import_line = /<!-- IMPORT (\S+) -->/;
const comment = /<!--(?! IMPORT )[\s\S]*?-->/g;

// Return the source with every IMPORT replaced with the partial it names,
// recursively. Throw if a partial doesn't exist or imports itself, however
// indirectly.
//
async function expand (source, dir, stack)
{
  let r = source;

  for (let m = r.match (import_line); m !== null; m = r.match (import_line))
  {
    const name = m[1];

    if (stack.includes (name))
      throw new Error (`recursive import of ${name} in ${stack[0]}`);

    let s;

    try
    {
      s = await fs.promises.readFile (path.join (dir, name), 'utf8');
    }
    catch (e)
    {
      throw new Error (`unable to import ${name} in ${stack.at (-1)}`,
                       {cause: e});
    }

    // Note that the replacement is a function: a string would have its $
    // sequences interpreted, and a partial is free to contain those.
    //
    const x = await expand (s, dir, [...stack, name]);
    r = r.replace (import_line, () => x);
  }

  return r;
}

// Return the source as the page gets it: without the comments, and with
// each line trimmed and the empty ones dropped. Note that we keep the line
// breaks, which keep apart the words of text that spans lines.
//
function minify (source)
{
  return source.replace (comment, '')
               .split ('\n')
               .map ((l) => l.trim ())
               .filter ((l) => l !== '')
               .join ('\n');
}

async function compile (src = paths.views,
                        out = path.join (paths.build_public, 'templates'))
{
  await fs.promises.rm (out, {recursive: true, force: true});

  const files = (await fs.promises.readdir (src, {recursive: true}))
    .filter ((f) => f.endsWith ('.tpl'));

  await Promise.all (files.map (async (f) =>
  {
    const s = minify (await expand (
      await fs.promises.readFile (path.join (src, f), 'utf8'), src, [f]));

    const o = path.join (out, f);

    await fs.promises.mkdir (path.dirname (o), {recursive: true});
    await fs.promises.writeFile (o, s);
    const js = await benchpress.precompile (s, {filename: f});

    await fs.promises.writeFile (o.replace (/\.tpl$/, '.js'), js);
  }));

  return files.length;
}

module.exports = {compile, expand, minify};
