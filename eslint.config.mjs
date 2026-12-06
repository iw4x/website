// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The lint configuration.
//
// Besides the mistakes @eslint/js catches, the stylistic rules enforce the
// build2 layout that the code is written in: a space before every opening
// parenthesis, braces on their own lines, two-space indentation, and 80
// columns. Note that we don't take NodeBB's eslint-config-nodebb, whose
// layout (tabs, K&R braces, no space before parentheses) is the opposite
// of ours in almost every rule.
//

import {defineConfig} from 'eslint/config';
import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import globals from 'globals';

const rules =
{
  'no-unused-vars': ['error', {argsIgnorePattern: '^_', caughtErrors: 'none'}],
  'no-var': 'error',
  'prefer-const': 'error',
  'eqeqeq': ['error', 'always', {null: 'ignore'}],
  'no-shadow': 'error',
  'no-throw-literal': 'error',
  'preserve-caught-error': 'off',

  '@stylistic/function-call-spacing': ['error', 'always'],
  '@stylistic/space-before-function-paren': ['error', 'always'],
  '@stylistic/keyword-spacing': 'error',
  '@stylistic/brace-style': ['error', 'allman', {allowSingleLine: true}],
  // build2 aligns a continuation with what it continues (the first
  // argument, the first operand) rather than indenting it by a fixed
  // amount, which is what 'first' says where the rule can, and what we
  // leave unchecked where it can't (operands and conditional expressions
  // that span lines).
  //
  '@stylistic/indent': ['error', 2, {
    SwitchCase: 1,
    CallExpression: {arguments: 'first'},
    FunctionDeclaration: {parameters: 'first'},
    FunctionExpression: {parameters: 'first'},
    ArrayExpression: 'first',
    ObjectExpression: 'first',
    ImportDeclaration: 'first',
    MemberExpression: 'off',
    flatTernaryExpressions: true,
    offsetTernaryExpressions: false,
    ignoredNodes: ['ConditionalExpression', 'BinaryExpression',
                   'LogicalExpression', 'TemplateLiteral',
                   'VariableDeclarator > *', 'ImportExpression > *']}],
  '@stylistic/max-len': ['error', {code: 80,
                                   ignoreUrls: true,
                                   ignoreRegExpLiterals: true,
                                   ignoreTemplateLiterals: true}],
  '@stylistic/semi': ['error', 'always'],
  '@stylistic/quotes': ['error', 'single', {avoidEscape: true}],
  '@stylistic/object-curly-spacing': ['error', 'never'],
  '@stylistic/comma-dangle': ['error', 'never'],
  '@stylistic/no-trailing-spaces': 'error',
  '@stylistic/eol-last': 'error',
  '@stylistic/no-tabs': 'error',
  '@stylistic/spaced-comment': ['error', 'always', {markers: ['/']}],
  '@stylistic/multiline-comment-style': ['error', 'separate-lines']
};

export default defineConfig ([
  {
    ignores: ['node_modules/', 'build/', 'coverage/', '.nyc_output/',
              'public/hero/', 'public/server-list/']
  },

  // The server, the build, and the tests, all CommonJS as in NodeBB.
  //
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    plugins: {'@stylistic': stylistic},
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: {...globals.node}
    },
    rules
  },

  {
    files: ['test/**/*.js'],
    languageOptions: {globals: {...globals.mocha}}
  },

  // The browser tests pass functions to the page, which run there.
  //
  {
    files: ['test/browser/**/*.js'],
    languageOptions: {globals: {...globals.browser}}
  },

  // The client, bundled by webpack from ES modules, and the hero worker.
  //
  {
    files: ['public/src/**/*.js'],
    ignores: ['public/src/**/*.common.js'],
    languageOptions: {
      sourceType: 'module',
      globals: {...globals.browser}
    }
  },

  {
    files: ['public/src/modules/hero/worker.js'],
    languageOptions: {globals: {...globals.worker}}
  },

  {
    files: ['**/*.mjs'],
    extends: [js.configs.recommended],
    plugins: {'@stylistic': stylistic},
    languageOptions: {sourceType: 'module', globals: {...globals.node}},
    rules
  }
]);
