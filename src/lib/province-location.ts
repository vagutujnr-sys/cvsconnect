export interface ProvinceBoundaryCollection {
  features: {
    properties: { shapeName: string };
    geometry: { type: "Polygon"; coordinates: number[][][] };
  }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isProvinceBoundaryCollection(value: unknown): value is ProvinceBoundaryCollection {
  return (
    isRecord(value) &&
    Array.isArray(value.features) &&
    value.features.every(
      (feature) =>
        isRecord(feature) &&
        isRecord(feature.properties) &&
        typeof feature.properties.shapeName === "string" &&
        isRecord(feature.geometry) &&
        feature.geometry.type === "Polygon" &&
        Array.isArray(feature.geometry.coordinates),
    )
  );
}

function pointInRing(longitude: number, latitude: number, ring: number[][]) {
  let inside = false;
  for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current++) {
    const [currentLongitude, currentLatitude] = ring[current] ?? [];
    const [previousLongitude, previousLatitude] = ring[previous] ?? [];
    if (
      currentLongitude !== undefined &&
      currentLatitude !== undefined &&
      previousLongitude !== undefined &&
      previousLatitude !== undefined &&
      currentLatitude > latitude !== previousLatitude > latitude &&
      longitude <
        ((previousLongitude - currentLongitude) * (latitude - currentLatitude)) /
          (previousLatitude - currentLatitude) +
          currentLongitude
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygon(longitude: number, latitude: number, polygon: number[][][]) {
  const [outerRing, ...holes] = polygon;
  return Boolean(
    outerRing &&
    pointInRing(longitude, latitude, outerRing) &&
    !holes.some((hole) => pointInRing(longitude, latitude, hole)),
  );
}

export function provinceAtCoordinates(
  longitude: number,
  latitude: number,
  boundaries: ProvinceBoundaryCollection,
) {
  const province = boundaries.features.find((feature) =>
    pointInPolygon(longitude, latitude, feature.geometry.coordinates),
  );
  return province?.properties.shapeName ?? "Diaspora";
}
