const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
    settings: {
      // Mark Expo runtime modules as core modules for import/no-unresolved.
      'import/core-modules': ['expo-secure-store', 'expo-print', 'expo-sharing'],
    },
  },
]);
