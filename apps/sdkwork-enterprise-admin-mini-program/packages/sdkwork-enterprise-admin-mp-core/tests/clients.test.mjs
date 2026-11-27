import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { createMpSdkClients } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/sdk/clients.ts", import.meta.url)),
);

test("IAM and Drive clients share one token manager and the Drive uploader facade", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    requests.push({
      url: String(input),
      accessToken: new Headers(init?.headers).get("Access-Token"),
      authToken: new Headers(init?.headers).get("Authorization"),
    });
    return new Response(JSON.stringify({ code: 0, data: {} }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const clients = createMpSdkClients({
      accessToken: "public.application.token",
      apiBaseUrl: "https://api.example.test",
      deploymentProfile: "standalone",
      environment: "development",
      profileId: "standalone.development",
    });
    assert.equal(typeof clients.drive.uploader?.uploadAttachment, "function");
    clients.tokenManager.setTokens({ accessToken: "shared.access", authToken: "shared.auth" });
    await clients.iam.http.get("/test/iam");
    await clients.drive.http.get("/test/drive");
    assert.equal(requests.length, 2);
    for (const request of requests) {
      assert.equal(request.accessToken, "shared.access");
      assert.equal(request.authToken, "Bearer shared.auth");
    }
    clients.tokenManager.setAccessToken("rotated.access");
    await clients.drive.http.get("/test/rotated");
    assert.equal(requests[2]?.accessToken, "rotated.access");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
