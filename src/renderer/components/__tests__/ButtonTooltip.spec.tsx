import React from "react";
import { Button } from "antd";
import { fireEvent, render, screen } from "@testing-library/react";
import ButtonTooltip from "renderer/components/ButtonTooltip";

describe("<ButtonTooltip />", () => {
  it("should show the tooltip when a disabled button is clicked", async () => {
    render(
      <ButtonTooltip trigger="click" title="Not supported">
        <Button disabled>Press me</Button>
      </ButtonTooltip>
    );

    const button = screen.getByRole("button", { name: "Press me" });
    expect(button).toBeDisabled();
    // The browser sends the click to the wrapper, not the disabled button
    expect(button).toHaveStyle({ pointerEvents: "none" });
    expect(screen.queryByRole("tooltip")).toBeFalsy();

    fireEvent.click(button);

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Not supported"
    );
  });

  it("should leave an enabled button clickable", () => {
    const onClick = vitest.fn();
    render(
      <ButtonTooltip title="Hint">
        <Button onClick={onClick}>Press me</Button>
      </ButtonTooltip>
    );

    const button = screen.getByRole("button", { name: "Press me" });
    expect(button).not.toHaveStyle({ pointerEvents: "none" });

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalled();
  });
});
