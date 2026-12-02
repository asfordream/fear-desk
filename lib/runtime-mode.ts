/**
 * FearDesk runtime mode flags.
 * - Local workbench (default on Mac): full features (market overview, pre-trade advisor,
 *   post-trade review, Futu OpenD sync, watch rules, local monitor).
 * - Cloud dashboard (`NEXT_PUBLIC_RUNTIME_ENV=cloud` or `NEXT_PUBLIC_ENABLE_REVIEW=false`):
 *   read-only market overview + daily reports + release history; all private review/rules/
 *   broker/local-host features and public write actions are hidden.
 */
export const IS_CLOUD_MODE = process.env.NEXT_PUBLIC_RUNTIME_ENV === "cloud";

export const ENABLE_REVIEW =
  !IS_CLOUD_MODE && process.env.NEXT_PUBLIC_ENABLE_REVIEW !== "false";

export const ENABLE_LOCAL_WRITES = !IS_CLOUD_MODE;
