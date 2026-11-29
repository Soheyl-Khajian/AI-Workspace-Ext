// src/storage/storageTransport.ts
// ------------------------------------------------------------
// STORAGE TRANSPORT
// ------------------------------------------------------------
//
// Responsibility:
// - the one seam between the storage client and whatever answers
//   it: chrome.runtime messaging in the extension, an in-process
//   call to storageServer in tests
//
// Kept in its own module (not in index.ts) so tests that vi.mock
// the storage client do not also mock away the transport.
// ------------------------------------------------------------

import type { StorageCallMessage } from "../background/messages";
import type { StorageCallResponse } from "./storageServer";

export type StorageTransport = (
  message: StorageCallMessage,
) => Promise<StorageCallResponse | undefined>;

const chromeTransport: StorageTransport = async (message) => {
  try {
    return (await chrome.runtime.sendMessage(message)) as
      | StorageCallResponse
      | undefined;
  } catch {
    // Typically "Extension context invalidated": the extension was
    // reloaded or updated and this page still runs the old script.
    throw new Error(
      "Couldn't reach the extension. If it was just updated, reload this page.",
    );
  }
};

let transport: StorageTransport = chromeTransport;

export function getStorageTransport(): StorageTransport {
  return transport;
}

/** Test seam: replace the transport (pass nothing to restore chrome's). */
export function setStorageTransport(next?: StorageTransport): void {
  transport = next ?? chromeTransport;
}
