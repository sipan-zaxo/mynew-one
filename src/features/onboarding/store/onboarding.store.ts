import { create } from 'zustand';

interface OnboardingState {
  universityId: string | null;
  collegeId: string | null;
  departmentId: string | null;
  stage: number | null;
  interestIds: number[];
  avatarUri: string | null;
  setUniversity: (id: string) => void;
  setDepartment: (collegeId: string, departmentId: string, stage: number) => void;
  toggleInterest: (id: number) => void;
  setAvatarUri: (uri: string | null) => void;
  reset: () => void;
}

const initial = {
  universityId: null,
  collegeId: null,
  departmentId: null,
  stage: null,
  interestIds: [] as number[],
  avatarUri: null,
};

export const useOnboardingStore = create<OnboardingState>((set) => ({
  ...initial,
  setUniversity: (universityId) =>
    // Changing university invalidates the college/department picks.
    set({ universityId, collegeId: null, departmentId: null, stage: null }),
  setDepartment: (collegeId, departmentId, stage) => set({ collegeId, departmentId, stage }),
  toggleInterest: (id) =>
    set((s) => ({
      interestIds: s.interestIds.includes(id)
        ? s.interestIds.filter((x) => x !== id)
        : [...s.interestIds, id],
    })),
  setAvatarUri: (avatarUri) => set({ avatarUri }),
  reset: () => set(initial),
}));
