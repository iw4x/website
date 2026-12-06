// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The ./website command, the same as NodeBB's ./nodebb: install the
// dependencies if they are missing or out of date, and then start, build,
// or develop.
//

const fs = require ('fs');
const path = require ('path');
const {fork, spawn} = require ('child_process');

const dev = process.argv.includes ('dev') || process.argv.includes ('-d');
process.env.NODE_ENV = dev
  ? 'development'
  : process.env.NODE_ENV || 'production';

const install = require ('./package-install');
const {paths} = require ('../constants');

// Install the dependencies before anything requires them, which is why
// commander and the rest are only required after this.
//
if (install.update_package_file () ||
    !fs.existsSync (path.join (paths.node_modules, 'commander')))
{
  console.log ('info: installing dependencies');
  install.install_all ();
}

const {Command} = require ('commander');

const pkg = require ('../../package.json');
const {aliases} = require ('../meta/aliases');

// Run the script with the arguments, passing our signals on, and exit with
// its exit code.
//
function run (file, args = [])
{
  const c = fork (path.join (paths.base_dir, file), args,
                  {stdio: 'inherit', env: process.env});

  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP'])
    process.on (s, () => c.kill (s));

  c.on ('exit', (code) => process.exit (code ?? 1));
}

const program = new Command ();

program
  .name ('./website')
  .description ('the iw4x.io website')
  .version (pkg.version)
  .option ('-d, --dev', 'development mode');

program
  .command ('start')
  .description ('start the workers, one for each configured port')
  .action (() => run ('loader.js'));

program
  .command ('build [targets...]')
  .description ('build the assets (' + Object.keys (aliases).join (', ') + ')')
  .action ((targets) =>
  {
    run ('app.js',
         ['--build', targets.length !== 0 ? targets.join (',') : 'all']);
  });

program
  .command ('dev')
  .description ('build, start, and rebuild on change')
  .action (() =>
  {
    const c = spawn (process.execPath,
                     [path.join (paths.node_modules, 'grunt', 'bin', 'grunt')],
                     {stdio: 'inherit', env: process.env});

    c.on ('exit', (code) => process.exit (code ?? 1));
  });

program.parse ();
