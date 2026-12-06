// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The client bundle, the same as NodeBB's webpack.common.js: the entry
// (public/src/client.js) becomes build/public/client.min.js, and every
// dynamic import() a chunk of its own next to it (the page modules, the
// templates, the hero worker with three.js).
//
// The entry keeps its name, since the pages link to it with the cache
// buster (see src/meta/cache-buster.js), while a chunk's name carries a
// hash of its content, so a chunk that didn't change stays cached across
// builds.
//

const path = require ('path');

module.exports = {
  context: __dirname,
  entry: {client: './public/src/client.js'},
  output: {
    path: path.join (__dirname, 'build', 'public'),
    publicPath: '/assets/',
    filename: '[name].min.js',
    chunkFilename: '[name].[contenthash:16].min.js',
    clean: false
  },
  target: ['web', 'es2023'],
  resolve: {
    alias: {templates: path.join (__dirname, 'build', 'public', 'templates')}
  },
  module: {
    parser: {
      javascript: {
        // The compiled templates are UMD modules that would otherwise make
        // webpack pull in its AMD support for them.
        //
        amd: false
      }
    }
  },
  performance: {
    // The hero worker carries three.js, which is large and loads after the
    // page, so the warnings about it would only be noise.
    //
    hints: false
  }
};
