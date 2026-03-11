/**
 * Memory Mosaic — Phase 1 root component.
 *
 * Layout:
 *  ┌─────────────────────────┐
 *  │      MosaicScene (R3F)  │
 *  │   (full-screen canvas)  │
 *  │                         │
 *  │  [Add Photos]  ← FAB    │
 *  └──────── ContextRibbon ──┘
 */
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { MosaicScene } from './src/canvas/MosaicScene';
import { ContextRibbon } from './src/components/ContextRibbon';
import { useGooglePhotosPicker } from './src/hooks/useGooglePhotosPicker';
import { useMosaicStore } from './src/store/mosaicStore';

function AddPhotosButton() {
  const { pickPhotos, isLoading, error } = useGooglePhotosPicker();

  return (
    <View style={styles.fabContainer}>
      {error && (
        <Text style={styles.errorText}>{error}</Text>
      )}
      <TouchableOpacity
        style={[styles.fab, isLoading && styles.fabDisabled]}
        onPress={pickPhotos}
        disabled={isLoading}
        activeOpacity={0.8}
      >
        {isLoading ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <Text style={styles.fabText}>+ Add Photos</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

export default function App() {
  const moments = useMosaicStore((s) => s.moments);
  const hasNoMoments = moments.length === 0;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* 3D mosaic canvas */}
      <MosaicScene />

      {/* Empty state */}
      {hasNoMoments && (
        <View style={styles.emptyState} pointerEvents="none">
          <Text style={styles.emptyTitle}>Memory Mosaic</Text>
          <Text style={styles.emptySubtitle}>
            Select photos from Google Photos to build your spatial mosaic
          </Text>
        </View>
      )}

      {/* Add Photos FAB */}
      <AddPhotosButton />

      {/* Context ribbon — slides up when a moment is selected */}
      <ContextRibbon />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0f0f1a',
  },
  emptyState: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyTitle: {
    color: '#e2e8f0',
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginBottom: 12,
  },
  emptySubtitle: {
    color: '#94a3b8',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  fabContainer: {
    position: 'absolute',
    bottom: 260,
    right: 24,
    alignItems: 'flex-end',
    gap: 8,
  },
  fab: {
    backgroundColor: '#7c3aed',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 28,
    shadowColor: '#7c3aed',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  fabDisabled: {
    backgroundColor: '#4c1d95',
    shadowOpacity: 0.2,
  },
  fabText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  errorText: {
    color: '#f87171',
    fontSize: 12,
    maxWidth: 220,
    textAlign: 'right',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 6,
    borderRadius: 6,
  },
});
