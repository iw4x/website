// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const fs = require ('fs');
const path = require ('path');

const {paths} = require ('../constants');

// The build output that serving can't do without. A deployment that lacks
// any of it would answer every page with an error, so we refuse to start
// instead, which fails its health check before it takes any traffic.
//
const required =
[
  'templates/header.js',
  'templates/home.js',
  'language/en/full.json',
  'client.css',
  'client.min.js'
];

// Throw build-missing (see start.js) if the build is missing or partial.
//
function check_build ()
{
  for (const f of required)
  {
    if (!fs.existsSync (path.join (paths.build_public, f)))
      throw new Error ('build-missing', {cause: {missing: f}});
  }
}

module.exports = {check_build};
