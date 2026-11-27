/// <reference types="miniprogram-api-typings" />

export interface WxRequestTask {
  abort(): void;
}

export interface WxRequestSuccessResult {
  readonly data: unknown;
  readonly header: Record<string, string>;
  readonly statusCode: number;
}

export interface WxRequestFailResult {
  readonly errMsg?: string;
}

export interface WxRequestOptions {
  readonly data?: string | ArrayBuffer;
  fail(result: WxRequestFailResult): void;
  readonly header: Record<string, string>;
  readonly method: string;
  success(result: WxRequestSuccessResult): void;
  readonly url: string;
}

export interface WxRequestApi {
  request(options: WxRequestOptions): WxRequestTask;
}

interface FetchInit {
  readonly body?: string | ArrayBuffer | null;
  readonly headers?: HeadersInit;
  readonly method?: string;
  readonly signal?: AbortSignal | null;
}

export interface WeixinPolyfillTarget {
  AbortController?: typeof AbortController;
  fetch?: typeof fetch;
}

function isHeaders(value: HeadersInit): value is Headers {
  return typeof Headers !== "undefined" && value instanceof Headers;
}

function normalizeHeaders(headers?: HeadersInit): Record<string, string> {
  if (!headers) {
    return {};
  }
  if (isHeaders(headers)) {
    const normalized: Record<string, string> = {};
    headers.forEach((value, key) => {
      normalized[key] = value;
    });
    return normalized;
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return { ...headers };
}

function createFetchResponse(
  statusCode: number,
  data: unknown,
  header: Record<string, string>,
): Response {
  const headerMap = new Map(
    Object.entries(header).map(([key, value]) => [key.toLowerCase(), value]),
  );
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return {
    ok: statusCode >= 200 && statusCode < 300,
    status: statusCode,
    headers: {
      get(name: string): string | null {
        return headerMap.get(name.toLowerCase()) ?? null;
      },
    },
    async json(): Promise<unknown> {
      return JSON.parse(text) as unknown;
    },
    async text(): Promise<string> {
      return text;
    },
  } as Response;
}

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  if (typeof URL !== "undefined" && input instanceof URL) {
    return input.toString();
  }
  return "url" in input ? input.url : input.toString();
}

function createAbortError(): Error {
  const error = new Error("Request was cancelled");
  error.name = "AbortError";
  return error;
}

export function createWeixinFetch(request: WxRequestApi["request"]): typeof fetch {
  return (async (input: RequestInfo | URL, init: FetchInit = {}): Promise<Response> => {
    const signal = init.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }
    const headers = normalizeHeaders(init.headers);
    if (
      init.body !== null
      && init.body !== undefined
      && !Object.keys(headers).some((key) => key.toLowerCase() === "content-type")
    ) {
      headers["Content-Type"] = "application/json";
    }
    return await new Promise<Response>((resolve, reject) => {
      let settled = false;
      let task: WxRequestTask | undefined;
      let abortRequested = false;

      function finish(action: () => void): void {
        if (settled) {
          return;
        }
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        action();
      }

      function onAbort(): void {
        abortRequested = true;
        task?.abort();
        finish(() => reject(createAbortError()));
      }

      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) {
        onAbort();
        return;
      }
      try {
        task = request({
          url: resolveRequestUrl(input),
          method: (init.method ?? "GET").toUpperCase(),
          header: headers,
          ...(init.body !== null && init.body !== undefined ? { data: init.body } : {}),
          success(result) {
            finish(() => resolve(createFetchResponse(result.statusCode, result.data, result.header)));
          },
          fail(result) {
            finish(() => reject(new Error(result.errMsg ?? "wx.request failed")));
          },
        });
        if (abortRequested) {
          task.abort();
        }
      } catch (error: unknown) {
        finish(() => reject(error));
      }
    });
  }) as typeof fetch;
}

export function readWeixinRequestApi(): WxRequestApi {
  const candidate = (globalThis as { wx?: Partial<WxRequestApi> }).wx;
  if (!candidate?.request) {
    throw new Error("WeChat wx.request is unavailable.");
  }
  return candidate as WxRequestApi;
}

export function installWeixinFetch(
  target: WeixinPolyfillTarget = globalThis,
  request?: WxRequestApi["request"],
): boolean {
  if (typeof target.fetch === "function") {
    return false;
  }
  target.fetch = createWeixinFetch(request ?? readWeixinRequestApi().request);
  return true;
}

interface WeixinAbortSignal {
  aborted: boolean;
  addEventListener(type: "abort", listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

class DefaultWeixinAbortSignal implements WeixinAbortSignal {
  aborted = false;
  private readonly listeners = new Set<() => void>();

  addEventListener(_type: "abort", listener: () => void, options?: { once?: boolean }): void {
    if (options?.once) {
      const once = (): void => {
        this.removeEventListener("abort", once);
        listener();
      };
      this.listeners.add(once);
      return;
    }
    this.listeners.add(listener);
  }

  removeEventListener(_type: "abort", listener: () => void): void {
    this.listeners.delete(listener);
  }

  dispatchAbort(): void {
    this.aborted = true;
    for (const listener of [...this.listeners]) {
      listener();
    }
    this.listeners.clear();
  }
}

class DefaultWeixinAbortController {
  readonly signal = new DefaultWeixinAbortSignal();

  abort(): void {
    this.signal.dispatchAbort();
  }
}

export function installWeixinAbortController(target: WeixinPolyfillTarget = globalThis): boolean {
  if (typeof target.AbortController === "function") {
    return false;
  }
  target.AbortController = DefaultWeixinAbortController as unknown as typeof AbortController;
  return true;
}

export function installWeixinFetchRuntime(
  target: WeixinPolyfillTarget = globalThis,
  request?: WxRequestApi["request"],
): void {
  installWeixinAbortController(target);
  installWeixinFetch(target, request);
}
