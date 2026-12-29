import {
  createEnterpriseAdminMemoryService,
  type EnterpriseAdminMemoryService,
} from '@sdkwork/enterprise-admin-pc-admin-knowledge';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type MemoryClient = NonNullable<EnterpriseAdminAuthClients['memoryBackendClient']>;

export function createLazyMemoryService(
  memoryClient: MemoryClient | null,
): EnterpriseAdminMemoryService | null {
  if (memoryClient === null) return null;
  return createEnterpriseAdminMemoryService({
    spaces: memoryClient.memory.spaces,
    memories: memoryClient.memory,
  });
}
