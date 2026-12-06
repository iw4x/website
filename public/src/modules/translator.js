// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The strings of the page's language for the script, as text rather than
// HTML: for a document title, a live region, or textContent. The templates
// translate with the tx helper instead (see helpers.common.js), which
// returns HTML.
//
// The dictionary is the one the templates render with, which the language
// script sets (see src/meta/languages.js) before the bundle runs.
//

// Return the string with the key ns:key, with %1, %2, ... replaced by the
// arguments, or the key itself if there is no such string.
//
export function text (token, ...args)
{
  const i = token.indexOf (':');
  const s = window._i18n?.[token.slice (0, i)]?.[token.slice (i + 1)];

  if (typeof s !== 'string')
  {
    console.warn (`no string ${token}`);
    return token;
  }

  return s.replace (/%(\d+)/g, (m, n) => args[Number (n) - 1] ?? m);
}
