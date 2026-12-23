import { ButtonProps, Tooltip, TooltipProps } from "antd";
import React from "react";

type Props = Omit<TooltipProps, "children"> & {
  children: React.ReactElement<ButtonProps>;
};

/**
 * A tooltip for a button which might be disabled.
 *
 * Disabled buttons don't pass on clicks or taps, so the tooltip that explains
 * why wouldn't show. Wrapping the button lets the wrapper receive them.
 */
const ButtonTooltip: React.FC<Props> = ({ children, ...props }) => (
  // eslint-disable-next-line react/jsx-props-no-spreading
  <Tooltip {...props}>
    {children.props.disabled ? (
      <span style={{ display: "inline-block", cursor: "not-allowed" }}>
        {React.cloneElement(children, {
          style: { ...children.props.style, pointerEvents: "none" },
        })}
      </span>
    ) : (
      children
    )}
  </Tooltip>
);

export default ButtonTooltip;
