/**
 * ContextRibbon — slide-up panel that appears when a Moment is selected.
 *
 * Shows:
 *  - Weather description
 *  - Static OSM tile (bounding box around moment centroid)
 *  - Placeholder for Phase 2 AI narrative
 *
 * Uses Framer Motion AnimatePresence for the slide-up animation.
 * (Framer Motion supports React Native via the react-native adapter.)
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { getMomentContext } from '../api/backendClient';
import { useMosaicStore } from '../store/mosaicStore';
import type { Moment, WeatherData } from '../types';

// OSM static tile URL (no API key required, attribution required in UI)
function osmStaticUrl(lat: number, lng: number, zoom = 12): string {
  // OpenStreetMap does not offer a native static tiles API; use a simple
  // tile-based approach via staticmap.openstreetmap.de
  const bbox = 0.1; // degrees around the centroid
  return (
    `https://staticmap.openstreetmap.de/staticmap.php` +
    `?center=${lat},${lng}&zoom=${zoom}&size=360x120&maptype=mapnik`
  );
}

function WeatherBadge({ weather }: { weather: WeatherData }) {
  const tempStr =
    weather.temp_max_c != null
      ? `${Math.round(weather.temp_max_c)}° / ${Math.round(weather.temp_min_c ?? weather.temp_max_c)}°`
      : '';
  return (
    <View style={styles.weatherRow}>
      <Text style={styles.weatherText}>
        {weather.description}
        {tempStr ? `  ·  ${tempStr}` : ''}
        {weather.precipitation_mm ? `  ·  ${weather.precipitation_mm}mm rain` : ''}
      </Text>
    </View>
  );
}

export function ContextRibbon() {
  const selectedMomentId = useMosaicStore((s) => s.selectedMomentId);
  const moments = useMosaicStore((s) => s.moments);
  const momentContexts = useMosaicStore((s) => s.momentContexts);
  const setMomentContext = useMosaicStore((s) => s.setMomentContext);
  const selectMoment = useMosaicStore((s) => s.selectMoment);

  const moment = moments.find((m) => m.id === selectedMomentId) ?? null;
  const context = selectedMomentId != null ? momentContexts[selectedMomentId] : null;

  // Fetch context whenever a new moment is selected
  useEffect(() => {
    if (selectedMomentId == null) return;
    if (momentContexts[selectedMomentId]) return; // already cached

    getMomentContext(selectedMomentId)
      .then((ctx) => setMomentContext(selectedMomentId, ctx))
      .catch(() => {}); // best-effort
  }, [selectedMomentId]);

  const weather = context?.weather ?? null;
  const mapUrl =
    moment?.centroid_lat != null
      ? osmStaticUrl(moment.centroid_lat, moment.centroid_lng!)
      : null;

  const dateStr = moment?.start_time
    ? new Date(moment.start_time).toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  return (
    <AnimatePresence>
      {selectedMomentId != null && moment && (
        <motion.View
          key="ribbon"
          style={styles.ribbon}
          initial={{ translateY: 240 }}
          animate={{ translateY: 0 }}
          exit={{ translateY: 240 }}
          transition={{ type: 'spring', damping: 24, stiffness: 200 }}
        >
          {/* Header row */}
          <View style={styles.header}>
            <View>
              <Text style={styles.dateText}>{dateStr ?? 'Unknown date'}</Text>
              <Text style={styles.photoCount}>{moment.photo_ids.length} photos</Text>
            </View>
            <TouchableOpacity onPress={() => selectMoment(null)} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Map tile */}
          {mapUrl && (
            <Image
              source={{ uri: mapUrl }}
              style={styles.mapTile}
              resizeMode="cover"
            />
          )}

          {/* Weather */}
          {weather && <WeatherBadge weather={weather} />}

          {/* Phase 2 AI narrative placeholder */}
          <View style={styles.narrativePlaceholder}>
            <Text style={styles.narrativePlaceholderText}>
              ✦ AI narrative coming in Phase 2
            </Text>
          </View>

          {/* OSM attribution (required) */}
          <Text style={styles.attribution}>
            Map data © OpenStreetMap contributors
          </Text>
        </motion.View>
      )}
    </AnimatePresence>
  );
}

const styles = StyleSheet.create({
  ribbon: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 10, 30, 0.95)',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  dateText: {
    color: '#e2e8f0',
    fontSize: 16,
    fontWeight: '600',
  },
  photoCount: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  closeText: {
    color: '#94a3b8',
    fontSize: 18,
  },
  mapTile: {
    width: '100%',
    height: 120,
    borderRadius: 10,
    marginBottom: 12,
    backgroundColor: '#1e1b4b',
  },
  weatherRow: {
    marginBottom: 10,
  },
  weatherText: {
    color: '#c4b5fd',
    fontSize: 14,
  },
  narrativePlaceholder: {
    backgroundColor: 'rgba(109, 40, 217, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.3)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  narrativePlaceholderText: {
    color: '#7c3aed',
    fontSize: 13,
    textAlign: 'center',
  },
  attribution: {
    color: '#475569',
    fontSize: 10,
    textAlign: 'center',
  },
});
