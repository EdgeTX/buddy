import { Checkbox, Dropdown, Select } from "antd";
import {
  CodeOutlined,
  SettingOutlined,
  TranslationOutlined,
} from "@ant-design/icons";
import React, { useState } from "react";
import { useSettings } from "renderer/settings";
import { useTranslation } from "react-i18next";
import languages from "renderer/i18n/languages";
import useIsoNames from "renderer/hooks/useIsoNames";

const SettingsMenu: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useSettings();
  const { t, i18n } = useTranslation();
  const availableLanguages = useIsoNames(languages);

  return (
    <Dropdown
      placement="bottomRight"
      trigger={["click"]}
      open={open}
      onOpenChange={(nextOpen, { source }) => {
        // Stay open when a setting is clicked
        if (source === "trigger") {
          setOpen(nextOpen);
        }
      }}
      arrow
      menu={{
        items: [
          {
            key: "expertMode",
            icon: <CodeOutlined />,
            label: (
              <Checkbox
                checked={settings.expertMode}
                onChange={(e) => setSettings({ expertMode: e.target.checked })}
              >
                {t(`Expert mode`)}
              </Checkbox>
            ),
          },
          {
            key: "language",
            icon: <TranslationOutlined />,
            label: (
              <Select
                style={{ width: "100%" }}
                value={i18n.language}
                onChange={(newLanguage) => {
                  void i18n.changeLanguage(newLanguage);
                }}
                options={availableLanguages.map(({ id, name }) => ({
                  value: id,
                  label: name,
                }))}
              />
            ),
          },
        ],
      }}
    >
      <SettingOutlined
        style={{ fontSize: "16px", color: "white" }}
        title={t(`settings`)}
      />
    </Dropdown>
  );
};

export default SettingsMenu;
