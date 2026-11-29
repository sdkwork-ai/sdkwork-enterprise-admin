import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const {
  DRIVE_FILES_MAX_PAGE_SIZE,
  DriveFilesConfigurationError,
  DriveFilesResponseError,
  DriveFilesSpaceUnavailableError,
  createDriveFilesPort,
} = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/driveFiles.ts", import.meta.url)),
);

const source = readFileSync(new URL("../src/driveFiles.ts", import.meta.url), "utf8");

function node(overrides) {
  return {
    id: "node-1",
    spaceId: "space-1",
    nodeType: "file",
    nodeName: "report.txt",
    lifecycleStatus: "active",
    version: "1",
    spaceType: "personal",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-02T03:04:05.000Z",
    contentLength: "2048",
    contentType: "text/plain",
    parentNodeId: "parent-1",
    ...overrides,
  };
}

function createClient({ spaces, listNodes } = {}) {
  const calls = { spaces: [], nodes: [] };
  return {
    calls,
    client: {
      drive: {
        spaces: {
          async list(params) {
            calls.spaces.push(params);
            return spaces ?? { items: [{ id: "space-1" }], pageInfo: { mode: "cursor" } };
          },
        },
        nodes: {
          async list(spaceId, params) {
            calls.nodes.push({ spaceId, params });
            return listNodes?.(calls.nodes.length, { spaceId, params })
              ?? { items: [node()], pageInfo: { mode: "cursor", nextCursor: "cursor-2" } };
          },
        },
      },
    },
  };
}

test("maps only SDK-returned Drive node fields and forwards pagination", async () => {
  const { client, calls } = createClient({
    listNodes: () => ({
      items: [
        node(),
        node({
          id: "folder-1",
          nodeType: "folder",
          nodeName: "Contracts",
          contentLength: undefined,
          contentType: undefined,
          parentNodeId: undefined,
        }),
      ],
      pageInfo: { mode: "cursor", nextCursor: " cursor-2 " },
    }),
  });
  const port = createDriveFilesPort(client);

  const page = await port.list({ pageSize: 20 });

  assert.deepEqual(calls.spaces, [{ spaceType: "personal", pageSize: 1 }]);
  assert.deepEqual(calls.nodes, [{
    spaceId: "space-1",
    params: { pageSize: "20", sortBy: "lastModified", sortOrder: "desc" },
  }]);
  assert.deepEqual(page, {
    items: [
      {
        id: "node-1",
        name: "report.txt",
        kind: "file",
        mimeType: "text/plain",
        size: 2048,
        updatedAt: "2026-11-02T03:04:05.000Z",
        parentId: "parent-1",
      },
      {
        id: "folder-1",
        name: "Contracts",
        kind: "folder",
        mimeType: null,
        size: null,
        updatedAt: "2026-11-02T03:04:05.000Z",
        parentId: null,
      },
    ],
    nextPageToken: "cursor-2",
  });
});

test("reuses one personal space and forwards the page token as the SDK cursor", async () => {
  const { client, calls } = createClient({
    listNodes: (attempt) => attempt === 1
      ? { items: [node()], pageInfo: { mode: "cursor", nextCursor: "cursor-2" } }
      : { items: [node({ id: "node-2" })], pageInfo: { mode: "cursor", nextCursor: null } },
  });
  const port = createDriveFilesPort(client);

  const first = await port.list({ pageSize: 10 });
  const second = await port.list({ pageSize: 10, pageToken: first.nextPageToken });

  assert.equal(calls.spaces.length, 1);
  assert.deepEqual(calls.nodes[1], {
    spaceId: "space-1",
    params: { pageSize: "10", sortBy: "lastModified", sortOrder: "desc", cursor: "cursor-2" },
  });
  assert.equal(second.items[0].id, "node-2");
  assert.equal(Object.hasOwn(second, "nextPageToken"), false);
});

test("accepts a caller-owned space id without space discovery", async () => {
  const { client, calls } = createClient();
  const port = createDriveFilesPort(client, { spaceId: " space-owned " });

  await port.list({ pageSize: 5 });

  assert.deepEqual(calls.spaces, []);
  assert.equal(calls.nodes[0].spaceId, "space-owned");
});

test("propagates SDK failures unchanged so callers fail closed", async () => {
  const failure = new Error("drive unavailable");
  const port = createDriveFilesPort({
    drive: {
      spaces: {
        async list() {
          throw failure;
        },
      },
      nodes: {
        async list() {
          throw new Error("unreachable");
        },
      },
    },
  });

  await assert.rejects(port.list({ pageSize: 10 }), (error) => error === failure);
  await assert.rejects(port.list({ pageSize: 10 }), (error) => error === failure);
});

test("fails closed when no personal space exists and retries discovery on the next call", async () => {
  let attempts = 0;
  const port = createDriveFilesPort({
    drive: {
      spaces: {
        async list() {
          attempts += 1;
          return { items: [], pageInfo: { mode: "cursor" } };
        },
      },
      nodes: {
        async list() {
          throw new Error("unreachable");
        },
      },
    },
  });

  await assert.rejects(port.list({ pageSize: 10 }), DriveFilesSpaceUnavailableError);
  await assert.rejects(port.list({ pageSize: 10 }), DriveFilesSpaceUnavailableError);
  assert.equal(attempts, 2);
});

test("rejects malformed pages and invalid queries instead of fabricating rows", async () => {
  const malformed = createDriveFilesPort(createClient({
    listNodes: () => ({ items: [node({ id: "" })], pageInfo: { mode: "cursor" } }),
  }).client);
  await assert.rejects(malformed.list({ pageSize: 10 }), DriveFilesResponseError);

  const invalidSize = createDriveFilesPort(createClient({
    listNodes: () => ({ items: [node({ contentLength: "not-a-size" })], pageInfo: { mode: "cursor" } }),
  }).client);
  await assert.rejects(invalidSize.list({ pageSize: 10 }), DriveFilesResponseError);

  const missingItems = createDriveFilesPort(createClient({
    listNodes: () => ({ pageInfo: { mode: "cursor" } }),
  }).client);
  await assert.rejects(missingItems.list({ pageSize: 10 }), DriveFilesResponseError);

  const port = createDriveFilesPort(createClient().client);
  await assert.rejects(port.list({ pageSize: 0 }), DriveFilesConfigurationError);
  await assert.rejects(port.list({ pageSize: DRIVE_FILES_MAX_PAGE_SIZE + 1 }), DriveFilesConfigurationError);
  await assert.rejects(port.list({ pageSize: 1.5 }), DriveFilesConfigurationError);
  assert.throws(() => createDriveFilesPort(createClient().client, { spaceId: " " }), DriveFilesConfigurationError);
});

test("port source performs no raw transport, local persistence, or generated imports", () => {
  assert.doesNotMatch(source, /\bfetch\s*\(/u);
  assert.doesNotMatch(source, /XMLHttpRequest|axios/u);
  assert.doesNotMatch(source, /wx\.|localStorage|sessionStorage|indexedDB/iu);
  assert.doesNotMatch(source, /["']Authorization["']|Access-Token|X-API-Key/u);
  assert.doesNotMatch(source, /@sdkwork\/(?:iam|drive)-app-sdk/u);
  assert.doesNotMatch(source, /generated\/server-openapi/u);
  assert.match(source, /client\.drive\.nodes\.list\(/u);
  assert.match(source, /client\.drive\.spaces\.list\(/u);
});
