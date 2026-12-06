// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Start serving, the same as NodeBB's start.js: check that everything we
// serve is in place, start the caches, listen, and stay up until told to
// stop.
//
// Everything that can be wrong with a build or a deployment is checked
// here, before we listen, so that a bad deployment fails its health check
// instead of answering with errors.
//

const nconf = require ('nconf');
const winston = require ('winston');

const {what} = require ('./utils');

async function start ()
{
  if (nconf.get ('isPrimary'))
    winston.info (`starting iw4x-website ${nconf.get ('version')} ` +
                  `on node ${process.version} as ${nconf.get ('url')}`);

  add_process_handlers ();

  try
  {
    require ('./meta').check_build ();
    require ('./languages').init ();
    require ('./helpers').register ();

    const releases = require ('./releases');
    const servers = require ('./servers');

    releases.init ();
    servers.init ();

    // Get the release archive and the server list in now rather than with
    // the first request. If either fails, then the pages say so and we try
    // again later (see cache.js).
    //
    releases.get ().catch ((e) => winston.warn (
      'unable to fetch release archive: ' + what (e)));
    servers.get ().catch ((e) => winston.warn (
      'unable to fetch server list: ' + what (e)));

    await require ('./webserver').listen ();

    if (process.send !== undefined)
      process.send ({action: 'listening'});
  }
  catch (e)
  {
    if (e.message === 'build-missing')
      winston.error ('unable to start: assets are not built',
                     {infos: [`no ${e.cause.missing} in build/public/`,
                              "run './website build' to build them"]});
    else
      winston.error ('unable to start: ' + what (e), {infos: e.infos ?? []});

    process.exit (1);
  }
}

function add_process_handlers ()
{
  for (const s of ['SIGTERM', 'SIGINT', 'SIGQUIT'])
    process.on (s, () => shutdown (0));

  process.on ('uncaughtException', (e) =>
  {
    winston.error ('uncaught exception: ' + what (e), {infos: [e.stack]});
    shutdown (1);
  });

  process.on ('unhandledRejection', (e) =>
  {
    winston.error ('unhandled rejection: ' + what (e),
                   {infos: e instanceof Error ? [e.stack] : []});
    shutdown (1);
  });

  // The development loop (see Gruntfile.js) tells us what it has rebuilt,
  // the same as NodeBB's. The compiled templates and the dictionaries are
  // loaded once, so we drop those, and with them every page rendered from
  // them.
  //
  process.on ('message', (m) =>
  {
    if (!Array.isArray (m?.compiling))
      return;

    if (m.compiling.includes ('templates'))
      require ('benchpressjs').flush ();

    if (m.compiling.includes ('languages'))
      require ('./languages').init ();

    require ('./middleware/render').flush ();
  });
}

let shutting_down = false;

// Stop serving and exit.
//
// We first fail the health check, so that a load balancer stops sending us
// requests, then stop accepting connections, finish what we have, and
// exit. A second signal while we are at it means somebody is in a hurry,
// so then we exit at once.
//
async function shutdown (code)
{
  if (shutting_down)
    process.exit (code);

  shutting_down = true;
  winston.info ('shutting down');

  try
  {
    require ('./controllers/ping').close ();
    await require ('./webserver').destroy ();
  }
  catch (e)
  {
    winston.error ('unable to shut down cleanly: ' + what (e));
  }

  process.exit (code);
}

module.exports = {start, shutdown};
