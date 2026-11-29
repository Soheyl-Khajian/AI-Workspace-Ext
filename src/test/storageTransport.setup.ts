// src/test/storageTransport.setup.ts
// ------------------------------------------------------------
// VITEST SETUP: IN-PROCESS STORAGE TRANSPORT
// ------------------------------------------------------------
//
// In the extension, the storage client (src/storage/index.ts) talks
// to the service worker over chrome.runtime messaging. Tests have no
// service worker, so this setup file points the client straight at
// storageServer in the same process.
//
// Both the message and the response go through a JSON round trip,
// because that is what Chrome's messaging does: anything that would
// not survive the real transport (undefined in arrays, class
// instances, functions) fails here too instead of only in Chrome.
// ------------------------------------------------------------

import { setStorageTransport } from "../storage/storageTransport";
import { handleStorageCall } from "../storage/storageServer";

const jsonRoundTrip = <T>(value: T): T => JSON.parse(JSON.stringify(value));

setStorageTransport(async (message) => {
  const sent = jsonRoundTrip(message);
  const response = await handleStorageCall(sent.op, sent.args);
  return jsonRoundTrip(response);
});
