// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The template helpers, the same ones the server renders with (see
// helpers.common.js and src/helpers.js).
//

import benchpress from 'benchpressjs';

import make from './helpers.common';
import utils from '../utils.common';

export default make (utils, benchpress, (m) => console.warn (m));
