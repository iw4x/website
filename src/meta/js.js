// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Bundle the client with webpack, the same as NodeBB's build.webpack():
// webpack.prod.js, or webpack.dev.js in development.
//
// Note that, unlike NodeBB, we don't copy public/src into build/ first.
// NodeBB does that to link in the modules of its plugins, and we have no
// plugins.
//

const path = require ('path');
const winston = require ('winston');

const {paths} = require ('../constants');

async function build ()
{
  const webpack = require ('webpack');
  const config = require (path.join (paths.base_dir,
                                     process.env.NODE_ENV === 'development'
                                     ? 'webpack.dev.js'
                                     : 'webpack.prod.js'));

  const stats = await new Promise ((resolve, reject) =>
  {
    webpack (config, (e, s) => e != null ? reject (e) : resolve (s));
  });

  const info = stats.toJson ({all: false, errors: true, warnings: true});

  for (const w of info.warnings)
    winston.warn ('webpack: ' + w.message);

  if (stats.hasErrors ())
  {
    for (const e of info.errors)
      winston.error ('webpack: ' + e.message);

    throw new Error ('webpack reported errors');
  }
}

module.exports = {build};
