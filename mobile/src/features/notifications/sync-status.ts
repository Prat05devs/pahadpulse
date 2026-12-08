import { create } from 'zustand';

/**
 * Whether the last attempt to send this phone's choices failed. Not persisted: every launch
 * tries again, and the answer from a previous one means nothing.
 */
export const useNotificationSyncStatus = create<{
  failed: boolean;
  setFailed: (failed: boolean) => void;
}>()((set) => ({ failed: false, setFailed: (failed) => set({ failed }) }));
