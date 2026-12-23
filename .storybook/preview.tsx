import "../src/shared/browserPolyfills";
import React from "react";
import "antd/dist/reset.css";
import "../src/renderer/index.css";
import { I18nextProvider } from "react-i18next";
import type { Preview } from "@storybook/react-vite";
import AntProvider from "../src/renderer/AntProvider";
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
        <AntProvider>
          <Story />
        </AntProvider>
      </I18nextProvider>
    ),
  ],
};

export default preview;
