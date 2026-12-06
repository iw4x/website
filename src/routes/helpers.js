// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Mount a page on the router twice, the same as NodeBB's setupPageRoute():
// as the page itself at path, and as its data at /api plus path (/api for
// the homepage, since we don't do trailing slashes), which is what ajaxify
// fetches to move to the page without reloading (see
// public/src/ajaxify.js). The controller is the same for both, and so is
// everything it does up to res.render(), which tells the two apart (see
// middleware/render.js).
//
// Note that Express 5 passes the rejection of an async controller to the
// error handler by itself, so unlike NodeBB we don't need tryRoute().
//
function setup_page_route (router, path, middlewares, controller)
{
  const {prepare_api} = require ('../middleware');

  router.get (path, ...middlewares, controller);
  router.get (path === '/' ? '/api' : '/api' + path,
              prepare_api, ...middlewares, controller);
}

module.exports = {setup_page_route};
