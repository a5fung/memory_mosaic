/**
 * CellMesh — renders a single Voronoi cell as a THREE.ShapeGeometry
 * with a photo texture and a spring-animated Z depth.
 *
 * Selected cell rises to z=1; neighbors recede to z=-0.5.
 */
import { useSpring, animated } from '@react-spring/three';
import { useMemo } from 'react';
import * as THREE from 'three';

import type { VoronoiCell } from '../types';

interface CellMeshProps {
  cell: VoronoiCell;
  texture: THREE.Texture | null;
  isSelected: boolean;
  depth: number; // baseline z from parent (unused in favor of spring)
  canvasWidth: number;
  canvasHeight: number;
  onPress: () => void;
}

export function CellMesh({
  cell,
  texture,
  isSelected,
  canvasWidth,
  canvasHeight,
  onPress,
}: CellMeshProps) {
  // Convert canvas-space polygon to THREE.Shape
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    const n = cell.polygon.length / 2;
    if (n < 3) return s;

    // Normalize canvas [0..W, 0..H] → NDC-ish [-aspect..aspect, -1..1]
    const aspect = canvasWidth / canvasHeight;
    const toNDC = (x: number, y: number): [number, number] => [
      (x / canvasWidth) * 2 * aspect - aspect,
      -((y / canvasHeight) * 2 - 1),
    ];

    const [fx, fy] = toNDC(cell.polygon[0], cell.polygon[1]);
    s.moveTo(fx, fy);
    for (let i = 1; i < n; i++) {
      const [nx, ny] = toNDC(cell.polygon[i * 2], cell.polygon[i * 2 + 1]);
      s.lineTo(nx, ny);
    }
    s.closePath();
    return s;
  }, [cell.polygon, canvasWidth, canvasHeight]);

  const geometry = useMemo(
    () => new THREE.ShapeGeometry(shape),
    [shape],
  );

  // Z-spring: selected → z=1, others → z=-0.5
  const { z } = useSpring({
    z: isSelected ? 1 : -0.5,
    config: { mass: 1, tension: 180, friction: 26 },
  });

  const material = useMemo(() => {
    if (texture) {
      return new THREE.MeshStandardMaterial({
        map: texture,
        side: THREE.DoubleSide,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: isSelected ? '#a78bfa' : '#4c1d95',
      side: THREE.DoubleSide,
    });
  }, [texture, isSelected]);

  return (
    // @ts-ignore — animated.mesh is a valid R3F + react-spring component
    <animated.mesh
      geometry={geometry}
      material={material}
      position-z={z}
      onClick={onPress}
    />
  );
}
