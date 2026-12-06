// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Redirect a GET or HEAD for a path that isn't in its canonical form
// (/servers/, //servers) to the one that is (/servers), keeping the
// query, so that each page has one URL as far as caches and search engines
// are concerned.
//
// Note that a run of slashes and backslashes at the start becomes a single
// slash before anything else: a browser reads //evil.example, and also
// /\evil.example, as another site, so a redirect that kept them would send
// the reader there.
//
function canonical (req, res, next)
{
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return next ();

  const u = req.originalUrl;
  const q = u.indexOf ('?');
  const p = q !== -1 ? u.slice (0, q) : u;

  let c = p.replace (/^[/\\]+/, '/').replace (/\/{2,}/g, '/');

  if (c.length > 1)
    c = c.replace (/\/+$/, '');

  if (c === p)
    return next ();

  res.redirect (308, c + (q !== -1 ? u.slice (q) : ''));
}

module.exports = {canonical};
