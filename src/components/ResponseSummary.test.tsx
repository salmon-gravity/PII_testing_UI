import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AppSettings } from "../../shared/types";
import { RunTester } from "./RunTester";

const settings: AppSettings = {
  endpoints: {
    local: "http://localhost:8001",
    dev: "http://dev.gravity.ind.in:9098",
    custom: "",
  },
  retentionDays: null,
  maxStoredFileSizeWarningMb: 50,
  exportFormat: "json",
  hideRawJsonByDefault: false,
};

describe("RunTester", () => {
  it("shows a validation error when the user submits without selecting a file", async () => {
    render(
      <RunTester
        settings={settings}
        onOpenRun={() => {
          return;
        }}
        onOpenSettings={() => {
          return;
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send test" }));

    expect(await screen.findByText("Choose a file before sending a test run.")).toBeInTheDocument();
  });
});
