import { createHash } from 'crypto';
import mongoose, { Schema } from 'mongoose';
import { logger } from '../utils/logger';

/**
 * Last known `/config/client` flags (features tree + targeting), kept in Mongo so a cold start
 * while config-service is down still honours kill switches and partial launches instead of
 * opening every capability. Only with no snapshot at all does the caller fall back to open mode.
 */
type SnapshotDoc = { _id: string; payload: unknown; hash: string; savedAt: Date };

const FeatureFlagSnapshot = mongoose.model<SnapshotDoc>(
  'FeatureFlagSnapshot',
  new Schema<SnapshotDoc>(
    {
      _id: { type: String, required: true },
      payload: { type: Schema.Types.Mixed, required: true },
      hash: { type: String, required: true },
      savedAt: { type: Date, required: true },
    },
    { versionKey: false },
  ),
);

const SNAPSHOT_ID = 'config-client';
let lastSavedHash: string | null = null;

function flagsPayload(data: unknown): { features: unknown; targetingByPath: unknown } | null {
  const d = data as { features?: unknown; targetingByPath?: unknown } | null;
  if (!d || typeof d.features !== 'object' || d.features === null) return null;
  return { features: d.features, targetingByPath: d.targetingByPath ?? {} };
}

/** Stores the flags part of a successful `/config/client` response when it changed. Never throws. */
export async function saveFlagsSnapshot(data: unknown): Promise<void> {
  const payload = flagsPayload(data);
  if (!payload || mongoose.connection.readyState !== 1) return;
  const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  if (hash === lastSavedHash) return;
  try {
    await FeatureFlagSnapshot.updateOne(
      { _id: SNAPSHOT_ID },
      { $set: { payload, hash, savedAt: new Date() } },
      { upsert: true },
    );
    lastSavedHash = hash;
  } catch (err) {
    logger.warn('Feature flags snapshot save failed', err);
  }
}

/** Last stored `/config/client` flags, shaped like the response `data`, or null. Never throws. */
export async function loadFlagsSnapshot(): Promise<unknown | null> {
  if (mongoose.connection.readyState !== 1) return null;
  try {
    const doc = await FeatureFlagSnapshot.findById(SNAPSHOT_ID).lean().maxTimeMS(2000);
    return doc?.payload ?? null;
  } catch (err) {
    logger.warn('Feature flags snapshot load failed', err);
    return null;
  }
}
