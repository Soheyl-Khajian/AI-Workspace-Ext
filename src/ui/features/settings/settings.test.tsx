// src/ui/features/settings/settings.test.tsx
/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_SETTINGS, parseSettings } from "./settings";
import { SettingsPanel } from "./SettingsPanel";

afterEach(cleanup);

describe("parseSettings", () => {
  it("keeps valid values and defaults the rest", () => {
    expect(parseSettings({ theme: "dark" })).toEqual({ theme: "dark" });
    expect(parseSettings({ theme: "neon" })).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(undefined)).toEqual({ theme: "system" });
    expect(parseSettings("junk")).toEqual({ theme: "system" });
  });
});

describe("SettingsPanel", () => {
  it("shows the chosen theme and reports a new choice", () => {
    const onChange = vi.fn();
    render(<SettingsPanel settings={{ theme: "system" }} onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "System" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(onChange).toHaveBeenCalledWith({ theme: "light" });
  });
});
