// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Build the dictionaries, the same as NodeBB's meta/languages.js: for each
// public/language/<lang>/, write build/public/language/<lang>/full.json,
// with every namespace, for the server (see languages.js), and client.js,
// which sets window._i18n to the same, for the client (see app.js).
//
// A language other than the default starts as a copy of the default and
// gets its own strings on top, so that a string it doesn't have yet shows
// in the default language rather than as its key.
//
// Note that client.js is a script rather than JSON that the client would
// fetch, since that way it loads in parallel with the bundle and is there
// by the time the bundle runs, with nothing to wait for.
//

const fs = require ('fs');
const path = require ('path');

const {paths} = require ('../constants');
const {json_script} = require ('../../public/src/utils.common');

const default_language = 'en';

async function read_language (dir)
{
  const r = {};

  for (const f of (await fs.promises.readdir (dir)).sort ())
  {
    if (!f.endsWith ('.json'))
      continue;

    const p = path.join (dir, f);

    try
    {
      r[path.basename (f, '.json')] =
        JSON.parse (await fs.promises.readFile (p, 'utf8'));
    }
    catch (e)
    {
      throw new Error (`unable to load ${p}`, {cause: e});
    }
  }

  return r;
}

async function build (src = paths.language,
                      out = path.join (paths.build_public, 'language'))
{
  await fs.promises.rm (out, {recursive: true, force: true});

  const ls = (await fs.promises.readdir (src, {withFileTypes: true}))
    .filter ((e) => e.isDirectory ())
    .map ((e) => e.name);

  for (const l of ls)
  {
    if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test (l))
      throw new Error (`invalid language directory name '${l}' in ${src}`);
  }

  if (!ls.includes (default_language))
    throw new Error (`no ${default_language} language in ${src}`);

  const base = await read_language (path.join (src, default_language));

  for (const l of ls)
  {
    const own = l !== default_language
      ? await read_language (path.join (src, l))
      : {};

    const d = {};

    for (const ns of new Set ([...Object.keys (base), ...Object.keys (own)]))
      d[ns] = {...base[ns], ...own[ns]};

    const o = path.join (out, l);

    await fs.promises.mkdir (o, {recursive: true});
    await fs.promises.writeFile (path.join (o, 'full.json'),
                                 JSON.stringify (d));
    await fs.promises.writeFile (path.join (o, 'client.js'),
                                 `window._i18n=JSON.parse(${JSON.stringify (json_script (d))});\n`);
  }

  return ls.length;
}

module.exports = {build};
