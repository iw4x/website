// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const fs = require ('fs');
const {execSync} = require ('child_process');

const {paths} = require ('../constants');

// Bring package.json in line with install/package.json, the one under
// version control (see NodeBB's src/cli/package-install.js for the same
// arrangement). Return true if it changed, in which case the dependencies
// have to be installed again.
//
function update_package_file ()
{
  const want = fs.readFileSync (paths.install_package, 'utf8');
  let have = null;

  try
  {
    have = fs.readFileSync (paths.current_package, 'utf8');
  }
  catch (e)
  {
    if (e.code !== 'ENOENT')
      throw e;
  }

  if (have === want)
    return false;

  fs.writeFileSync (paths.current_package, want);
  return true;
}

// Install the dependencies, without the development ones in production.
//
function install_all ()
{
  const dev = process.env.NODE_ENV === 'development';

  execSync ('npm install --no-audit --no-fund' + (dev ? '' : ' --omit=dev'),
            {cwd: paths.base_dir, stdio: 'inherit'});
}

module.exports = {update_package_file, install_all};
