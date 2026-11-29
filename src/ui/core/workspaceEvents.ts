// src/ui/core/workspaceEvents.ts
// ------------------------------------------------------------
// WORKSPACE EVENTS
// ------------------------------------------------------------
//
// Document-level event the floating controller listens for to
// reload projects and items from storage. Dispatched when the
// workspace changed outside this tab's own UI actions:
// - another tab committed a change (WORKSPACE_CHANGED from the
//   service worker, translated by bootstrap)
// - the legacy migration added records
//
// It is NOT a mutation announcement: auto-backup listens to the
// storage mutation bus, never to this event.
// ------------------------------------------------------------

export const WORKSPACE_CHANGED_EVENT = "aiw:workspace-changed";
