import { Sha256Hasher } from '@sdkwork/utils/crypto';
import { hexEncode } from '@sdkwork/utils/encoding';

/**
 * SHA-256 of raw bytes as 64 lowercase hexadecimal characters.
 *
 * Used for the `drive_file` artifact checksum after the archive bytes have
 * been read for client-side ZIP inspection. The uploader independently
 * verifies the same digest in its completion command.
 */
export function sha256HexOfBytes(bytes: Uint8Array): string {
  const hasher = new Sha256Hasher();
  hasher.update(bytes);
  return hexEncode(hasher.digest());
}
