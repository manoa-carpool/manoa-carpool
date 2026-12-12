'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { divIcon, type LatLngTuple, type LeafletMouseEvent } from 'leaflet';
import type { DemoRide } from '@/app/rides/demoRides';
import { isOnOahu, OAHU_BOUNDS, type Point } from '@/lib/matching';
import useCanHover from '@/lib/useCanHover';
import styles from './FindRideMap.module.css';
import 'leaflet/dist/leaflet.css';

export type PinMode = 'pickup' | 'dropoff';

type Props = {
  rides?: DemoRide[];
  pickup: Point | null;
  dropoff: Point | null;
  editable?: boolean;
  mode: PinMode;
  selectedId?: number;
  scrollWheelZoom?: boolean;
  doubleClickZoom?: boolean;
  onPick: (mode: PinMode, point: Point) => void;
  onSelectRide?: (id: number) => void;
  /** Called when a tap or drag lands off Oʻahu (the pin is not moved). */
  onOutside: () => void;
};

const OAHU_CENTER: LatLngTuple = [21.39, -157.93];
const CAMPUS: LatLngTuple = [21.2969, -157.8171];
const NO_RIDES: DemoRide[] = [];

const carIcon = (count: number, active: boolean) => divIcon({
  className: '',
  html: `<span class="${styles.car}${active ? ` ${styles.carActive}` : ''}">🚗${count > 1 ? `<b>${count}</b>` : ''}</span>`,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -18],
});

const pinIcon = (label: string, kind: PinMode) => divIcon({
  className: '',
  html: `<span class="${styles.pin} ${kind === 'pickup' ? styles.pinPickup : styles.pinDropoff}">${label}</span>`,
  iconSize: [34, 44],
  iconAnchor: [17, 42],
});

const dropoffDot = divIcon({ className: '', html: `<span class="${styles.dest}"></span>`, iconSize: [16, 16], iconAnchor: [8, 8] });

/** Map taps drop the pin for the current mode. */
function ClickToPin({ mode, onPick, onOutside }: { mode: PinMode; onPick: Props['onPick']; onOutside: () => void }) {
  useMapEvents({
    click(event: LeafletMouseEvent) {
      const point = { lat: event.latlng.lat, lng: event.latlng.lng };
      if (isOnOahu(point)) onPick(mode, point);
      else onOutside();
    },
  });
  return null;
}

/** Starts on every ride's pickup and campus; zooms to a ride only when the rider picks one (pins never move the map). */
function FitView({ start, focus }: { start: LatLngTuple[]; focus: LatLngTuple[] }) {
  const map = useMap();
  const startKey = JSON.stringify(start);
  const focusKey = JSON.stringify(focus);
  useEffect(() => {
    if (start.length > 1) map.fitBounds(start, { padding: [32, 32], maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, startKey]);
  useEffect(() => {
    if (focus.length > 1) map.flyToBounds(focus, { padding: [48, 48], maxZoom: 13, duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, focusKey]);
  return null;
}

/** Oʻahu pin picker with an optional overlay of open rides. */
export default function FindRideMap({
  rides = NO_RIDES, pickup, dropoff, mode, selectedId, scrollWheelZoom = true,
  editable = true, doubleClickZoom = true, onPick, onSelectRide, onOutside,
}: Props) {
  const router = useRouter();
  const canHover = useCanHover();
  // a dragged pin that ends off Oʻahu snaps back to where it was
  const dropPin = (which: PinMode, previous: Point) => (event: { target: { getLatLng: () => Point; setLatLng: (p: LatLngTuple) => void } }) => {
    const p = event.target.getLatLng();
    if (isOnOahu(p)) onPick(which, { lat: p.lat, lng: p.lng });
    else { event.target.setLatLng([previous.lat, previous.lng]); onOutside(); }
  };
  // one car marker per pickup area, listing every ride that leaves from there
  const groups = useMemo(() => {
    const byArea = new Map<string, { point: [number, number]; rides: DemoRide[] }>();
    rides.forEach((ride) => {
      if (!ride.fromPoint) return;
      const key = ride.fromPoint.join(',');
      const group = byArea.get(key) ?? { point: ride.fromPoint, rides: [] };
      group.rides.push(ride);
      byArea.set(key, group);
    });
    return [...byArea.values()];
  }, [rides]);

  const selected = rides.find((ride) => ride.id === selectedId);
  const pinPoints: LatLngTuple[] = [pickup, dropoff].filter((p): p is Point => Boolean(p)).map((p) => [p.lat, p.lng]);
  const start = useMemo<LatLngTuple[]>(() => [CAMPUS, ...groups.map((group) => group.point)], [groups]);
  const focus: LatLngTuple[] = selected?.fromPoint && selected.toPoint
    ? [selected.fromPoint, selected.toPoint, ...pinPoints]
    : [];

  return (
    <MapContainer
      center={OAHU_CENTER}
      zoom={10}
      minZoom={9}
      maxBounds={OAHU_BOUNDS}
      maxBoundsViscosity={1}
      scrollWheelZoom={scrollWheelZoom}
      doubleClickZoom={doubleClickZoom}
      className={styles.map}
      aria-label="Map of open rides on Oʻahu"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {editable && <ClickToPin mode={mode} onPick={onPick} onOutside={onOutside} />}
      <FitView start={start} focus={focus} />

      {/* Keep the same map bounds while choosing places, then show matches after search. */}
      {onSelectRide && groups.map((group) => {
        const active = group.rides.some((ride) => ride.id === selectedId);
        return (
          <Marker
            key={group.point.join(',')}
            position={group.point}
            icon={carIcon(group.rides.length, active)}
            // mouse: hover shows the rides here, and a click on a single ride opens it
            eventHandlers={canHover && group.rides.length === 1 ? { click: () => router.push(`/rides/${group.rides[0].id}`) } : undefined}
          >
            {canHover && (
              <Tooltip direction="auto" offset={[0, 0]} className={styles.tip}>
                <strong>{group.rides.length === 1 ? '1 ride' : `${group.rides.length} rides`} from {group.rides[0].from}</strong>
                {group.rides.slice(0, 4).map((ride) => (
                  <div key={ride.id}>
                    {ride.day} {ride.time} → {ride.to} · {ride.seats} {ride.seats === 1 ? 'seat' : 'seats'} · Driver {ride.driver}
                  </div>
                ))}
                {group.rides.length > 4 && <div>+{group.rides.length - 4} more</div>}
                <em>{group.rides.length === 1 ? 'Click to open this ride' : 'Click to choose a ride'}</em>
              </Tooltip>
            )}
            {/* phones (tap) and several rides (click): a list to open or highlight one */}
            {!(canHover && group.rides.length === 1) && (
              <Popup>
                <strong>{group.rides.length === 1 ? '1 ride' : `${group.rides.length} rides`} from {group.rides[0].from}</strong>
                <ul className={styles.popupList}>
                  {group.rides.map((ride) => (
                    <li key={ride.id}>
                      <button type="button" onClick={() => onSelectRide?.(ride.id)}>
                        {ride.day} {ride.time} → {ride.to}
                        <span>{ride.seats} {ride.seats === 1 ? 'seat' : 'seats'} · Driver {ride.driver}</span>
                      </button>
                      <Link href={`/rides/${ride.id}`} className={styles.open}>Open →</Link>
                    </li>
                  ))}
                </ul>
              </Popup>
            )}
          </Marker>
        );
      })}

      {selected?.fromPoint && selected.toPoint && (
        <>
          <Polyline positions={[selected.fromPoint, selected.toPoint]} pathOptions={{ color: '#197653', weight: 4, dashArray: '8 8' }} />
          <Marker position={selected.toPoint} icon={dropoffDot} interactive={false} />
        </>
      )}

      {pickup && (
        <Marker
          position={[pickup.lat, pickup.lng]}
          icon={pinIcon('A', 'pickup')}
          draggable={editable}
          eventHandlers={{ dragend: dropPin('pickup', pickup) }}
          title="Your pickup"
        />
      )}
      {dropoff && (
        <Marker
          position={[dropoff.lat, dropoff.lng]}
          icon={pinIcon('B', 'dropoff')}
          draggable={editable}
          eventHandlers={{ dragend: dropPin('dropoff', dropoff) }}
          title="Your drop-off"
        />
      )}
    </MapContainer>
  );
}
