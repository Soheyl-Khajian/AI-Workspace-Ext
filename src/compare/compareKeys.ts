// src/compare/compareKeys.ts
// ------------------------------------------------------------
// Storage keys shared by the Compare tab, the service worker and (in
// development builds) the chat tabs. Constants only, so importing this
// never bundles the Compare page into another context.
// ------------------------------------------------------------

/** chrome.storage.session: the prompt (and dev flag) for a new Compare tab. */
export const COMPARE_PROMPT_KEY = "aiw_compare_prompt";
/** chrome.storage.local: the user has seen the "this presses Send" note (D16). */
export const COMPARE_SEND_OK_KEY = "aiw_compare_send_ok";
/** chrome.storage.local, DEVELOPMENT BUILDS ONLY: the session, mirrored for the live test bench. */
export const DEV_COMPARE_MIRROR_KEY = "aiw_dev_compare";
/** The Compare tab's page, relative to the extension root. */
export const COMPARE_PAGE_PATH = "dist/compare/compare.html";
