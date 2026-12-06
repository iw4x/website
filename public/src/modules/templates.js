// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// Render the templates on the client, the same ones the server renders
// (see src/meta/templates.js).
//
// NodeBB fetches a template's compiled module as text and evaluates it
// with new Function(), which our policy forbids (it would need
// 'unsafe-eval'). Instead, webpack bundles each compiled template as a
// chunk of its own, which we load with import(). Its name carries a hash
// of its content, so it is cached for good, and nothing loads until a
// page needs it (see ajaxify.js, which loads the template of a page while
// the page's data is on its way).
//
// The header and the footer stay on the page once it is loaded, so they
// are never rendered here, and the partials are already part of the
// templates that import them. Neither is bundled.
//

import benchpress from 'benchpressjs';

function load (name)
{
  return import (
    /* webpackInclude: /\.js$/ */
    /* webpackExclude: /(^|\/)(header|footer)\.js$|\/partials\// */
    /* webpackChunkName: "templates/[request]" */
    `templates/${name}.js`).then ((m) => m.default ?? m);
}

benchpress.registerLoader (load);

// Make sure the template is loaded, so that a render later doesn't have to
// wait for it. Return a promise that resolves once it is.
//
export function preload (name)
{
  benchpress.cache[name] ??= load (name);
  return benchpress.cache[name];
}

// Return a promise for the HTML of the template rendered with the data, or
// of only its block if there is one.
//
export function render (name, data, block)
{
  return benchpress.render (name, data, block);
}
