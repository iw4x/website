// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The production bundle, minified with esbuild, the same as NodeBB's
// webpack.prod.js.
//

const {merge} = require ('webpack-merge');
const MinimizerWebpackPlugin = require ('minimizer-webpack-plugin');

const common = require ('./webpack.common');

module.exports = merge (common, {
  mode: 'production',
  optimization: {
    minimize: true,
    minimizer: [
      new MinimizerWebpackPlugin ({
        minify: MinimizerWebpackPlugin.esbuildMinify,
        minimizerOptions: {target: 'es2023', legalComments: 'none'}})]
  }
});
