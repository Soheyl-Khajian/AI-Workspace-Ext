// src/ui/features/settings/SettingsPanel.tsx
// ------------------------------------------------------------
// SETTINGS PANEL (v0.13)
// ------------------------------------------------------------
// The extension's settings, in the window. Today: the theme (System,
// Light, Dark). Changes apply at once and are saved by the composition
// root through onChange; every tab follows.
// ------------------------------------------------------------

import { FloatingPanelShell } from "../../shared/FloatingPanelShell";
import type { Settings, Theme } from "./settings";

type Props = {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
};

const THEME_LABELS: Record<Theme, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

export function SettingsPanel({ settings, onChange }: Props) {
  return (
    <FloatingPanelShell title="Settings">
      <section className="aiw-settings-section">
        <h3 className="aiw-settings-heading">Appearance</h3>
        <div className="aiw-settings-row">
          <div className="aiw-settings-label">
            <span id="aiw-settings-theme">Theme</span>
            <span className="aiw-settings-hint">System follows your computer's light or dark mode.</span>
          </div>
          <div className="aiw-segmented" role="radiogroup" aria-labelledby="aiw-settings-theme">
            {(Object.keys(THEME_LABELS) as Theme[]).map((theme) => (
              <button
                type="button"
                key={theme}
                role="radio"
                aria-checked={settings.theme === theme}
                className={
                  settings.theme === theme
                    ? "aiw-segmented__option aiw-segmented__option--on"
                    : "aiw-segmented__option"
                }
                onClick={() => onChange({ theme })}
              >
                {THEME_LABELS[theme]}
              </button>
            ))}
          </div>
        </div>
      </section>
    </FloatingPanelShell>
  );
}
