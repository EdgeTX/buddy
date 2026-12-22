import webpack from "webpack";
import type { StorybookConfig } from "@storybook/react-webpack5";

const config: StorybookConfig = {
  stories: ["../src/renderer/stories/**/*.stories.@(ts|tsx)"],
  addons: [
    "@storybook/addon-webpack5-compiler-swc",
    "@storybook/addon-links",
    "@storybook/addon-docs",
  ],
  staticDirs: ["../assets"],
  framework: {
    name: "@storybook/react-webpack5",
    options: {},
  },
  webpackFinal: (webpackConfig) => ({
    ...webpackConfig,

    resolve: {
      ...webpackConfig.resolve,
      modules: [...(webpackConfig.resolve?.modules ?? []), "./src"],
    },

    plugins: [
      ...(webpackConfig.plugins ?? []),
      new webpack.ProvidePlugin({
        process: "process/browser",
        Buffer: ["buffer", "Buffer"],
      }),
    ],
  }),
};

export default config;
