// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The middleware, the same as NodeBB's middleware/index.js: what every
// request goes through (see webserver.js) and what the routes add (see
// routes/helpers.js).
//

const winston = require ('winston');

// Log each request once it is answered, at the http level, which is off
// unless log-level asks for it.
//
function log (req, res, next)
{
  const start = performance.now ();

  res.on ('finish', () =>
  {
    winston.http (`${req.method} ${req.originalUrl} ${res.statusCode} ` +
                  `${Math.round (performance.now () - start)}ms`);
  });

  next ();
}

// Mark the request as the API twin of a page (see routes/helpers.js), so
// that res.render() answers with the data rather than the page.
//
function prepare_api (req, res, next)
{
  res.locals.is_api = true;
  next ();
}

module.exports = {
  log,
  prepare_api,
  process_render: require ('./render').process_render,
  canonical: require ('./canonical').canonical,
  add_headers: require ('./headers').add_headers,
  compressed: require ('./compressed').compressed};
