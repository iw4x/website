// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The headers that helmet doesn't set, the same as NodeBB's addHeaders:
// the features we don't use, turned off, and how long the static files may
// be cached.
//

const permissions = ['accelerometer', 'autoplay', 'camera', 'display-capture',
                     'encrypted-media', 'fullscreen', 'geolocation',
                     'gyroscope', 'magnetometer', 'microphone', 'midi',
                     'payment', 'usb', 'xr-spatial-tracking']
  .map ((f) => f + '=()').join (', ');

const year = 'public, max-age=31536000, immutable';

// Return the Cache-Control of the static file at the path, with the query
// string q, or null if this is not a static file.
//
// The files whose URL changes with their content are kept forever: the
// webpack chunks, whose names carry a hash of it, and whatever carries the
// cache buster (?v=, see meta/cache-buster.js). The hero bundles and map
// thumbnails only change when they are regenerated, which is rare enough
// for a month, and revalidating in the background after that means a
// reader never waits for the revalidation.
//
function static_cache_control (p, q)
{
  if (p.startsWith ('/assets/'))
  {
    if (/^v=\w+$/.test (q) || /\.[0-9a-f]{16,}\.min\.js$/.test (p))
      return year;

    if (p.startsWith ('/assets/hero/') ||
        p.startsWith ('/assets/server-list/') ||
        p.startsWith ('/assets/fonts/'))
      return 'public, max-age=2592000, stale-while-revalidate=86400';

    return 'public, max-age=3600';
  }

  if (p === '/favicon.ico')
    return 'public, max-age=86400';

  return null;
}

function add_headers (req, res, next)
{
  res.set ('Permissions-Policy', permissions);

  const u = req.originalUrl;
  const q = u.indexOf ('?');
  const cc = static_cache_control (req.path, q !== -1 ? u.slice (q + 1) : '');

  if (cc !== null)
    res.set ('Cache-Control', cc);

  next ();
}

module.exports = {add_headers, static_cache_control};
