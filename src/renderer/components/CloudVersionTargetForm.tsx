import {
  DownOutlined,
  InfoCircleOutlined,
  MinusCircleOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Button, Checkbox, Divider, Dropdown, Form, Select } from "antd";
import type { FormListFieldData } from "antd";
import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Flags, SelectedFlags } from "shared/backend/types";

type VersionFilters = {
  includePrereleases: boolean;
};

type FormItem = {
  selectedId?: string;
  available?: { id: string; name: string }[];
  loading?: boolean;
  error?: boolean;
  tooltip?: string;
  placeholder?: string;
};

type Props = {
  onChanged?: (values: {
    version?: string;
    target?: string;
    filters: VersionFilters;
    selectedFlags?: SelectedFlags;
  }) => void;
  updateSelectedFlags: (newSelectedFlags: SelectedFlags) => void;
  updateFilters: (newFilters: VersionFilters) => void;
  disabled?: boolean;
  filters: VersionFilters;
  versions: FormItem;
  targets: FormItem;
  flags?: Flags;
  selectedFlags?: SelectedFlags;
};

const CloudVersionTargetForm: React.FC<Props> = ({
  onChanged,
  updateSelectedFlags,
  updateFilters,
  disabled,
  filters,
  versions,
  targets,
  flags,
  selectedFlags,
}) => {
  const { t } = useTranslation("flashing");
  const enableAddFlag = (selectedFlags?.length ?? 0) < (flags?.length ?? 0);

  // remove selected flag if it's not in the flags anymore
  useEffect(() => {
    if (!flags || !selectedFlags) return;

    const flagIds = new Set(flags.map((flag) => flag.id));
    const newSelectedFlags = selectedFlags.filter(
      (flag) => !flag.name || flagIds.has(flag.name)
    );
    if (newSelectedFlags.length !== selectedFlags.length) {
      updateSelectedFlags(newSelectedFlags);
    }
  }, [flags, selectedFlags, updateSelectedFlags]);

  return (
    <Form
      layout="vertical"
      onValuesChange={(_, values) => {
        onChanged?.({ ...values, filters } as Parameters<typeof onChanged>[0]);
      }}
      fields={Object.entries({
        version: versions.selectedId,
        target: targets.selectedId,
        selectedFlags,
      }).map(([key, value]) => ({ name: [key], value }))}
      size="large"
    >
      <Form.Item
        label={t(`Firmware version`)}
        name="version"
        tooltip={
          versions.tooltip
            ? {
                title: versions.tooltip,
                icon: <InfoCircleOutlined />,
              }
            : versions.tooltip
        }
        help={
          versions.error ? (
            t(`Could not load releases`)
          ) : (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <VersionFiltersDropdown
                filters={filters}
                updateFilters={updateFilters}
              />
            </div>
          )
        }
        validateStatus={versions.error ? "error" : undefined}
        required
      >
        <Select
          value={versions.selectedId}
          allowClear={false}
          placeholder={
            versions.loading
              ? t(`Loading releases...`)
              : versions.placeholder ?? t(`Select firmware version`)
          }
          loading={versions.loading}
          virtual={process.env.NODE_ENV !== "test"}
          disabled={!!versions.error || disabled}
        >
          {versions.available?.map((r) => (
            <Select.Option key={r.id} value={r.id}>
              {r.name}
            </Select.Option>
          ))}
        </Select>
      </Form.Item>
      <Form.Item
        label={t(`Radio model`)}
        name="target"
        tooltip={
          targets.tooltip
            ? {
                title: t(`The type of radio you want to flash`),
                icon: <InfoCircleOutlined />,
              }
            : undefined
        }
        help={targets.error ? t(`Could not load targets`) : undefined}
        required
        validateStatus={targets.error ? "error" : undefined}
      >
        <Select
          value={targets.selectedId}
          showSearch={{ optionFilterProp: "children" }}
          allowClear={false}
          loading={targets.loading}
          virtual={process.env.NODE_ENV !== "test"}
          disabled={
            !versions.selectedId ||
            !!targets.error ||
            !!targets.loading ||
            disabled
          }
          placeholder={
            !versions.selectedId
              ? t(`Select firmware to see available models`)
              : versions.placeholder ?? t(`Select radio model`)
          }
          notFoundContent={null}
        >
          {targets.available?.map((tar) => (
            <Select.Option key={tar.id} value={tar.id}>
              {tar.name}
            </Select.Option>
          ))}
        </Select>
      </Form.Item>

      <Divider />

      <Form.List name="selectedFlags" initialValue={selectedFlags}>
        {(fields, { add }) => (
          <Form.Item label={t(`Flags`)}>
            {fields.map((value, index) => (
              <div key={value.key}>
                <FormTag
                  {...{
                    value,
                    index,
                    flags,
                    selectedFlags,
                    updateSelectedFlags,
                  }}
                />
              </div>
            ))}

            {enableAddFlag ? (
              <Form.Item>
                <Button
                  type="dashed"
                  onClick={() => add({ flag: undefined, value: undefined })}
                  block
                  icon={<PlusOutlined />}
                >
                  {t("Add flag")}
                </Button>
              </Form.Item>
            ) : null}
          </Form.Item>
        )}
      </Form.List>
    </Form>
  );
};

const VersionFiltersDropdown: React.FC<{
  filters: VersionFilters;
  updateFilters: (newFilters: VersionFilters) => void;
}> = ({ filters, updateFilters }) => {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation("flashing");

  const filterNames: Record<keyof VersionFilters, string> = {
    includePrereleases: t(`Include pre-releases`),
  };

  return (
    <Dropdown
      open={open}
      trigger={["click"]}
      onOpenChange={(nextOpen, { source }) => {
        // Stay open when an option is clicked
        if (source === "trigger") {
          setOpen(nextOpen);
        }
      }}
      menu={{
        items: (
          Object.entries(filters) as [keyof VersionFilters, boolean][]
        ).map(([key, value]) => ({
          key,
          label: (
            <Checkbox
              checked={value}
              onChange={(e) =>
                updateFilters({ ...filters, [key]: e.target.checked })
              }
            >
              {filterNames[key]}
            </Checkbox>
          ),
        })),
      }}
    >
      <Button type="link" size="small" onClick={(e) => e.preventDefault()}>
        {t(`Filters`)} <DownOutlined style={{ fontSize: "10px" }} />
      </Button>
    </Dropdown>
  );
};

// Natural order, so e.g. "X9" sorts before "X10"
const naturalCompare = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

type FormTagProps = {
  value: FormListFieldData;
  flags?: Flags;
  selectedFlags?: SelectedFlags;
  updateSelectedFlags: (newSelectedFlags: SelectedFlags) => void;
};

const FormTag: React.FC<FormTagProps> = ({
  value,
  flags,
  selectedFlags,
  updateSelectedFlags,
}) => {
  const currentFlag = selectedFlags?.at(value.key)?.name;
  const currentValue = selectedFlags?.at(value.key)?.value;
  const { t } = useTranslation("flashing");

  const selectedFlagsName = new Set(selectedFlags?.map((flag) => flag.name));
  const flagNames =
    flags
      ?.filter((flag) => !selectedFlagsName.has(flag.id))
      .map((flag) => flag.id)
      .sort(naturalCompare)
      .map((id) => ({ name: id, value: id })) ?? [];

  const unfilteredFlagValues = useMemo(
    () => flags?.find((flag) => flag.id === currentFlag)?.values ?? [],
    [flags, currentFlag]
  );

  // remove duplicates
  const flagValuesSet = useMemo(
    () => new Set(unfilteredFlagValues),
    [unfilteredFlagValues]
  );
  const flagValues = [...flagValuesSet]
    .sort(naturalCompare)
    .map((flagValue) => ({ name: flagValue, value: flagValue }));

  // reset the flag value if the target or flag name doesn't support it
  useEffect(() => {
    if (!currentValue || flagValuesSet.size === 0) return;
    if (!flagValuesSet.has(currentValue)) {
      const newSelectedFlags = selectedFlags.map((flag) => ({
        name: flag.name,
        value: flag.value === currentValue ? undefined : flag.value,
      }));
      updateSelectedFlags(newSelectedFlags);
    }
  }, [flagValuesSet, currentValue, selectedFlags, updateSelectedFlags]);

  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, width: "100%" }}>
        <Form.Item
          style={{ width: "50%" }}
          name={[value.name, "name"]}
          rules={[{ required: true, message: t("Missing flag") }]}
        >
          <Select showSearch placeholder={t("Flag")} options={flagNames} />
        </Form.Item>

        <Form.Item
          style={{ width: "50%" }}
          name={[value.name, "value"]}
          rules={[{ required: true, message: t("Missing value") }]}
        >
          <Select showSearch placeholder={t("Value")} options={flagValues} />
        </Form.Item>
      </div>
      <MinusCircleOutlined
        onClick={() => {
          const newSelectedFlags = selectedFlags?.filter(
            (_, i) => value.key !== i
          );
          updateSelectedFlags(newSelectedFlags ?? []);
        }}
        style={{ fontSize: "1.15rem", transform: "translate(0, 4px)" }}
      />
    </div>
  );
};

export default CloudVersionTargetForm;
