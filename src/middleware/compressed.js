// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Serve the copy of a static file that meta/compress.js compressed ahead
// of time, if there is one and the client accepts its encoding. Otherwise,
// fall through to the static handler, which serves the file as it is.
//
// We list the copies once, when the server starts (a build happens while
// we are down), so that a request for a file without a copy costs a set
// lookup rather than a trip to the file system. The copies are under the
// full URL path of their file (see meta/compress.js), which is why this
// is mounted at the root rather than at /assets.
//

const fs = require ('fs');
const path = require ('path');

const {paths} = require ('../constants');

function compressed (root = path.join (paths.build, 'compressed'))
{
  const copies = new Set ();

  for (const f of list (root))
    copies.add ('/' + f.split (path.sep).join ('/'));

  return (req, res, next) =>
  {
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return next ();

    const p = req.path;
    const have = ['br', 'gzip'].filter (
      (e) => copies.has (p + (e === 'br' ? '.br' : '.gz')));

    if (have.length === 0)
      return next ();

    // Whatever we serve, a cache has to keep the copies apart.
    //
    res.vary ('Accept-Encoding');

    const e = req.acceptsEncodings ([...have, 'identity']);

    if (e === false || e === 'identity')
      return next ();

    res.type (path.extname (p));
    res.set ('Content-Encoding', e);

    res.sendFile (p + (e === 'br' ? '.br' : '.gz'),
                  {root, dotfiles: 'deny', cacheControl: false},
                  (err) =>
                  {
                    if (err != null)
                      next (err.code === 'ENOENT' ? undefined : err);
                  });
  };
}

// Return the files under the directory, relative to it, or none if there
// is no such directory (the copies are optional).
//
function list (dir)
{
  try
  {
    return fs.readdirSync (dir, {recursive: true})
      .filter ((f) => fs.statSync (path.join (dir, f)).isFile ());
  }
  catch
  {
    return [];
  }
}

module.exports = {compressed};
