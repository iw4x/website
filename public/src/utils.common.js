// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The pure functions that the server and the client share, the same as
// NodeBB's utils.common.js. The server takes them through src/utils.js and
// the client imports them directly.
//

const html_escapes =
{
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
  '=': '&#61;',
  '[': '&#91;',
  ']': '&#93;'
};

// Return s with every character that means something in HTML replaced
// with its reference, so that the result is safe in element text and in
// quoted attribute values alike.
//
// Note that we also escape the square brackets, so that text from outside
// (a server name, say) can't pass for a [[namespace:key]] translation
// token once it is in the page.
//
function escape_html (s)
{
  return String (s).replace (/[&<>"'`=[\]]/g, (c) => html_escapes[c]);
}

// Return the text of a JSON document that is safe to embed in a <script
// type="application/json"> element: the only sequence that can end such an
// element early is </script (in any case), and escaping every < keeps the
// HTML parser from seeing one. JSON.parse() reads < back as <.
//
function json_script (v)
{
  return JSON.stringify (v).replace (/</g, '\\u003c');
}

// Return true if url is one that is safe to put into an href: http, https,
// a fragment, or a path, and never javascript: or data:.
//
function safe_href (url)
{
  return /^(?:https?:\/\/|\/(?!\/)|#)/i.test (url);
}

module.exports = {escape_html, json_script, safe_href};
