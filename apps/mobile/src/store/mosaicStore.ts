import { create } from 'zustand';
import type { Moment, MomentContext } from '../types';

interface MosaicState {
  moments: Moment[];
  selectedMomentId: number | null;
  momentContexts: Record<number, MomentContext>;
  cameraDepth: number; // z-position: 10 = overview, 1 = dive

  // Actions
  setMoments: (moments: Moment[]) => void;
  selectMoment: (id: number | null) => void;
  setMomentContext: (id: number, ctx: MomentContext) => void;
  setCameraDepth: (depth: number) => void;
}

export const useMosaicStore = create<MosaicState>((set) => ({
  moments: [],
  selectedMomentId: null,
  momentContexts: {},
  cameraDepth: 10,

  setMoments: (moments) => set({ moments }),

  selectMoment: (id) =>
    set((state) => ({
      selectedMomentId: id,
      // Dive camera when selecting, reset when deselecting
      cameraDepth: id !== null ? 1 : 10,
    })),

  setMomentContext: (id, ctx) =>
    set((state) => ({
      momentContexts: { ...state.momentContexts, [id]: ctx },
    })),

  setCameraDepth: (depth) => set({ cameraDepth: depth }),
}));
