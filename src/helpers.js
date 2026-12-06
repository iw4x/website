// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const winston = require ('winston');
const benchpress = require ('benchpressjs');

const utils = require ('./utils');

module.exports = require ('../public/src/modules/helpers.common') (
  utils, benchpress, (m) => winston.warn (m));
