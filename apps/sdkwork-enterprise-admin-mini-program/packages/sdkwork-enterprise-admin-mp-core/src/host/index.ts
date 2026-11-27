export interface MpSessionStorage {
  get(key: string): string | null;
  remove(key: string): void;
  set(key: string, value: string): void;
}

export interface MpPageHost {
  setData(data: Record<string, unknown>): void;
}

export interface MpNavigationHost {
  navigateTo(pagePath: string): void;
  reLaunch(pagePath: string): void;
}

export interface MpMediaFile {
  readonly name: string;
  readonly size: number;
  readonly type: string;
  readRange(offsetBytes: number, lengthBytes: number): Promise<ArrayBuffer>;
}

export interface MpMediaHost {
  chooseImage(): Promise<MpMediaFile>;
}

export interface MpWechatCodeHost {
  loginCode(): Promise<string>;
}
