import { apiClient } from '@/lib/api';
import {
  HighwayLinesSchema,
  RoadClosuresReportSchema,
  RoadNetworkSchema,
  type HighwayLines,
} from './schemas';

/**
 * The National and State Highways running through Uttarakhand.
 *
 * Says nothing about whether any road is open — that is `fetchRoadClosures`.
 */
export async function fetchRoadNetwork() {
  return apiClient.get('/roads', RoadNetworkSchema);
}

/**
 * Road closures as reported to PWD Uttarakhand, statewide or for one district.
 *
 * Revalidated every minute: the backend polls PWD every ten, and a reopened road must not be
 * held as "closed" by a long page cache.
 */
export async function fetchRoadClosures(district?: string) {
  const query = district === undefined ? '' : `?district=${encodeURIComponent(district)}`;
  return apiClient.get(`/roads/closures${query}`, RoadClosuresReportSchema, {
    next: { revalidate: 60 },
  });
}

/** Every highway's line and the state's outline, for the 3D map. A static file on this site. */
export async function fetchHighwayLines(): Promise<HighwayLines> {
  const response = await fetch('/data/uttarakhand-highways.json');
  if (!response.ok) throw new Error(`Highway lines unavailable (${response.status})`);
  return HighwayLinesSchema.parse(await response.json());
}
