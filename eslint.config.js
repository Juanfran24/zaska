const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const noCrossScreenImports = {
  // También por ruta relativa: cada pantalla vive en una sola carpeta.
  regex: '^(@/screens/|\\.\\./)',
  message: 'Una pantalla no importa a otra: sube lo compartido a src/components o src/core.',
};

module.exports = defineConfig([
  globalIgnores(['.claude/**', '.expo/**', 'android/**', 'ios/**', 'dist/**']),
  expoConfig,
  {
    settings: { 'import/resolver': { typescript: true } },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'import/no-default-export': 'error',
      'import/no-cycle': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Recibe un RandomSource (src/core/random.ts) para que el azar sea testeable.',
        },
      ],
    },
  },
  {
    files: ['src/app/**/*.tsx'],
    rules: { 'import/no-default-export': 'off' },
  },
  {
    // La lógica pura se prueba y razona sin runtime nativo: solo puede importar de src/core.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!@/core/|\\./)',
              message: 'src/core es TypeScript puro: solo puede importar módulos de src/core.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/{screens,components,services,theme}/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [noCrossScreenImports] }] },
  },
]);
