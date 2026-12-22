require("ts-node").register({
  compilerOptions: {
    module: "commonjs",
    // The base config's "bundler" resolution only works with ES modules
    moduleResolution: "node10",
    baseUrl: "./src",
  },
  transpileOnly: true,
});
module.exports = require("./src/shared/backend/graph").schema;
