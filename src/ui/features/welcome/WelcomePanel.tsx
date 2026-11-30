// src/ui/features/welcome/WelcomePanel.tsx
// ------------------------------------------------------------
// FIRST-RUN WELCOME PANEL (v0.12)
// ------------------------------------------------------------
// What the extension is for, in three steps, plus the shortcuts and
// a choice: a sample project to try things with, or an empty start.
// ------------------------------------------------------------

import { FloatingPanelShell } from "../../shared/FloatingPanelShell";
import type { WelcomeController } from "./welcomeController";

type Props = { welcomeController: WelcomeController };

const STEPS = [
  {
    title: "Save from any chat",
    text: "Hover a reply on ChatGPT, Claude or Gemini and click Save. Or select text and press Alt+Shift+S.",
  },
  {
    title: "Organize",
    text: "Keep things in projects. Pin what defines a project and write its instructions.",
  },
  {
    title: "Reuse anywhere",
    text: "Tick items and the context pack at the bottom of the window fills up. Insert it into this chat, or start a new chat in ChatGPT, Claude or Gemini with it already in the prompt box.",
  },
];

const SHORTCUTS = [
  ["Alt+Shift+O", "Open or close the workspace"],
  ["Alt+Shift+S", "Save the selected text"],
  ["Alt+Shift+L", "Put the current project's pack in this chat"],
];

export function WelcomePanel({ welcomeController }: Props) {
  return (
    <FloatingPanelShell
      title="Welcome to AI Workspace"
      bodyClassName="aiw-welcome-body"
      footer={
        <div className="aiw-welcome-actions">
          <button
            type="button"
            className="aiw-welcome-sample"
            onClick={() => void welcomeController.createSampleProject()}
          >
            Create a sample project
          </button>
          <button
            type="button"
            className="aiw-welcome-empty"
            onClick={() => welcomeController.startEmpty()}
          >
            Start empty
          </button>
        </div>
      }
    >
      <p className="aiw-welcome-lead">
        One project memory for ChatGPT, Claude and Gemini. Everything stays in
        your browser.
      </p>
      <ol className="aiw-welcome-steps">
        {STEPS.map((step, index) => (
          <li key={step.title} className="aiw-welcome-step">
            <span className="aiw-welcome-step-number">{index + 1}</span>
            <span>
              <strong>{step.title}.</strong> {step.text}
            </span>
          </li>
        ))}
      </ol>
      <dl className="aiw-welcome-shortcuts">
        {SHORTCUTS.map(([keys, what]) => (
          <div key={keys} className="aiw-welcome-shortcut">
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
      <p className="aiw-welcome-note">
        Shortcuts can be changed at chrome://extensions/shortcuts.
      </p>
    </FloatingPanelShell>
  );
}
