import React from "react";
import { render, screen } from "@testing-library/react";
import AppVersion from "renderer/components/AppVersion";

const commit = "9a79ac5c8209215471280ab4902c9fd061108bd4";

describe("<AppVersion />", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("should show the version with a link to the commit it was built from", () => {
    vi.stubEnv("BUDDY_VERSION", "1.2.3");
    vi.stubEnv("BUDDY_COMMIT", commit);
    const { container } = render(<AppVersion />);

    expect(container).toHaveTextContent(/^v1\.2\.3 \(9a79ac5\)$/);
    expect(screen.getByRole("link", { name: "9a79ac5" })).toHaveAttribute(
      "href",
      `https://github.com/EdgeTX/buddy/commit/${commit}`
    );
  });

  it("should show only the version when the commit is unknown", () => {
    vi.stubEnv("BUDDY_VERSION", "1.2.3");
    vi.stubEnv("BUDDY_COMMIT", "");
    const { container } = render(<AppVersion />);

    expect(container).toHaveTextContent(/^v1\.2\.3$/);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("should show nothing when the version isn't set", () => {
    vi.stubEnv("BUDDY_VERSION", "");
    const { container } = render(<AppVersion />);

    expect(container).toBeEmptyDOMElement();
  });
});
