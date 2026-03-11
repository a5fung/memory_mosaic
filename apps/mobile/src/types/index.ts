export interface MediaItem {
  google_id: string;
  base_url: string;
  filename: string;
  mime_type: string;
}

export interface Photo {
  id: number;
  google_id: string;
  filename: string;
  taken_at: string | null;
  lat: number | null;
  lng: number | null;
  moment_id: number | null;
  session_id: string;
}

export interface Moment {
  id: number;
  photo_ids: number[];
  centroid_lat: number | null;
  centroid_lng: number | null;
  start_time: string | null;
  end_time: string | null;
  vibe_score: number;
  narrative_text: string | null;
}

export interface WeatherData {
  date: string;
  description: string;
  wmo_code?: number;
  temp_max_c?: number;
  temp_min_c?: number;
  precipitation_mm?: number;
}

export interface MomentContext {
  moment: Moment;
  weather: WeatherData | null;
  narrative: null;
}

// Voronoi layout types
export interface VoronoiSeed {
  id: string;
  seed: [number, number]; // [x, y] in canvas space
  weight: number;
}

export interface VoronoiCell {
  id: string;
  polygon: Float32Array; // interleaved [x0,y0, x1,y1, ...]
  centroid: [number, number];
}
