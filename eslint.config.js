// https://docs.expo.dev/guides/using-eslint / 
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const config = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
]);

module.exports = config;
