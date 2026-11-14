// @ts-check

import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
    {
        ignores: [
            'dist/**',
            'coverage/**',
            'logs/**',
            'node_modules/**',
            'jest.config.js',
            'eslint.config.mjs',
            'tests/',
            'scripts/',
            '*.spec.ts',
        ],
    },
    {
        files: ['**/*.{js,ts}'],
        extends: [
            js.configs.recommended,
            tseslint.configs.recommendedTypeChecked,
        ],
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
        rules: {
            // 'no-console': 'error',
            'dot-notation': 'error',
        },
    },
)
