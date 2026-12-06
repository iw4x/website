// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const path = require ('path');

const base_dir = path.join (__dirname, '..');

const paths =
{
  base_dir,
  app: path.join (base_dir, 'app.js'),
  loader: path.join (base_dir, 'loader.js'),
  config: path.join (base_dir, 'config.json'),
  current_package: path.join (base_dir, 'package.json'),
  install_package: path.join (base_dir, 'install', 'package.json'),
  node_modules: path.join (base_dir, 'node_modules'),

  views: path.join (base_dir, 'src', 'views'),
  language: path.join (base_dir, 'public', 'language'),
  scss: path.join (base_dir, 'public', 'scss'),
  public_dir: path.join (base_dir, 'public'),
  build: path.join (base_dir, 'build'),
  build_public: path.join (base_dir, 'build', 'public')
};

module.exports = {paths};
