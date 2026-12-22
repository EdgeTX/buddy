import React from "react";
import { Layout, Menu, Typography } from "antd";
import { Link, useLocation } from "react-router-dom";
import styled from "styled-components";
import { ArrowRightOutlined, GithubOutlined } from "@ant-design/icons";
import { Trans, useTranslation } from "react-i18next";
import EdgeTxIcon from "./assets/logo.webp";
import AppVersion from "./components/AppVersion";
import WindowsNav from "./components/WindowsNav";
import useIsMobile from "./hooks/useIsMobile";
import { useSettings } from "./settings";
import SettingsMenu from "./components/SettingsMenu";
import useIsWide from "./hooks/useIsWide";

const { Header, Content, Footer } = Layout;

const DragableHeader = styled(Header)`
  -webkit-app-region: drag;
  -webkit-user-select: none;
  user-select: none;
  width: 100%;

  // In largers windows we can use flex here
  @media screen and (min-width: 800px) {
    display: flex;
    padding-right: 0;
  }

  li {
    -webkit-app-region: no-drag;
  }
`;

const MainLayout = styled(Layout)`
  min-height: 100%;
  display: flex;
  flex-direction: column;
`;

const FooterElements = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding-left: 16px;
  padding-right: 16px;
  text-align: center;

  @media screen and (max-width: 800px) {
    justify-content: center;
    gap: 16px;
  }
`;

const MenuIcons = styled.div`
  -webkit-app-region: no-drag;
  display: flex;
  flex-direction: row;
  justify-content: center;
  align-items: center;
  padding-right: 32px;
  line-height: normal;

  > * {
    padding-left: 16px;
    padding-right: 16px;
  }
`;

// TODO: use this if we want the menu labels to spill over multiple lines
// const MenuLabel = styled.div`
//   white-space: normal;
//   width: 64px;
//   line-height: initial;
//   text-align: center;
//   display: flex;
//   justify-content: center;
//   align-items: center;
//   // Height of top-bar
//   height: 64px;
// `;

type Props = {
  macFrameless?: boolean;
  windowsFrameless?: boolean;
};

export const BaseLayout: React.FC<{
  headerContents?: React.ReactNode;
  mainContents?: React.ReactNode;
  footerContents?: React.ReactNode;
}> = ({ headerContents, mainContents, footerContents }) => {
  const isMobile = useIsMobile();
  const isWide = useIsWide();

  return (
    <MainLayout
      style={{
        height: !isMobile ? "100%" : undefined,
      }}
    >
      <DragableHeader
        style={isMobile ? { padding: "0", paddingLeft: "16px" } : undefined}
      >
        {headerContents}
      </DragableHeader>
      <Content
        className="site-layout"
        style={{
          padding: isWide ? "16px 50px" : undefined,
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          className="site-layout-background"
          style={{
            padding: 24,
            minHeight: "100%",
            height: !isMobile ? "100%" : undefined,
            display: "flex",
            flex: 1,
            flexDirection: "column",
          }}
        >
          {mainContents}
        </div>
      </Content>
      <Footer
        style={{
          padding: "8px",
          minHeight: "38px",
          backgroundColor: "var(--ant-color-primary-bg)",
          position: "sticky",
          bottom: 0,
        }}
      >
        <FooterElements>{footerContents}</FooterElements>
      </Footer>
    </MainLayout>
  );
};

const AppLayout: React.FC<React.PropsWithChildren<Props>> = ({
  children,
  macFrameless,
  windowsFrameless,
}) => {
  const isMobile = useIsMobile();
  const location = useLocation();
  const [settings] = useSettings();
  const { t } = useTranslation();

  return (
    <BaseLayout
      headerContents={
        <>
          <div
            style={{
              float: "left",
              marginRight: macFrameless ? "8px" : "16px",
              width: macFrameless ? "132px" : "150px",
              height: "100%",
              marginLeft: macFrameless ? "32px" : undefined,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                height: "100%",
              }}
            >
              <img
                alt="edgetx-logo"
                src={EdgeTxIcon} // eslint-disable-line @typescript-eslint/no-unsafe-assignment
                style={{ height: "40px", marginRight: "8px" }}
              />
              <Typography.Title
                level={3}
                style={{ color: "white", marginBottom: 0 }}
              >
                Buddy
              </Typography.Title>
            </div>
          </div>
          <Menu
            theme="dark"
            mode="horizontal"
            selectedKeys={[location.pathname.split("/")[1] as string]}
            style={{ flex: 1, minWidth: 0, boxShadow: "none" }}
            items={[
              {
                key: "flash",
                label: <Link to="/flash">{t(`Radio firmware`)}</Link>,
              },
              {
                key: "backup",
                label: <Link to="/backup">{t(`Radio backup`)}</Link>,
              },
              {
                key: "sdcard",
                label: <Link to="/sdcard">{t(`SD Card content`)}</Link>,
              },
              ...(settings.expertMode
                ? [
                    {
                      key: "dev",
                      label: <Link to="/dev">{t(`Dev tools`)}</Link>,
                    },
                  ]
                : []),
            ]}
          />
          <MenuIcons style={{ paddingRight: windowsFrameless ? 0 : undefined }}>
            <a
              target="_blank"
              href="https://github.com/EdgeTX"
              rel="noreferrer"
            >
              <GithubOutlined style={{ color: "white", fontSize: "16px" }} />
            </a>
            <SettingsMenu />
          </MenuIcons>
          {windowsFrameless && <WindowsNav />}
        </>
      }
      mainContents={children}
      footerContents={
        <>
          {!isMobile && (
            <div>
              <Trans t={t}>
                Built with ♥ by the EdgeTX contributors -{" "}
                <a
                  target="_blank"
                  href="https://github.com/EdgeTX/buddy"
                  rel="noreferrer"
                >
                  source
                </a>
              </Trans>
            </div>
          )}
          <AppVersion />
          <div>
            <Trans t={t}>
              Donate and support EdgeTX development{" "}
              <a
                target="_blank"
                href="https://opencollective.com/edgetx"
                rel="noreferrer"
              >
                <ArrowRightOutlined />
              </a>
            </Trans>
          </div>
        </>
      }
    />
  );
};

export default AppLayout;
