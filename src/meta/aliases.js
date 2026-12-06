// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The build targets and the other names they go by on the command line,
// the same as NodeBB's aliases.js. See build.js for what each one does and
// in which order they run.
//
const aliases =
{
  languages:  ['lang', 'i18n'],
  templates:  ['tpl'],
  styles:     ['css', 'scss', 'clientcss'],
  javascript: ['js', 'clientjs', 'webpack'],
  compress:   ['gzip', 'brotli']
};

// Return the target that the name (a target or one of its aliases) stands
// for, or null if it stands for none.
//
function resolve (name)
{
  const n = name.toLowerCase ().replace (/-/g, '');

  for (const [t, as] of Object.entries (aliases))
  {
    if (n === t || as.includes (n))
      return t;
  }

  return null;
}

module.exports = {aliases, resolve};
