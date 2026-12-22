import { setTwoToneColor } from "@ant-design/icons";
import { ConfigProvider } from "antd";
import type { Locale } from "antd/es/locale";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchAntLocale } from "./i18n/ant";
import theme, { PRIMARY } from "./theme";

// Two-tone icons don't follow the theme
setTwoToneColor(PRIMARY);

// Pop-ups opened with `message.…` or `Modal.…` render outside of the app, so
// they don't get the theme from the provider below
ConfigProvider.config({
  holderRender: (children) => (
    <ConfigProvider theme={theme}>{children}</ConfigProvider>
  ),
});

const AntProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [locale, setLocale] = useState<Locale>();
  const { i18n } = useTranslation();
  useEffect(() => {
    let cancelled = false;
    void fetchAntLocale(i18n.language)
      .then((l) => {
        if (cancelled) {
          return;
        }
        setLocale(l);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [i18n.language]);
  return (
    <ConfigProvider locale={locale} theme={theme}>
      {children}
    </ConfigProvider>
  );
};

export default AntProvider;
