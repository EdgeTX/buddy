import type { ThemeConfig } from "antd";

export const PRIMARY = "#1890ff";
const NAVY = "#001529";

/**
 * Keeps the look Buddy had with antd 4. Remove these settings to switch to
 * antd's own current style.
 */
const theme: ThemeConfig = {
  token: {
    colorPrimary: PRIMARY,
    colorInfo: PRIMARY,
    colorLink: PRIMARY,
    colorText: "rgba(0, 0, 0, 0.85)",
    colorTextHeading: "rgba(0, 0, 0, 0.85)",
    colorBgLayout: "#f0f2f5",
    borderRadius: 2,
    borderRadiusXS: 2,
    borderRadiusSM: 2,
    borderRadiusLG: 2,
    wireframe: true,
  },
  components: {
    Alert: {
      withDescriptionPadding: 15,
    },
    Layout: {
      headerBg: NAVY,
      headerPadding: "0 50px",
    },
    Menu: {
      itemMarginInline: 0,
      itemPaddingInline: 20,
      darkItemBg: NAVY,
      darkItemSelectedBg: PRIMARY,
    },
    Select: {
      optionSelectedBg: "#e6f7ff",
    },
  },
};

export default theme;
