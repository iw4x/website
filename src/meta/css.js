// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Build the stylesheet, the same way as NodeBB's meta/css.js and its
// minifier: Sass compiles public/scss/client.scss, which takes the parts
// of Bootstrap that we use from node_modules, autoprefixer adds what older
// browsers need, and Sass again compresses the result, into
// build/public/client.css.
//

const fs = require ('fs');
const path = require ('path');

const {paths} = require ('../constants');

async function build (out = path.join (paths.build_public, 'client.css'))
{
  const sass = require ('sass-embedded');
  const postcss = require ('postcss');
  const autoprefixer = require ('autoprefixer');

  const minify = process.env.NODE_ENV !== 'development';

  const r = await sass.compileAsync (path.join (paths.scss, 'client.scss'), {
    loadPaths: [paths.node_modules],
    style: 'expanded',

    // Bootstrap 5.3 still uses the Sass features that Dart Sass has since
    // deprecated (@import, the global color functions), and would
    // otherwise bury our own warnings under a few hundred of its.
    //
    quietDeps: true,
    silenceDeprecations: ['import', 'global-builtin', 'color-functions',
                          'if-function']});

  let css = (await postcss ([autoprefixer]).process (r.css, {from: undefined}))
    .css;

  if (minify)
    css = (await sass.compileStringAsync (css, {syntax: 'css',
                                                style: 'compressed'})).css;

  await fs.promises.mkdir (path.dirname (out), {recursive: true});
  await fs.promises.writeFile (out, css);

  return css.length;
}

module.exports = {build};
