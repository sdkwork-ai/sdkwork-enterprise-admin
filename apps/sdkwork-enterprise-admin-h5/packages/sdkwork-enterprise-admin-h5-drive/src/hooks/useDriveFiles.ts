import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DriveFileEntry,
  DriveFilesPort,
} from '@sdkwork/enterprise-admin-h5-core';

import { createDriveFilesService, type DriveFilesFailureCode } from '../services/driveFilesService.js';

export const DRIVE_FILES_PAGE_SIZE = 20;

export type DriveFilesStatus = 'loading' | 'ready' | 'empty' | 'error';

export interface DriveFilesState {
  readonly status: DriveFilesStatus;
  readonly items: readonly DriveFileEntry[];
  readonly nextPageToken: string | null;
  readonly loadingMore: boolean;
  readonly message: string | null;
  readonly code: DriveFilesFailureCode | null;
}

const INITIAL_STATE: DriveFilesState = {
  status: 'loading',
  items: [],
  nextPageToken: null,
  loadingMore: false,
  message: null,
  code: null,
};

export function useDriveFiles(filesPort: DriveFilesPort) {
  const service = useMemo(() => createDriveFilesService(filesPort), [filesPort]);
  const [state, setState] = useState<DriveFilesState>(INITIAL_STATE);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);

  const reload = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setState((current) => ({ ...current, status: 'loading', message: null, code: null }));
    const outcome = await service.list({ pageSize: DRIVE_FILES_PAGE_SIZE });
    if (requestId !== requestRef.current) return;
    if (outcome.status === 'failed') {
      setState({
        status: 'error',
        items: [],
        nextPageToken: null,
        loadingMore: false,
        message: outcome.message,
        code: outcome.code,
      });
      return;
    }
    setState({
      status: outcome.items.length === 0 ? 'empty' : 'ready',
      items: outcome.items,
      nextPageToken: outcome.nextPageToken ?? null,
      loadingMore: false,
      message: null,
      code: null,
    });
  }, [service]);

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || state.nextPageToken === null || state.status === 'loading') return;
    loadingMoreRef.current = true;
    const requestId = requestRef.current;
    const pageToken = state.nextPageToken;
    setState((current) => ({ ...current, loadingMore: true }));
    try {
      const outcome = await service.list({ pageSize: DRIVE_FILES_PAGE_SIZE, pageToken });
      if (requestId !== requestRef.current) return;
      if (outcome.status === 'failed') {
        setState((current) => ({
          ...current,
          loadingMore: false,
          message: outcome.message,
          code: outcome.code,
        }));
        return;
      }
      setState((current) => {
        const known = new Set(current.items.map((item) => item.id));
        const items = [
          ...current.items,
          ...outcome.items.filter((item) => !known.has(item.id)),
        ];
        return {
          status: items.length === 0 ? 'empty' : 'ready',
          items,
          nextPageToken: outcome.nextPageToken ?? null,
          loadingMore: false,
          message: null,
          code: null,
        };
      });
    } finally {
      loadingMoreRef.current = false;
    }
  }, [service, state.nextPageToken, state.status]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, reload, loadMore };
}
