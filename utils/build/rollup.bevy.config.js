import path from 'node:path';
import MagicString from 'magic-string';

const corePath = path.resolve( 'src/Three.Core.js' );

function header() {

	return {

		renderChunk( code ) {

			code = new MagicString( code );

			code.prepend( `/**
 * @license
 * Copyright 2010-2026 Three.js Authors
 * SPDX-License-Identifier: MIT
 */\n` );

			return {
				code: code.toString(),
				map: code.generateMap()
			};

		}

	};

}

/**
 * Bundles `src/Three.Bevy.js` into `build/three.bevy.js`, keeping
 * `./three.core.js` external so upstream Rollup configs stay untouched.
 *
 * @type {Array<import('rollup').RollupOptions>}
 */
export default [
	{
		input: {
			'three.bevy.js': 'src/Three.Bevy.js'
		},
		external: ( id, importer ) => {

			if ( ! importer ) return false;

			return path.resolve( path.dirname( importer ), id ) === corePath;

		},
		plugins: [
			header()
		],
		preserveEntrySignatures: 'allow-extension',
		output: [
			{
				format: 'esm',
				dir: 'build',
				minifyInternalExports: false,
				entryFileNames: '[name]',
				paths: ( id ) => path.resolve( id ) === corePath ? './three.core.js' : id
			}
		]
	}
];
