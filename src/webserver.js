// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The Express application and the HTTP server, the same as NodeBB's
// webserver.js.
//

const http = require ('http');
const nconf = require ('nconf');
const path = require ('path');
const winston = require ('winston');
const express = require ('express');
const helmet = require ('helmet');
const benchpress = require ('benchpressjs');

const {paths} = require ('./constants');

const app = express ();
const server = http.createServer (app);

// Keep idle connections open a little longer than the 60 seconds that a
// typical reverse proxy (nginx, an AWS load balancer) keeps its own, so
// that it is always the proxy that closes them. Otherwise, it may send a
// request on a connection just as we close it, which it then reports as a
// 502.
//
server.keepAliveTimeout = 65 * 1000;
server.headersTimeout = 66 * 1000;

// Return the helmet options.
//
// The policy only allows what comes from us. There is no inline script or
// style anywhere: the data that NodeBB embeds as inline scripts (config,
// ajaxify.data) we embed as JSON, which the browser doesn't execute (see
// header.tpl), and the templates the client renders are bundled by webpack
// rather than evaluated from text as NodeBB does. The images allow data:
// URLs since that is what the hero worker's texture loader may produce.
//
// The hero worker does need WebAssembly: the decoders of its bundle (the
// meshoptimizer one for the geometry and the Basis transcoder for the
// textures) are wasm. 'wasm-unsafe-eval' allows compiling that and nothing
// else, eval() and friends included, which stay blocked.
//
function helmet_options ()
{
  const https = nconf.get ('secure');

  return {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        'base-uri': ["'self'"],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'"],
        'img-src': ["'self'", 'data:', 'blob:'],
        'font-src': ["'self'"],
        'connect-src': ["'self'"],
        'script-src': ["'self'", "'wasm-unsafe-eval'"],
        'worker-src': ["'self'"],
        'style-src': ["'self'"],
        ...(https ? {'upgrade-insecure-requests': []} : {})}},
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: {policy: 'same-origin'},
    crossOriginResourcePolicy: {policy: 'same-origin'},
    referrerPolicy: {policy: 'strict-origin-when-cross-origin'},
    xFrameOptions: {action: 'deny'},
    strictTransportSecurity: https && nconf.get ('hsts')
      ? {maxAge: 63072000, includeSubDomains: true, preload: true}
      : false};
}

let set_up = false;

function setup_express_app ()
{
  if (set_up)
    return;

  set_up = true;

  const middleware = require ('./middleware');
  const routes = require ('./routes');

  // Render the module that meta/templates.js compiled from the template
  // that Express found, the same as NodeBB.
  //
  app.engine ('tpl', (file, data, next) =>
  {
    benchpress.__express (file.replace (/\.tpl$/, '.js'), data, next);
  });

  app.set ('view engine', 'tpl');
  app.set ('views', path.join (paths.build_public, 'templates'));
  app.set ('trust proxy', nconf.get ('trust_proxy'));
  app.set ('case sensitive routing', true);
  app.set ('strict routing', true);
  app.set ('json spaces', 0);
  app.disable ('x-powered-by');
  app.enable ('view cache');

  // Note that the render middleware goes first, since the error handler
  // renders with it, and an error can come from anywhere after it.
  //
  app.use (middleware.log);
  app.use (middleware.process_render);
  app.use (helmet (helmet_options ()));
  app.use (middleware.canonical);
  app.use (middleware.add_headers);

  routes (app, middleware);
}

// Start listening on port and bind_address. Return once we are listening,
// and throw if we can't.
//
function listen ()
{
  setup_express_app ();

  const port = nconf.get ('port');
  const address = nconf.get ('bind_address');

  return new Promise ((resolve, reject) =>
  {
    const failed = (e) =>
    {
      reject (e.code === 'EADDRINUSE'
              ? new Error (`address ${address}:${port} is already in use`)
              : e);
    };

    server.once ('error', failed);
    server.listen (port, address, () =>
    {
      server.off ('error', failed);

      const a = server.address ();
      winston.info (`listening on ${a.address}:${a.port}`);
      resolve ();
    });
  });
}

// Stop accepting connections and return once the requests in flight are
// finished, or once grace milliseconds have passed, whichever comes first,
// at which point we cut whatever connections are still open.
//
function destroy (grace = 10000)
{
  return new Promise ((resolve) =>
  {
    if (!server.listening)
      return resolve ();

    const timer = setTimeout (() => server.closeAllConnections (), grace);

    server.close (() =>
    {
      clearTimeout (timer);
      resolve ();
    });

    // A keep-alive connection between requests would otherwise keep
    // close() waiting for the keep-alive timeout.
    //
    server.closeIdleConnections ();
  });
}

module.exports = {app, server, listen, destroy, setup_express_app};
