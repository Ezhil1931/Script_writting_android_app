module.exports = function (api) {
  const isProd = api.env('production');
  api.cache.using(() => (isProd ? 'production' : 'development'));
  return {
    presets: [['babel-preset-expo', { reanimated: false }]],
    plugins: isProd
      ? [['transform-remove-console', { exclude: ['error'] }], 'react-native-worklets/plugin']
      : ['react-native-worklets/plugin'],
  };
};
