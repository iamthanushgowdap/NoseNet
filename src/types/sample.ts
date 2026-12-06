export type CakeCategory = 'Normal Cake' | 'Pastry Cake';
export type StorageCondition = 'Unrefrigerated' | 'Refrigerated';
export type SampleTestStatus = 'Planned' | 'Testing' | 'Completed' | 'Invalid';

export type CakeCombination =
  | 'Normal Cake — Unrefrigerated'
  | 'Normal Cake — Refrigerated'
  | 'Pastry Cake — Unrefrigerated'
  | 'Pastry Cake — Refrigerated';

export function normalizeStorageCondition(raw?: string | null): StorageCondition {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'refrigerated' || val === 'frozen') return 'Refrigerated';
  return 'Unrefrigerated';
}

export interface Sample {
  id: string; // e.g. "SMP-001"
  experimentId: string;
  category: CakeCategory;
  storageCondition: StorageCondition;
  replicateNumber: string; // e.g. "Sample 1", "Sample 2"
  testDateTime: string; // ISO
  massGrams?: number;
  notes?: string;
  status: SampleTestStatus;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}
