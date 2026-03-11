import axios from 'axios';
import type { MediaItem, Moment, MomentContext, Photo, WeatherData } from '../types';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * POST /api/v1/photos/ingest
 * Sends Picker media items to the backend for EXIF extraction + persistence.
 * Must be called within ~60 minutes of the Picker session.
 */
export async function ingestPhotos(
  sessionId: string,
  mediaItems: MediaItem[],
): Promise<Photo[]> {
  const res = await client.post<Photo[]>('/api/v1/photos/ingest', {
    session_id: sessionId,
    media_items: mediaItems,
  });
  return res.data;
}

/**
 * POST /api/v1/moments/cluster
 * Triggers temporal + spatial clustering for a given session.
 */
export async function clusterMoments(sessionId: string): Promise<Moment[]> {
  const res = await client.post<Moment[]>('/api/v1/moments/cluster', {
    session_id: sessionId,
  });
  return res.data;
}

/**
 * GET /api/v1/moments/:id/context
 * Returns a Moment enriched with weather data and a narrative stub.
 */
export async function getMomentContext(momentId: number): Promise<MomentContext> {
  const res = await client.get<MomentContext>(`/api/v1/moments/${momentId}/context`);
  return res.data;
}

/**
 * GET /api/v1/weather
 */
export async function getWeather(
  lat: number,
  lng: number,
  date: string,
): Promise<WeatherData> {
  const res = await client.get<WeatherData>('/api/v1/weather', {
    params: { lat, lng, date },
  });
  return res.data;
}
