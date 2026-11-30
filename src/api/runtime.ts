import { ApplicationRuntime } from "./contracts";
import { ApiError } from "../domain/errors";

/* global __BUILD_MODE__ */

export async function createApplicationRuntime(): Promise<ApplicationRuntime> {
  if (__BUILD_MODE__ === "development") {
    const { createDevelopmentRuntime } = await import("./mock/runtime");
    return createDevelopmentRuntime();
  }
  throw new ApiError(
    503,
    "AUTH_NOT_CONFIGURED",
    "This M1 build is not connected to the Email Templates service. Real sign-in and API access are scheduled for M2."
  );
}
