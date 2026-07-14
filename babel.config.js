module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      // babel-preset-expo must stay pinned to the SDK's major (54.x): newer
      // majors target newer Hermes and stop lowering #private class syntax,
      // which SDK 54's Hermes cannot parse.
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
  };
};
