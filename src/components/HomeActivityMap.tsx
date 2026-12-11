'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { LatLngTuple } from 'leaflet';
import { divIcon } from 'leaflet';
import type { DemoRide } from '@/app/rides/demoRides';
import useCanHover from '@/lib/useCanHover';
import styles from './HomeActivityMap.module.css';
import 'leaflet/dist/leaflet.css';

type Area = {
  name: string;
  position: LatLngTuple;
};

const campusPosition: LatLngTuple = [21.299, -157.817];
const desktopMapCenter: LatLngTuple = [21.36, -157.92];
const mobileMapCenter: LatLngTuple = [21.47, -158];

const areas: Area[] = [
  { name: 'Haleʻiwa', position: [21.592, -158.103] },
  { name: 'Waialua', position: [21.576, -158.129] },
  { name: 'Kahuku', position: [21.68, -157.951] },
  { name: 'Lāʻie', position: [21.647, -157.922] },
  { name: 'Wahiawā', position: [21.502, -158.024] },
  { name: 'Mililani', position: [21.448, -158.015] },
  { name: 'Kāneʻohe', position: [21.399, -157.799] },
  { name: 'Kailua', position: [21.397, -157.74] },
  { name: 'Waimānalo', position: [21.335, -157.71] },
  { name: 'Hawaiʻi Kai', position: [21.278, -157.704] },
  { name: 'Honolulu', position: [21.306, -157.858] },
  { name: 'Ala Moana Center', position: [21.289, -157.844] },
  { name: 'Waikīkī', position: [21.279, -157.829] },
  { name: 'Kaimukī', position: [21.286, -157.8] },
  { name: 'UH Mānoa', position: campusPosition },
  { name: 'Aiea', position: [21.384, -157.931] },
  { name: 'Pearl City', position: [21.397, -157.973] },
  { name: 'Waiʻanae', position: [21.447, -158.186] },
  { name: 'Waipahu', position: [21.386, -158.009] },
  { name: 'ʻEwa Beach', position: [21.315, -158.007] },
  { name: 'Kapolei', position: [21.335, -158.057] },
  { name: 'Ko Olina', position: [21.333, -158.121] },
];

const areaByName = new Map(areas.map((area) => [area.name, area]));
// area names from src/lib/areas.ts that are spelled differently (or merged into a nearby bubble) on this map
const rideAreaNames: Record<string, string> = {
  Kaneohe: 'Kāneʻohe',
  'Ewa Beach': 'ʻEwa Beach',
  'Hawaii Kai': 'Hawaiʻi Kai',
  Wahiawa: 'Wahiawā',
  'Ala Moana': 'Ala Moana Center',
  Makiki: 'Honolulu',
  Kalihi: 'Honolulu',
  'McCully-Mōʻiliʻili': 'Honolulu',
};

type RouteGroup = {
  from: Area;
  to: Area;
  rideIndexes: number[];
};

// Map data for the live rides: routes between areas, car icons and colors (Samuel's map, now fed real rides, #173)
function buildMapData(liveRides: DemoRide[]) {
  const rides = liveRides.flatMap((ride) => {
    const from = areaByName.get(rideAreaNames[ride.from] ?? ride.from);
    const to = areaByName.get(rideAreaNames[ride.to] ?? ride.to);
    return from && to ? [{ ride, from, to }] : [];
  });

  const routeGroupsByKey = new Map<string, RouteGroup>();
  const rideIndexesByOrigin = new Map<string, number[]>();
  rides.forEach(({ from, to }, index) => {
    const routeKey = `${from.name} → ${to.name}`;
    const group = routeGroupsByKey.get(routeKey);
    if (group) group.rideIndexes.push(index);
    else routeGroupsByKey.set(routeKey, { from, to, rideIndexes: [index] });

    const originIndexes = rideIndexesByOrigin.get(from.name) ?? [];
    originIndexes.push(index);
    rideIndexesByOrigin.set(from.name, originIndexes);
  });
  const routeGroups = Array.from(routeGroupsByKey.values());
  const rideOffsets = new Array<number>(rides.length).fill(0);
  const originGroups = Array.from(rideIndexesByOrigin.values());
  originGroups.forEach((rideIndexes, groupIndex) => {
    rideIndexes.forEach((rideIndex, indexInGroup) => {
      rideOffsets[rideIndex] = (groupIndex / originGroups.length + indexInGroup / rideIndexes.length) % 1;
    });
  });
  const rideColors = rides.map((_, index) => `hsl(${Math.round(index * 360 / rides.length)} 68% 38%)`);
  const rideIcons = rides.map(({ from, to }, index) => {
    const angle = Math.atan2(-(to.position[0] - from.position[0]), to.position[1] - from.position[1]) * 180 / Math.PI;
    return divIcon({
      className: styles.carIcon,
      html: `<span class="${styles.carBadge}" style="--ride-color:${rideColors[index]}"><span>🚗</span><span class="${styles.directionArrow}" style="transform:rotate(${angle}deg)" aria-hidden="true">➤</span></span>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
  });
  const routeCountIcons = routeGroups.map((group) => divIcon({
    className: styles.routeCountIcon,
    html: `<span class="${styles.routeCountBadge}">${group.rideIndexes.length}</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  }));
  return { rides, routeGroups, rideOffsets, rideColors, rideIcons, routeCountIcons };
}

const travelFraction = 0.88;

function interpolate(from: LatLngTuple, to: LatLngTuple, progress: number): LatLngTuple {
  return [
    from[0] + (to[0] - from[0]) * progress,
    from[1] + (to[1] - from[1]) * progress,
  ];
}

function SetInitialMapView() {
  const map = useMap();

  useEffect(() => {
    const isNarrow = map.getSize().x < 600;
    map.setView(isNarrow ? mobileMapCenter : desktopMapCenter, isNarrow ? 9 : 11.5);
  }, [map]);

  return null;
}

export default function HomeActivityMap({ rides: liveRides, animate = true }: { rides: DemoRide[]; animate?: boolean }) {
  const router = useRouter();
  // mouse: details on hover, click opens the rides; touch: tap opens the details with a link
  const canHover = useCanHover();
  const [progress, setProgress] = useState(0);
  const {
    rides, routeGroups, rideOffsets, rideColors, rideIcons, routeCountIcons,
  } = useMemo(() => buildMapData(liveRides), [liveRides]);

  useEffect(() => {
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => {
      setProgress((current) => (current + 0.006) % 1);
    }, 80);
    return () => window.clearInterval(timer);
  }, [animate]);

  // what each area bubble shows when tapped: rides leaving, rides arriving, and open seats there
  const activity = new Map<string, { leaving: number; arriving: number; seats: number; search: string }>();
  rides.forEach(({ ride, from, to }) => {
    const start = activity.get(from.name) ?? { leaving: 0, arriving: 0, seats: 0, search: ride.from };
    start.leaving += 1;
    start.seats += ride.seats;
    activity.set(from.name, start);
    const end = activity.get(to.name) ?? { leaving: 0, arriving: 0, seats: 0, search: ride.to };
    end.arriving += 1;
    activity.set(to.name, end);
  });
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

  return (
    <div className={styles.mapSection}>
      <p className={styles.mapDescription}>
        {plural(rides.length, 'open ride')} right now. Tap an area to see what is leaving from it. Cars travel between area centers, never exact addresses.
      </p>
      <MapContainer
        className={styles.map}
        center={desktopMapCenter}
        zoom={11.5}
        zoomSnap={0.5}
        scrollWheelZoom={false}
        fadeAnimation={animate}
        zoomAnimation={animate}
        markerZoomAnimation={animate}
        aria-label="Live carpool activity map of Oʻahu"
      >
        <SetInitialMapView />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {areas.map((area) => {
          const here = activity.get(area.name);
          const busy = here ? here.leaving + here.arriving : 0;
          const campus = area.name === 'UH Mānoa';
          return (
            <CircleMarker
              key={area.name}
              center={area.position}
              radius={(campus ? 7 : 4) + Math.min(busy, 6)}
              pathOptions={{
                color: campus ? '#fff' : '#397754',
                fillColor: campus ? '#07543a' : '#71b78a',
                fillOpacity: busy ? 1 : 0.6,
                weight: 2,
              }}
              eventHandlers={canHover && here && here.leaving > 0 ? {
                click: () => router.push(`/rides?from=${encodeURIComponent(here.search)}`),
              } : undefined}
            >
              {canHover ? (
                <Tooltip direction="top" offset={[0, -6]}>
                  <strong>{area.name}</strong>{campus ? ' · campus' : ''}
                  <br />
                  {plural(here?.leaving ?? 0, 'ride')} leaving · {here?.arriving ?? 0} arriving
                  <br />
                  {plural(here?.seats ?? 0, 'open seat')} from here
                  {here && here.leaving > 0 && (
                    <>
                      <br />
                      <em>Click to see rides from here</em>
                    </>
                  )}
                </Tooltip>
              ) : (
                <Popup>
                  <strong>{area.name}</strong>
                  <br />
                  {plural(here?.leaving ?? 0, 'ride')} leaving · {here?.arriving ?? 0} arriving
                  <br />
                  {plural(here?.seats ?? 0, 'open seat')} from here
                  {here && here.leaving > 0 && (
                    <>
                      <br />
                      <Link href={`/rides?from=${encodeURIComponent(here.search)}`}>See rides from here →</Link>
                    </>
                  )}
                </Popup>
              )}
            </CircleMarker>
          );
        })}
        {routeGroups.map(({ from, to, rideIndexes }, groupIndex) => (
          <Fragment key={`${from.name}-${to.name}`}>
            <Polyline
              positions={[from.position, to.position]}
              pathOptions={{
                color: rideIndexes.length === 1 ? rideColors[rideIndexes[0]] : '#52665c',
                opacity: 0.75,
                weight: 3,
              }}
            />
            {rideIndexes.length > 1 && (
              <Marker
                position={interpolate(from.position, to.position, 0.5)}
                icon={routeCountIcons[groupIndex]}
                title={`${rideIndexes.length} rides share this route`}
                alt={`${rideIndexes.length} rides share the route from ${from.name} to ${to.name}`}
              >
                <Tooltip>{rideIndexes.length} rides on this route</Tooltip>
              </Marker>
            )}
          </Fragment>
        ))}
        {rides.map(({ from, to }, index) => {
          const routeProgress = (progress + rideOffsets[index]) % 1;
          const position = routeProgress < travelFraction
            ? interpolate(from.position, to.position, routeProgress / travelFraction)
            : null;

          return (
            <Fragment key={`${from.name}-${to.name}-${index}`}>
              {position && (
                <Marker
                  position={position}
                  icon={rideIcons[index]}
                  title={`Car traveling from ${from.name} to ${to.name}`}
                  alt={`Car from ${from.name} to ${to.name}`}
                />
              )}
            </Fragment>
          );
        })}
      </MapContainer>
      <div className={styles.routeList} aria-label="Ride directions">
        {rides.map(({ from, to }, index) => (
          <div className={styles.routeItem} key={`${from.name}-${to.name}-${index}`}>
            <i className={styles.routeColor} style={{ backgroundColor: rideColors[index] }} />
            <span><strong>From:</strong> {from.name} <span aria-hidden="true">→</span> <strong>Arriving at:</strong> {to.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
