// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The Benchpress helpers that the templates call, registered on both sides
// the same way as NodeBB's helpers.common.js: the server wraps this factory
// in src/helpers.js and the client in modules/helpers.js, each passing its
// own Benchpress and its own way of reporting a missing string.
//

module.exports = function (utils, benchpress, warn)
{
  // Return the string with the key ns:key from the dictionary of the
  // render (_i18n, see middleware/render.js on the server and app.js on
  // the client), with %1, %2, ... replaced by the arguments.
  //
  // The result is HTML: the string is escaped, and so is each argument,
  // which is why the templates call it raw ({{tx(...)}}). Note that the
  // substitution is one pass over the string, so an argument that happens
  // to contain %2 stays as it is.
  //
  // A missing string is reported and replaced with its key, the same as
  // NodeBB does, which makes it easy to spot on the page.
  //
  function tx (token, ...args)
  {
    const i = typeof token === 'string' ? token.indexOf (':') : -1;
    const ns = i !== -1 ? this?._i18n?.[token.slice (0, i)] : undefined;
    const s = ns?.[token.slice (i + 1)];

    if (typeof s !== 'string')
    {
      warn (`no string ${token}`);
      return utils.escape_html (String (token));
    }

    return utils.escape_html (s).replace (/%(\d+)/g, (m, n) =>
    {
      const a = args[Number (n) - 1];
      return a !== undefined ? utils.escape_html (a) : m;
    });
  }

  const helpers = {tx};

  function register ()
  {
    for (const [name, f] of Object.entries (helpers))
      benchpress.registerHelper (name, f);

    // Benchpress' own escaping (the {x} form) knows nothing about our
    // translation tokens, so we make it escape the square brackets too
    // (see utils.common.js).
    //
    benchpress.registerHelper ('__escape',
                               (s) => s == null ? '' : utils.escape_html (s));
  }

  return {...helpers, register};
};
