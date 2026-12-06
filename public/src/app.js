// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The client, the same as NodeBB's app.js: set up what every page needs
// and then hand the page that the server rendered over to ajaxify.
//

import benchpress from 'benchpressjs';

import helpers from './modules/helpers';
import * as hero from './modules/hero';
import * as ajaxify from './ajaxify';

// The configuration that the server embeds in the page (see header.tpl).
//
export const config =
  JSON.parse (document.getElementById ('config').textContent);

// Make the dictionary available to every render, the same as the server
// does (see src/middleware/render.js), and register the helpers before
// anything renders, without which every tx() would render empty.
//
benchpress.setGlobal ('_i18n', window._i18n);
benchpress.setGlobal ('lang', config.lang);
helpers.register ();

export function load ()
{
  hero.start ();
  ajaxify.cold_load ();
}
