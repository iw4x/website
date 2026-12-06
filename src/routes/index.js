// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The routes, the same as NodeBB's routes/index.js: the pages, each with
// its API twin, then the static files, then the 404 and error handlers.
//

const path = require ('path');
const express = require ('express');

const controllers = require ('../controllers');
const {paths} = require ('../constants');
const {setup_page_route} = require ('./helpers');

module.exports = function (app, middleware)
{
  const router = express.Router ({caseSensitive: true, strict: true});

  router.get ('/ping', controllers.ping.ping);
  router.get ('/robots.txt', controllers.meta.robots);
  router.get ('/sitemap.xml', controllers.meta.sitemap);

  setup_page_route (router, '/', [], controllers.home.get);
  setup_page_route (router, '/servers', [], controllers.servers.get);

  // The pages used to live under their language (/en, /en/servers), and
  // links to those are out there, so they move for good.
  //
  router.get ('/en', (req, res) => res.redirect (301, '/'));
  router.get ('/en/servers', (req, res) => res.redirect (301, '/servers'));

  // Mark whatever else is under /api as API too, so that the 404 handler
  // answers with JSON, which ajaxify then renders as the 404 page.
  //
  router.use ('/api', middleware.prepare_api);

  app.use (router);

  // The static files. What meta/compress.js compressed goes out as is,
  // and the rest from the build, then from the few directories of public/
  // that aren't built (the fonts, the hero bundles, and the map
  // thumbnails). Note that we don't serve the rest of public/, which is
  // the sources.
  //
  // Note that express.static() leaves Cache-Control alone (see
  // middleware/headers.js, which sets it) but still sends ETag and
  // Last-Modified, so that a revalidation costs a 304.
  //
  const statics = {cacheControl: false, fallthrough: true, index: false,
                   redirect: false};

  app.use (middleware.compressed ());
  app.use ('/assets', express.static (paths.build_public, statics));

  for (const d of ['fonts', 'hero/maps', 'server-list/maps'])
    app.use ('/assets/' + d, express.static (path.join (paths.public_dir, d),
                                             statics));

  app.get ('/favicon.ico', (req, res) =>
  {
    res.sendFile (path.join (paths.public_dir, 'favicon.ico'),
                  {cacheControl: false});
  });

  app.use (controllers['404'].handle_404);
  app.use (controllers.errors.handle_errors);
};
