/// <reference types="miniprogram-api-typings" />

import type { MpMediaFile, MpMediaHost } from "@sdkwork/enterprise-admin-mp-core";

interface WeixinTempFile {
  readonly filePath: string;
  readonly size: number;
}

interface WeixinChooseMediaResult {
  readonly tempFiles: WeixinTempFile[];
}

function resolveMimeType(filePath: string): string {
  const normalized = filePath.toLowerCase();
  if (normalized.endsWith(".png")) return "image/png";
  if (normalized.endsWith(".jpg") || normalized.endsWith(".jpeg")) return "image/jpeg";
  if (normalized.endsWith(".webp")) return "image/webp";
  if (normalized.endsWith(".gif")) return "image/gif";
  return "application/octet-stream";
}

function readFile(filePath: string, position?: number, length?: number): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath,
      ...(position !== undefined ? { position } : {}),
      ...(length !== undefined ? { length } : {}),
      fail(result) {
        reject(new Error(result.errMsg));
      },
      success(result) {
        if (typeof result.data === "string") {
          reject(new Error("WeChat returned text instead of binary file data."));
          return;
        }
        resolve(result.data);
      },
    });
  });
}

export function createWeixinMediaHost(): MpMediaHost {
  return {
    async chooseImage() {
      const result = await new Promise<WeixinChooseMediaResult>((resolve, reject) => {
        wx.chooseMedia({
          count: 1,
          mediaType: ["image"],
          sizeType: ["original"],
          fail(error) {
            reject(new Error(error.errMsg));
          },
          success(result) {
            resolve({
              tempFiles: result.tempFiles.map((file) => ({
                filePath: file.tempFilePath,
                size: file.size,
              })),
            });
          },
        });
      });
      const file = result.tempFiles[0];
      if (!file) {
        throw new Error("No image was selected.");
      }
      const name = file.filePath.split("/").pop() || "upload.image";
      return {
        name,
        size: file.size,
        type: resolveMimeType(name),
        async readRange(offsetBytes, lengthBytes) {
          const position = Math.max(0, Math.min(offsetBytes, file.size));
          const readLength = Math.max(0, Math.min(lengthBytes, file.size - position));
          if (readLength === 0) {
            return new ArrayBuffer(0);
          }
          return readFile(file.filePath, position, readLength);
        },
      };
    },
  };
}
