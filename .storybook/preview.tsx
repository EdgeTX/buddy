import React from "react";
import "antd/dist/antd.variable.min.css";
import "../src/renderer/index.css";
import { ConfigProvider } from "antd";
import { I18nextProvider } from "react-i18next";
import type { Preview } from "@storybook/react-webpack5";
import i18n from "../src/test-utils/i18n";

const preview: Preview = {
  // Storybook 6 gave every component a Docs page; since 7 it is opt-in
  tags: ["autodocs"],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
  },
  decorators: [
    (Story) => (
      <I18nextProvider i18n={i18n}>
        <ConfigProvider>
          <Story />
        </ConfigProvider>
      </I18nextProvider>
    ),
  ],
};

export default preview;
