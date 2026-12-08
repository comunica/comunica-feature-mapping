const requireAsyncIteratorAutostartFalse = require('@comunica/utils-monorepo/lib/eslint/require-async-iterator-autostart-false');
const config = require('@rubensworks/eslint-config');

/**
 * Packages must only be imported through their package root, as deep imports
 * break whenever a package re-organizes its internal file structure.
 * Note that this only covers 'import', as 'no-restricted-imports' does not check 'require'.
 * @param allowed - Subpaths that have no equivalent on their package root, and are therefore allowed.
 *                  Following gitignore semantics, every entry also allows anything nested below it.
 * @returns An ESLint configuration for the 'no-restricted-imports' rule.
 */
function noDeepImports(...allowed) {
  return [ 'error', { patterns: deepImportPatterns(...allowed) }];
}

/**
 * The import patterns that {@link noDeepImports} restricts.
 * @param allowed - The subpaths that are allowed.
 * @returns The patterns of the 'no-restricted-imports' rule.
 */
function deepImportPatterns(...allowed) {
  const message = 'Import from the package root instead of its internal files.';
  const exceptions = scoped => allowed
    .filter(entry => entry.startsWith('@') === scoped)
    .map(entry => `!${entry}`);
  return [
    // Unscoped packages, ignoring relative imports.
    // Scoped ones are excluded here, and handled by the group below.
    { group: [ '*/*', '!./**', '!../**', '!@*/**', ...exceptions(false) ], message },
    // Scoped packages
    { group: [ '@*/*/*', ...exceptions(true) ], message },
  ];
}

module.exports = config([
  {
    plugins: {
      'comunica-rules': {
        rules: {
          'require-async-iterator-autostart-false': requireAsyncIteratorAutostartFalse,
        },
      },
    },
    rules: {
      'comunica-rules/require-async-iterator-autostart-false': 'error',
    },
  },
  {
    files: [ '**/*.ts' ],
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: __dirname,
        project: [ './tsconfig.eslint.json' ],
      },
    },
  },
  {
    rules: {
      'no-restricted-imports': noDeepImports(),

      // Default
      'unicorn/consistent-destructuring': 'off',
      'unicorn/no-array-callback-reference': 'off',

      // TODO: check if these can be enabled
      'ts/naming-convention': 'off',
      'ts/no-unsafe-return': 'off',
      'ts/no-unsafe-argument': 'off',
      'ts/no-unsafe-assignment': 'off',
    },
  },
  {
    // The RML algebra, and the reading and translation of a mapping into it, are to become a package of Traqula
    files: [
      'packages/actor-query-parse-rml/lib/{readRdf,rmlAlgebra,toRmlAlgebra}/**/*.ts',
      'packages/actor-query-parse-rml/lib/RmlVocabulary.ts',
    ],
    rules: {
      'no-restricted-imports': [ 'error', {
        // The index of the package exports its actor
        paths: [ '..', '../index' ].map(name => ({ name, message: 'Import from the directory of the step instead.' })),
        patterns: [
          ...deepImportPatterns(),
          {
            group: [
              '@comunica/*',
              '**/transformToSparql',
              '**/identifyMappingSources',
              '**/RmlMappingTranslator',
              '**/ActorQueryParseRml',
            ],
            message: 'The RML algebra and its translation of mappings must not depend on Comunica.',
          },
        ],
      }],
    },
  },
  {
    // Specific rules for NodeJS-specific files
    files: [
      '**/test/**/*.ts',
    ],
    rules: {
      'import/no-nodejs-modules': 'off',
      'ts/no-require-imports': 'off',
      'ts/no-var-requires': 'off',
    },
  },
  {
    // The config packages use an empty index.ts
    files: [
      'engines/config-*/lib/index.ts',
    ],
    rules: {
      'import/unambiguous': 'off',
    },
  },
  {
    // Some test files import 'jest-rdf' which triggers this
    // Some jest tests import '../../lib' which triggers this
    files: [
      '**/test/*-test.ts',
      '**/test/*-util.ts',
    ],
    rules: {
      'import/no-unassigned-import': 'off',
    },
  },
  {
    // Spec test engines
    files: [
      '**/spec/*.js',
    ],
    rules: {
      'import/extensions': 'off',
      'ts/no-var-requires': 'off',
      'ts/no-require-imports': 'off',
      'import/no-extraneous-dependencies': 'off',
    },
  },
  {
    files: [
      'eslint.config.js',
    ],
    rules: {
      'ts/no-var-requires': 'off',
      'ts/no-require-imports': 'off',
    },
  },
  {
    ignores: [
      // The engine bundles are auto-generated code
      'engines/*/engine-default.js',
      // Dev-only files that are not checked in
      '**/bintest/**',
      '**/componentsjs-error-state.json',
      'lerna.json',
      // Markdown files are not TypeScript and not included in tsconfig
      '**/*.md',
    ],
  },
]);
