/// <reference types="miniprogram-api-typings" />

export interface WeixinRuntimeStatus {
  runtimeReady: boolean;
  runtimeError: string;
  sdkworkProfileId: string;
}

interface WeixinAppInstance {
  readonly globalData: WeixinRuntimeStatus;
}

export function readWeixinRuntimeStatus(): WeixinRuntimeStatus {
  return getApp<WeixinAppInstance>().globalData;
}

export function markWeixinRuntimeStarting(): void {
  const status = readWeixinRuntimeStatus();
  status.runtimeReady = false;
  status.runtimeError = "";
}

export function markWeixinRuntimeReady(profileId: string): void {
  const status = readWeixinRuntimeStatus();
  status.runtimeReady = true;
  status.runtimeError = "";
  status.sdkworkProfileId = profileId;
}

export function markWeixinRuntimeFailed(message: string): void {
  const status = readWeixinRuntimeStatus();
  status.runtimeReady = false;
  status.runtimeError = message;
}
