import { PointsDTO, PointsItensDTO } from '@dtos/PointsDTO';

export type SyncStatus =
  | 'PENDING'
  | 'SYNCING'
  | 'SYNCED'
  | 'RETRY'
  | 'WAITING_DEPENDENCY'
  | 'FAILED'
  | 'UNCERTAIN'
  | 'AUTH_REQUIRED';

export type EntityType = 'POINT' | 'ITEM';

export type LocalPoint = PointsDTO & {
  localId: string;
  serverId: number | null;
  syncStatus: SyncStatus;
};

export type LocalPointItem = PointsItensDTO & {
  localId: string;
  serverId: number | null;
  pointLocalId: string;
  pointServerId: number | null;
  syncStatus: SyncStatus;
};

export type QueueSummary = {
  pending: number;
  syncing: number;
  attention: number;
};

export type ReferenceType = 'MACHINE' | 'DEPOSIT' | 'PRODUCT';
