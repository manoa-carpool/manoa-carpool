'use client';

import { useEffect, useRef } from 'react';
import { Circle, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { divIcon, type LatLngTuple } from 'leaflet';
import type { LivePerson } from '@/lib/liveActions';
import 'leaflet/dist/leaflet.css';

const initials = (name: string) => name.split(' ').map((part) => part.charAt(0)).join('').slice(0, 2).toUpperCase();

const icon = (person: LivePerson) => divIcon({
  className: '',
  html: `<span style="display:grid;place-items:center;width:38px;height:38px;border-radius:50%;
    border:3px solid ${person.isMe ? '#e0a526' : '#fff'};box-shadow:0 3px 10px rgb(0 0 0 / 35%);
    background:${person.role === 'Driver' ? '#103c30' : '#2f6fa6'};color:#fff;font:700 13px system-ui,sans-serif">
    ${person.role === 'Driver' ? '🚗' : initials(person.name)}</span>`,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
});

/** Fits everyone once when the first spots arrive, and again when the Fit button bumps `fitKey`. */
function Fit({ points, fitKey }: { points: LatLngTuple[]; fitKey: number }) {
  const map = useMap();
  const fittedFor = useRef(-1);
  useEffect(() => {
    if (!points.length || fittedFor.current === fitKey) return;
    fittedFor.current = fitKey;
    if (points.length === 1) map.setView(points[0], 16);
    else map.fitBounds(points, { padding: [40, 40], maxZoom: 17 });
  }, [map, points, fitKey]);
  return null;
}

export type RideStops = { pickup: LatLngTuple; dropoff: LatLngTuple; from: string; to: string };

const stopIcon = (label: string, color: string) => divIcon({
  className: '',
  html: `<span style="display:grid;place-items:center;width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
    background:${color};border:3px solid #fff;box-shadow:0 3px 8px rgb(0 0 0 / 30%)"><b style="transform:rotate(45deg);color:#fff;
    font:800 13px system-ui,sans-serif">${label}</b></span>`,
  iconSize: [34, 40],
  iconAnchor: [17, 38],
});
const pickupIcon = stopIcon('P', '#197653');
const dropoffIcon = stopIcon('🏁', '#d66a4c');

/** The live ride map (#189): the driver as a car, riders as initials, you outlined in gold, plus pickup and drop-off (#213). */
export default function LiveRideMap({ people, center, fitKey, stops }: { people: LivePerson[]; center: LatLngTuple; fitKey: number; stops?: RideStops }) {
  const points = [
    ...people.map((person): LatLngTuple => [person.lat, person.lng]),
    ...(stops ? [stops.pickup, stops.dropoff] : []),
  ];
  return (
    <MapContainer center={center} zoom={13} scrollWheelZoom={false} style={{ height: 320, width: '100%' }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Fit points={points} fitKey={fitKey} />
      {stops && (
        <>
          <Marker position={stops.pickup} icon={pickupIcon}>
            <Tooltip direction="top" offset={[0, -34]}>Pickup: {stops.from}</Tooltip>
          </Marker>
          <Marker position={stops.dropoff} icon={dropoffIcon}>
            <Tooltip direction="top" offset={[0, -34]} permanent>Drop-off: {stops.to}</Tooltip>
          </Marker>
        </>
      )}
      {people.map((person) => (
        <Marker key={person.userId} position={[person.lat, person.lng]} icon={icon(person)}>
          <Tooltip direction="top" offset={[0, -18]}>{person.isMe ? 'You' : person.name} · {person.role}</Tooltip>
        </Marker>
      ))}
      {people.filter((person) => person.accuracy && person.accuracy < 2000).map((person) => (
        <Circle
          key={`acc-${person.userId}`}
          center={[person.lat, person.lng]}
          radius={person.accuracy ?? 0}
          pathOptions={{ color: person.role === 'Driver' ? '#197653' : '#2f6fa6', weight: 1, fillOpacity: 0.08 }}
        />
      ))}
    </MapContainer>
  );
}
