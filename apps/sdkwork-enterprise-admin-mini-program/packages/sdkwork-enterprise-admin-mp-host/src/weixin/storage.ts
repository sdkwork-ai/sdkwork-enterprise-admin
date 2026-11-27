/// <reference types="miniprogram-api-typings" />

import type { MpSessionStorage } from "@sdkwork/enterprise-admin-mp-core";

interface WeixinStorageApi {
  getStorageSync(key: string): unknown;
  removeStorageSync(key: string): void;
  setStorageSync(key: string, value: string): void;
}

export function readWeixinStorageApi(): WeixinStorageApi {
  const candidate = (globalThis as { wx?: Partial<WeixinStorageApi> }).wx;
  if (!candidate?.getStorageSync || !candidate.setStorageSync || !candidate.removeStorageSync) {
    throw new Error("WeChat storage APIs are unavailable.");
  }
  return candidate as WeixinStorageApi;
}

export function createWeixinSessionStorage(): MpSessionStorage {
  const storage = readWeixinStorageApi();
  return {
    get(key) {
      const value = storage.getStorageSync(key);
      return typeof value === "string" ? value : null;
    },
    remove(key) {
      storage.removeStorageSync(key);
    },
    set(key, value) {
      storage.setStorageSync(key, value);
    },
  };
}
