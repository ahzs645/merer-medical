import type { RxDatabase } from 'rxdb';

import type { DatabaseCollections } from '../../app/providers/DatabaseCollections';
import { listWorkflowRecords } from '../../repositories/WorkflowRecordRepository';

export type EmergencyProfile = {
  preferredName: string;
  dateOfBirth: string;
  bloodType: string;
  emergencyNotes: string;
  primaryClinician: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

export const EMPTY_PROFILE: EmergencyProfile = {
  preferredName: '',
  dateOfBirth: '',
  bloodType: '',
  emergencyNotes: '',
  primaryClinician: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
};

export function sharingRecordId(userId: string) {
  return `sharing-state:${userId}`;
}

/** What was typed under Sharing → Emergency information, if anything was. */
export async function loadEmergencyProfile(
  db: RxDatabase<DatabaseCollections>,
  userId: string,
): Promise<EmergencyProfile> {
  const records = await listWorkflowRecords<{
    emergencyProfile?: Partial<EmergencyProfile>;
  }>(db, userId, 'sharing-state');
  return {
    ...EMPTY_PROFILE,
    ...records.find((record) => record.id === sharingRecordId(userId))?.payload
      .emergencyProfile,
  };
}
