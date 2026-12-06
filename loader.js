// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Start one worker (app.js) for each configured port and keep them
// running, the same as NodeBB's loader.js.
//
// A reverse proxy spreads the requests over the ports, which is what puts
// the CPUs to use: a worker is single-threaded, so one port per core (port
// as a list in config.json) is the setup for a busy site. With a single
// port this is merely a supervisor that restarts the worker if it dies.
//

const nconf = require ('nconf');
const path = require ('path');
const {fork} = require ('child_process');

nconf.argv ().env ({separator: '__'}).file ({
  file: path.resolve (__dirname, process.env.CONFIG || 'config.json')});

const app = path.join (__dirname, 'app.js');

const workers = [];
let stopping = false;

// A worker that keeps dying right after it starts (say, the port is taken)
// would otherwise be restarted in a tight loop. So we wait longer each
// time it dies within a minute of starting, and start over once it lives
// longer than that.
//
const delays = [0, 1000, 5000, 15000, 60000];

function ports ()
{
  const p = nconf.get ('PORT') || nconf.get ('port') || 4567;
  return Array.isArray (p) ? p : [p];
}

function start_worker (index, failures = 0)
{
  const env = {...process.env,
               port: String (ports ()[index]),
               isPrimary: String (index === 0)};

  const started = Date.now ();
  const w = fork (app, process.argv.slice (2), {env});

  workers[index] = w;

  w.on ('exit', (code, signal) =>
  {
    if (stopping || code === 0)
      return;

    const quick = Date.now () - started < 60000;
    const n = quick ? failures + 1 : 0;
    const delay = delays[Math.min (n, delays.length - 1)];

    console.error (`warning: worker ${w.pid} exited ` +
                   `(${signal ?? 'code ' + code}), restarting in ${delay}ms`);

    setTimeout (() => start_worker (index, n), delay);
  });

  // A worker that rebuilt something (see Gruntfile.js) asks the others to
  // reload it as well.
  //
  w.on ('message', (m) =>
  {
    if (m?.compiling !== undefined)
    {
      for (const x of workers)
      {
        if (x !== w)
          x.send (m);
      }
    }
  });
}

function stop (signal)
{
  stopping = true;

  for (const w of workers)
    w.kill (signal);
}

for (const s of ['SIGTERM', 'SIGINT', 'SIGQUIT'])
  process.on (s, () => stop (s));

ports ().forEach ((_, i) => start_worker (i));
