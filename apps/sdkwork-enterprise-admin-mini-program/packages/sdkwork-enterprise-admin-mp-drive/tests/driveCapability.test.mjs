import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadTypeScriptModule } from "../../../tests/helpers/typescript.mjs";

const { createDriveCapability, createDriveUploadPort } = await loadTypeScriptModule(
  fileURLToPath(new URL("../src/index.ts", import.meta.url)),
);

const attribution = {
  appResourceId: "sdkwork-enterprise-admin",
  appResourceType: "enterprise.attachment",
  scene: "enterprise-admin-attachment",
  source: "enterprise-admin-mini-program",
};

function createFile() {
  return {
    name: "photo.png",
    size: 3,
    type: "image/png",
    async readRange(offset, length) {
      return new Uint8Array([1, 2, 3]).buffer.slice(offset, offset + length);
    },
  };
}

test("Drive upload port delegates only to client.uploader.uploadAttachment", async () => {
  let received;
  const client = {
    uploader: {
      async uploadAttachment(input) {
        received = input;
        return {
          uploadItem: { id: "item-1", nodeId: "node-1" },
          uploadSession: { id: "session-1" },
        };
      },
    },
  };
  const file = createFile();
  const result = await createDriveUploadPort(client, attribution).uploadAttachment({ file });

  assert.equal(received.file, file);
  assert.deepEqual(Object.keys(received).sort(), [
    "appResourceId",
    "appResourceType",
    "contentType",
    "file",
    "originalFileName",
    "scene",
    "source",
  ]);
  assert.equal(received.appResourceId, attribution.appResourceId);
  assert.equal(received.appResourceType, attribution.appResourceType);
  assert.equal(received.scene, attribution.scene);
  assert.equal(received.source, attribution.source);
  assert.equal(received.originalFileName, file.name);
  assert.equal(received.contentType, file.type);
  assert.deepEqual(Array.from(new Uint8Array(await received.file.readRange(0, 3))), [1, 2, 3]);
  assert.deepEqual(result, {
    nodeId: "node-1",
    uploadItemId: "item-1",
    uploadSessionId: "session-1",
  });
});

test("Drive upload port preserves explicit names and reports a missing node as null", async () => {
  let received;
  const client = {
    uploader: {
      async uploadAttachment(input) {
        received = input;
        return { uploadItem: { id: "item-2" }, uploadSession: { id: "session-2" } };
      },
    },
  };
  const result = await createDriveUploadPort(client, attribution).uploadAttachment({
    file: { ...createFile(), type: undefined },
    originalFileName: "renamed.png",
  });

  assert.equal(received.originalFileName, "renamed.png");
  assert.equal(received.contentType, undefined);
  assert.deepEqual(result, { nodeId: null, uploadItemId: "item-2", uploadSessionId: "session-2" });
});

test("Drive capability selects one image and delegates the file through the injected port", async () => {
  const file = createFile();
  let received;
  const capability = createDriveCapability({
    media: { async chooseImage() { return file; } },
    uploadPort: {
      async uploadAttachment(input) {
        received = input;
        return { nodeId: "node-3", uploadItemId: "item-3", uploadSessionId: "session-3" };
      },
    },
  });

  assert.deepEqual(await capability.uploadImage(), {
    nodeId: "node-3",
    uploadItemId: "item-3",
    uploadSessionId: "session-3",
  });
  assert.equal(received.file, file);
  assert.deepEqual(received, { file, originalFileName: "photo.png" });
});

test("Drive capability propagates host and upload failures to the presentation layer", async () => {
  const mediaError = new Error("selection cancelled");
  let uploads = 0;
  const selectionFailure = createDriveCapability({
    media: { async chooseImage() { throw mediaError; } },
    uploadPort: {
      async uploadAttachment() {
        uploads += 1;
        throw new Error("unreachable");
      },
    },
  });
  await assert.rejects(selectionFailure.uploadImage(), (error) => error === mediaError);
  assert.equal(uploads, 0);

  const uploadError = new Error("upload rejected");
  const uploadFailure = createDriveCapability({
    media: { async chooseImage() { return createFile(); } },
    uploadPort: {
      async uploadAttachment() {
        throw uploadError;
      },
    },
  });
  await assert.rejects(uploadFailure.uploadImage(), (error) => error === uploadError);
});
