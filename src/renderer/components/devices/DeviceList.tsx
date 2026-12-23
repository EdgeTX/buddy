import { UsbOutlined } from "@ant-design/icons";
import { Skeleton, Typography } from "antd";
import React from "react";
import { times } from "shared/tools";
import { ItemList } from "renderer/components/ItemList";
import SelectableItemList from "renderer/components/SelectableListItem";
import useIsMobile from "renderer/hooks/useIsMobile";
import { Device } from "./types";

type Props = {
  devices: Device[];
  loading?: boolean;
  selectedDeviceId?: string;
  onSelected?: (deviceId: string) => void;
  disabled?: boolean;
};

const DeviceList: React.FC<Props> = ({
  devices,
  onSelected,
  selectedDeviceId,
  loading,
  disabled,
}) => {
  const isMobile = useIsMobile();
  return (
    <ItemList
      $large
      style={{
        height: "100%",
        minWidth: !isMobile ? "350px" : undefined,
        opacity: disabled ? "0.5" : undefined,
        pointerEvents: disabled ? "none" : undefined,
      }}
    >
      {loading
        ? times(3).map((i) => (
            <li key={i}>
              <Skeleton active avatar paragraph={{ rows: 1 }} />
            </li>
          ))
        : devices.map((device) => (
            <SelectableItemList
              role="row"
              aria-selected={device.id === selectedDeviceId}
              key={device.id}
              onClick={() => {
                onSelected?.(device.id);
              }}
              stacked={isMobile}
              icon={<UsbOutlined style={{ fontSize: "24px" }} />}
              title={
                <Typography.Text>
                  {device.productName ??
                    `${device.vendorId}:${device.productId}`}
                </Typography.Text>
              }
              description={device.serialNumber ?? "-"}
              actions={[
                <Typography.Text type="secondary">
                  {device.vendorId}:{device.productId}
                </Typography.Text>,
              ]}
            />
          ))}
    </ItemList>
  );
};

export default DeviceList;
