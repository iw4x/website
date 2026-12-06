// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Build the assets, the same as NodeBB's meta/build.js.
//
// The targets run in three stages. The languages, the templates, and the
// styles don't depend on each other, so they build in parallel. The
// JavaScript comes next, since webpack bundles the compiled templates for
// the client (see modules/benchpress.js). Compressing comes last, since it
// works on everything the others produce. Asking for some of the targets
// runs those in the same order.
//
// Each build ends by writing a new cache buster (see cache-buster.js).
//

const winston = require ('winston');

const {aliases, resolve} = require ('./aliases');
const {what} = require ('../utils');

const handlers =
{
  languages:  () => require ('./languages').build (),
  templates:  () => require ('./templates').compile (),
  styles:     () => require ('./css').build (),
  javascript: () => require ('./js').build (),
  compress:   () => require ('./compress').compress ()
};

const stages =
[
  ['languages', 'templates', 'styles'],
  ['javascript'],
  ['compress']
];

// Build the targets, all of them if there are none. Throw if a name isn't
// a target or one of its aliases, or if a target fails.
//
async function build (names = [])
{
  const targets = new Set ();

  for (const n of names)
  {
    const t = resolve (n);

    if (t === null)
      throw new Error (`unknown build target '${n}'`, {cause: {
        infos: ['valid targets are ' + Object.keys (aliases).join (', ')]}});

    targets.add (t);
  }

  if (targets.size === 0)
    Object.keys (handlers).forEach ((t) => targets.add (t));

  // The compressed copies are of what the other targets produce, and the
  // server prefers them to the files themselves (see
  // middleware/compressed.js), so a target rebuilt without compressing
  // again would keep being served as it was before.
  //
  if (targets.size !== 0)
    targets.add ('compress');

  for (const stage of stages)
  {
    await Promise.all (stage.filter ((t) => targets.has (t)).map (async (t) =>
    {
      const start = performance.now ();
      await handlers[t] ();
      winston.info (`built ${t} in ${Math.round (performance.now () - start)}ms`);
    }));
  }

  require ('./cache-buster').write ();
}

// Build from the command line (app.js --build <targets>), where the
// targets are a comma-separated list or all, and exit.
//
function build_cli (arg)
{
  const names = arg === true || arg === 'all' || arg === 'true'
    ? []
    : String (arg).split (',').map ((s) => s.trim ()).filter ((s) => s !== '');

  build (names).then (
    () => process.exit (0),
    (e) =>
    {
      winston.error ('unable to build: ' + what (e),
                     {infos: e.cause?.infos ?? []});
      process.exit (1);
    });
}

module.exports = {build, build_cli};
