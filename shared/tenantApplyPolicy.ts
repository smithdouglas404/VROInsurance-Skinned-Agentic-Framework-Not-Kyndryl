export type TenantApplyOptions = { mode?: "overlay" | "replace"; confirmReset?: boolean; skipAi?: boolean };

/** Every caller (including import and background routes) must obey this guard. */
export function checkTenantApplyMode(hasExistingData: boolean, options: TenantApplyOptions = {}) {
  const fail = (message: string) => {
    throw Object.assign(new Error(message), { statusCode: 409 });
  };
  if (options.mode && !["overlay", "replace"].includes(options.mode)) fail("Unknown apply mode.");
  if (hasExistingData && !options.mode) fail("Existing tenant data found. Choose overlay or remove and start from zero.");
  if (options.mode === "replace" && options.confirmReset !== true) fail("Removing tenant data requires explicit confirmation.");
  return hasExistingData && options.mode === "overlay" ? "overlay" : "create-or-replace";
}
