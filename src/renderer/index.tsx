import "shared/browserPolyfills";
import "antd/dist/reset.css";
import "./index.css";
import React, { Suspense } from "react";
import { createRoot } from "react-dom/client";
import { ApolloProvider } from "@apollo/client/react";
import { message } from "antd";
import { I18nextProvider } from "react-i18next";
import client from "./gql/client";
import App from "./App";
import AntProvider from "./AntProvider";
import i18n from "./i18n/config";
import { BaseLayout } from "./Layout";

message.config({
  top: 64,
});

createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Suspense fallback={<BaseLayout />}>
      <I18nextProvider i18n={i18n}>
        <AntProvider>
          <ApolloProvider client={client}>
            <App />
          </ApolloProvider>
        </AntProvider>
      </I18nextProvider>
    </Suspense>
  </React.StrictMode>
);
