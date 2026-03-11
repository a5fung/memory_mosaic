/**
 * MosaicScene — root R3F canvas.
 *
 * Layout:
 *  - Camera starts at z=10 (overview of the full mosaic)
 *  - Tap a cell → camera dives to z=1 via @react-spring/three
 *  - Renders one <CellMesh> per Moment/Voronoi cell
 *
 * Performance notes:
 *  - Voronoi is recomputed only when the moments array changes (useMemo)
 *  - Textures are capped at 512×512 by the caller
 *  - All geometries are memoized inside CellMesh
 */
import { useSpring } from '@react-spring/three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';

import { useMosaicStore } from '../store/mosaicStore';
import type { Moment, VoronoiSeed } from '../types';
import { CellMesh } from './CellMesh';
import {
  computeVoronoiLayout,
  gpsToCanvas,
  normalizeSeeds,
} from './VoronoiLayout';

const CANVAS_W = 800;
const CANVAS_H = 800;

// ── Camera controller ─────────────────────────────────────────────────────────

function CameraController() {
  const cameraDepth = useMosaicStore((s) => s.cameraDepth);
  const { camera } = useThree();
  const targetZ = useRef(cameraDepth);
  targetZ.current = cameraDepth;

  useFrame(() => {
    // Smooth lerp towards target z
    camera.position.z += (targetZ.current - camera.position.z) * 0.08;
  });

  return null;
}

// ── Scene contents ─────────────────────────────────────────────────────────────

function SceneContents() {
  const moments = useMosaicStore((s) => s.moments);
  const selectedMomentId = useMosaicStore((s) => s.selectedMomentId);
  const selectMoment = useMosaicStore((s) => s.selectMoment);

  // Build Voronoi seeds from Moment GPS centroids (Mercator projection)
  const seeds: VoronoiSeed[] = useMemo(() => {
    const raw = moments
      .filter((m): m is Moment & { centroid_lat: number; centroid_lng: number } =>
        m.centroid_lat != null && m.centroid_lng != null,
      )
      .map((m) => {
        const [x, y] = gpsToCanvas(m.centroid_lat, m.centroid_lng, CANVAS_W, CANVAS_H);
        return { id: String(m.id), seed: [x, y] as [number, number], weight: 1 };
      });

    return normalizeSeeds(raw, CANVAS_W, CANVAS_H, 60);
  }, [moments]);

  // Voronoi cells — recomputed only when seeds change
  const cells = useMemo(
    () =>
      computeVoronoiLayout(seeds, {
        width: CANVAS_W,
        height: CANVAS_H,
        lloydIterations: 2,
      }),
    [seeds],
  );

  const momentById = useMemo(
    () => new Map(moments.map((m) => [String(m.id), m])),
    [moments],
  );

  return (
    <>
      <CameraController />

      {/* Lighting */}
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={0.8} />

      {cells.map((cell) => (
        <CellMesh
          key={cell.id}
          cell={cell}
          texture={null} // Phase 1: no textures — colored cells only
          isSelected={selectedMomentId === Number(cell.id)}
          depth={0}
          canvasWidth={CANVAS_W}
          canvasHeight={CANVAS_H}
          onPress={() => selectMoment(Number(cell.id))}
        />
      ))}
    </>
  );
}

// ── Exported component ─────────────────────────────────────────────────────────

export function MosaicScene() {
  return (
    <View style={styles.container}>
      <Canvas
        camera={{ position: [0, 0, 10], fov: 50 }}
        gl={{ antialias: true }}
        style={StyleSheet.absoluteFill}
      >
        <SceneContents />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f0f1a',
  },
});
