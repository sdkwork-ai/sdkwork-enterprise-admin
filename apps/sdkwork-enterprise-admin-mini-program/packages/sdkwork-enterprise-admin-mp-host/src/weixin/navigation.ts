/// <reference types="miniprogram-api-typings" />

import type { MpNavigationHost, MpWechatCodeHost } from "@sdkwork/enterprise-admin-mp-core";

export function createWeixinNavigationHost(): MpNavigationHost {
  return {
    navigateTo(pagePath) {
      wx.navigateTo({ url: `/${pagePath}` });
    },
    reLaunch(pagePath) {
      wx.reLaunch({ url: `/${pagePath}` });
    },
  };
}

export function createWeixinCodeHost(): MpWechatCodeHost {
  return {
    loginCode() {
      return new Promise((resolve, reject) => {
        wx.login({
          fail(error) {
            reject(new Error(error.errMsg));
          },
          success(result) {
            if (!result.code) {
              reject(new Error("WeChat login did not return a code."));
              return;
            }
            resolve(result.code);
          },
        });
      });
    },
  };
}
