import { ENTERPRISE_ADMIN_MP_APP_MESSAGES } from "./en-US/enterprise/admin/app";
import { ENTERPRISE_ADMIN_MP_COMMON_MESSAGES } from "./en-US/enterprise/admin/common";
import { ENTERPRISE_ADMIN_MP_COMPONENTS_MESSAGES } from "./en-US/enterprise/admin/components";
import { ENTERPRISE_ADMIN_MP_FILES_MESSAGES } from "./en-US/enterprise/admin/files";
import { ENTERPRISE_ADMIN_MP_LOGIN_MESSAGES } from "./en-US/enterprise/admin/login";
import { ENTERPRISE_ADMIN_MP_OVERVIEW_MESSAGES } from "./en-US/enterprise/admin/overview";

export const ENTERPRISE_ADMIN_MP_MESSAGES = {
  ...ENTERPRISE_ADMIN_MP_APP_MESSAGES,
  ...ENTERPRISE_ADMIN_MP_COMMON_MESSAGES,
  ...ENTERPRISE_ADMIN_MP_COMPONENTS_MESSAGES,
  ...ENTERPRISE_ADMIN_MP_FILES_MESSAGES,
  ...ENTERPRISE_ADMIN_MP_LOGIN_MESSAGES,
  ...ENTERPRISE_ADMIN_MP_OVERVIEW_MESSAGES,
} as const;

export function mpMessage(key: string): string {
  const value: unknown = Reflect.get(ENTERPRISE_ADMIN_MP_MESSAGES, key);
  return typeof value === "string" ? value : key;
}
