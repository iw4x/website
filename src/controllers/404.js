// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Answer a request that no route took, the same as NodeBB's handle404: the
// 404 page for a reader, its data for ajaxify (which then renders it as
// the page), and a bare 404 for everything else (an asset, a script).
//

const languages = require ('../languages');

function handle_404 (req, res)
{
  res.status (404);

  if (req.path.startsWith ('/assets/') ||
      req.path === '/favicon.ico' ||
      (!res.locals.is_api && !req.accepts ('html')))
  {
    res.set ('Cache-Control', 'no-cache');
    return res.type ('text').send ('not found');
  }

  res.locals.lang = languages.default_language;
  res.set ('Cache-Control', 'no-cache');
  res.render ('404', {title: 'global:404.title'});
}

module.exports = {handle_404};
