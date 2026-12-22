import type { Locale } from "antd/es/locale";
import languages from "./languages";

type Language = (typeof languages)[number];

export const languageToAntLocale: Record<
  Language,
  (() => Promise<{ default: Locale } | undefined>) | undefined
> = {
  en: () => Promise.resolve(undefined),
  zh: () => import("antd/locale/zh_CN"),
};

export const fetchAntLocale = async (
  language: string
): Promise<Locale | undefined> =>
  (await languageToAntLocale[language]?.())?.default;
