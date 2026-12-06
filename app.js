// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The worker: serve the website or, with --build, build its assets. The
// loader (loader.js) starts one of these for each configured port, the
// same as NodeBB's.
//

const nconf = require ('nconf');
const path = require ('path');

nconf.argv ().env ({separator: '__'});

process.env.NODE_ENV = process.env.NODE_ENV || 'production';

const prestart = require ('./src/prestart');

const config_file = path.resolve (__dirname,
                                  nconf.any (['config', 'CONFIG']) ||
                                  'config.json');

// Load and verify the configuration before anything else gets to look at
// it, and before the diagnostics are set up, which depend on it.
//
try
{
  prestart.load_config (config_file);
}
catch (e)
{
  process.stderr.write ('error: ' + e.message + '\n');
  process.exit (1);
}

prestart.setup_winston ();
prestart.version_check ();

if (nconf.get ('build'))
  require ('./src/meta/build').build_cli (nconf.get ('build'));
else
  require ('./src/start').start ();
