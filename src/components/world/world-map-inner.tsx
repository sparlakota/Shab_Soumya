"use client";

import { useEffect, useMemo, useRef } from "react";
import { GeoJSON, MapContainer, Marker, Tooltip, useMap, ZoomControl } from "react-leaflet";
import L from "leaflet";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import atlas from "world-atlas/countries-50m.json";
import { COUNTRIES } from "@/lib/countries";
import { categoryMeta } from "@/lib/place-category";
import type { Place, PlaceCategory } from "@/lib/database.types";

// An illustrated map drawn from country outlines instead of map tiles.
const PASTELS = ["#ffc9d6", "#ffd9b3", "#fff0a8", "#cdefc0", "#dcd0ff", "#ffc4b8", "#f6d2f0"];
const SAVED_FILL = "#ff8fab";

const PIN_EMOJI: Record<PlaceCategory, string> = {
  been_here: "📸",
  want_to_go: "💗",
  special_place: "⭐",
  next_trip: "✈️",
};

// Little drawings floating in the sea.
const DOODLES: [string, number, number][] = [
  ["🐳", -28, -122],
  ["🐙", 30, -150],
  ["⛵", 30, -45],
  ["🐠", -35, -18],
  ["🎈", 48, -165],
  ["🐢", -22, 82],
  ["🐬", 14, 148],
  ["💞", -45, 130],
  ["🦩", 12, -95],
  ["🌴", -15, -145],
];

// The atlas abbreviates some names; map those back to the names used elsewhere.
const ALIASES: Record<string, string> = {
  "United States of America": "United States",
  Vatican: "Vatican City",
  eSwatini: "Eswatini",
  "S. Sudan": "South Sudan",
  "Solomon Is.": "Solomon Islands",
  "Marshall Is.": "Marshall Islands",
  "St. Vin. and Gren.": "Saint Vincent and the Grenadines",
  "St. Kitts and Nevis": "Saint Kitts and Nevis",
  "São Tomé and Principe": "Sao Tome and Principe",
  Macedonia: "North Macedonia",
  "Côte d'Ivoire": "Ivory Coast",
  "Dem. Rep. Congo": "Democratic Republic of the Congo",
  Congo: "Republic of the Congo",
  "Dominican Rep.": "Dominican Republic",
  "Eq. Guinea": "Equatorial Guinea",
  Czechia: "Czech Republic",
  "Central African Rep.": "Central African Republic",
  "Cabo Verde": "Cape Verde",
  "Bosnia and Herz.": "Bosnia and Herzegovina",
  "Antigua and Barb.": "Antigua and Barbuda",
};

type Country = Feature<Polygon | MultiPolygon, { name: string; fill: string }>;

// Keeps a border that crosses the date line from being drawn back across the world.
function unwrap(ring: Position[]): Position[] {
  let previous = ring[0][0];
  return ring.map(([lng, lat]) => {
    while (lng - previous > 180) lng -= 360;
    while (previous - lng > 180) lng += 360;
    previous = lng;
    return [lng, lat];
  });
}

function buildWorld(): FeatureCollection<Polygon | MultiPolygon, Country["properties"]> {
  const topology = atlas as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const all = feature(topology, topology.objects.countries).features as Feature<Polygon | MultiPolygon, { name: string }>[];
  return {
    type: "FeatureCollection",
    features: all
      .filter((f) => f.properties.name !== "Antarctica")
      .map((f, i) => ({
        ...f,
        properties: { name: ALIASES[f.properties.name] ?? f.properties.name, fill: PASTELS[i % PASTELS.length] },
        geometry:
          f.geometry.type === "Polygon"
            ? { type: "Polygon", coordinates: f.geometry.coordinates.map(unwrap) }
            : { type: "MultiPolygon", coordinates: f.geometry.coordinates.map((p) => p.map(unwrap)) },
      })),
  };
}

// The pop-in/hover animation lives on an inner wrapper: Leaflet positions the
// outer element with a transform, which an animation there would overwrite.
function pinIcon(place: Place) {
  return L.divIcon({
    className: "place-pin-icon",
    html: `<div class="place-pin-inner" style="border-color:${categoryMeta(place.category).color}">${PIN_EMOJI[place.category] ?? "💗"}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

const doodleIcon = (emoji: string) =>
  L.divIcon({ className: "map-doodle", html: `<span>${emoji}</span>`, iconSize: [32, 32], iconAnchor: [16, 16] });

// Shows the whole world at whatever size the map is, including after the side
// menu is minimized or expanded.
function FitWorld() {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize({ animate: false });
      map.fitBounds([[-52, -168], [74, 178]], { animate: false });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export function WorldMapInner({
  places,
  onSelectPlace,
  onPickCountry,
}: {
  places: Place[];
  onSelectPlace: (place: Place) => void;
  onPickCountry: (country: string) => void;
}) {
  const world = useMemo(() => buildWorld(), []);
  const pick = useRef(onPickCountry);
  useEffect(() => {
    pick.current = onPickCountry;
  }, [onPickCountry]);

  // Countries with a saved place are filled in a deeper pink.
  const savedNames = new Set(places.map((p) => p.name));
  const savedKey = [...savedNames].sort().join("|");
  const style = (f?: Feature) => {
    const { name, fill } = (f as Country).properties;
    return { color: "#ffffff", weight: 1.5, fillOpacity: 1, fillColor: savedNames.has(name) ? SAVED_FILL : fill };
  };

  return (
    <MapContainer
      center={[25, 20]}
      zoom={1.5}
      minZoom={0.5}
      maxZoom={6}
      zoomSnap={0.25}
      scrollWheelZoom={false}
      zoomControl={false}
      attributionControl={false}
      preferCanvas
      className="cute-map h-full w-full"
    >
      <ZoomControl position="bottomright" />
      <FitWorld />
      <GeoJSON
        key={savedKey}
        data={world}
        style={style}
        onEachFeature={(f, layer) => {
          const { name } = (f as Country).properties;
          const path = layer as L.Path;
          const addable = COUNTRIES.some((c) => c.name === name);
          path.bindTooltip(addable ? `${name} · tap to add 💕` : name, { sticky: true, className: "place-pin-label" });
          path.on({
            mouseover: () => path.setStyle({ weight: 3, color: "#7a1f2e" }),
            mouseout: () => path.setStyle({ weight: 1.5, color: "#ffffff" }),
            click: () => addable && pick.current(name),
          });
        }}
      />
      {DOODLES.map(([emoji, lat, lng]) => (
        <Marker key={emoji} position={[lat, lng]} icon={doodleIcon(emoji)} interactive={false} keyboard={false} />
      ))}
      {places.map((p, i) => {
        // Nudge pins that share a country so each stays tappable.
        const earlier = places.slice(0, i).filter((o) => o.lat === p.lat && o.lng === p.lng).length;
        return (
          <Marker
            key={p.id}
            position={[p.lat, p.lng + earlier * 4]}
            icon={pinIcon(p)}
            eventHandlers={{ click: () => onSelectPlace(p) }}
          >
            <Tooltip direction="top" offset={[0, -20]} permanent className="place-pin-label">
              {p.name}
            </Tooltip>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
