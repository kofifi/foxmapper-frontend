import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import {
    MapContainer,
    TileLayer,
    Marker,
    Polyline,
    Popup,
    useMap,
    useMapEvents,
    Circle,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L, { LatLngTuple } from 'leaflet';
import type { DeliveryRunDto } from '../types';
import type { ApiDeliveryRun, UpdateCourierLocationRequest } from '../api';
import { mapDeliveryRun, updateCourierLocation } from '../api';

const fallbackHost =
    typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const API_BASE_URL: string =
    import.meta.env.VITE_API_BASE_URL ?? `https://${fallbackHost}:7037`;

const FOLLOW_ZOOM = 18;

// Naprawa domyślnych ikonek Leaflet
const DefaultIcon = L.icon({
    iconUrl:
        'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    iconRetinaUrl:
        'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    shadowUrl:
        'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

type FitBoundsProps = {
    coords: LatLngTuple[];
    enabled?: boolean;
};

function FitBounds({ coords, enabled = true }: FitBoundsProps) {
    const map = useMap();

    useEffect(() => {
        if (!enabled) return;
        if (coords.length === 0) return;
        const bounds = L.latLngBounds(coords); // tu już czysty LatLngTuple[]
        map.fitBounds(bounds, { padding: [20, 20] });
    }, [coords, enabled, map]);

    return null;
}

type DeliveryRunMapProps = {
    runId: number;
};

type FollowModeControllerProps = {
    setFollow: (value: boolean) => void;
    blockAutoOffRef: MutableRefObject<boolean>;
};

function FollowModeController({ setFollow, blockAutoOffRef }: FollowModeControllerProps) {
    useMapEvents({
        dragstart: () => {
            if (blockAutoOffRef.current) return;
            setFollow(false);
        },
        zoomstart: () => {
            if (blockAutoOffRef.current) return;
            setFollow(false);
        },
    });
    return null;
}

type FollowUserLocationProps = {
    position: LatLngTuple | null;
    follow: boolean;
    followZoom: number;
    recenterKey: number;
    hasCenteredRef: MutableRefObject<boolean>;
};

function MapStatePersistence() {
    useMapEvents({
        moveend: (event) => {
            const map = event.target;
            const center = map.getCenter();
            const zoom = map.getZoom();
            const payload = JSON.stringify({
                lat: center.lat,
                lng: center.lng,
                zoom,
            });
            localStorage.setItem('foxmapper.mapView', payload);
        },
        zoomend: (event) => {
            const map = event.target;
            const center = map.getCenter();
            const zoom = map.getZoom();
            const payload = JSON.stringify({
                lat: center.lat,
                lng: center.lng,
                zoom,
            });
            localStorage.setItem('foxmapper.mapView', payload);
        },
    });
    return null;
}


function FollowUserLocation({
    position,
    follow,
    followZoom,
    recenterKey,
    hasCenteredRef,
}: FollowUserLocationProps) {
    const map = useMap();
    const lastRecenterKeyRef = useRef(0);

    useEffect(() => {
        if (!follow) return;
        if (!position) return;
        const shouldRecenter = recenterKey !== lastRecenterKeyRef.current;
        if (shouldRecenter || !hasCenteredRef.current) {
            lastRecenterKeyRef.current = recenterKey;
            map.setView(position, followZoom, { animate: true });
            hasCenteredRef.current = true;
            return;
        }
        map.panTo(position, { animate: true });
    }, [follow, followZoom, hasCenteredRef, map, position, recenterKey]);

    return null;
}


export function DeliveryRunMap({ runId }: DeliveryRunMapProps) {
    const [deliveryRun, setDeliveryRun] = useState<DeliveryRunDto | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [deliveredPackageIds, setDeliveredPackageIds] = useState<number[]>([]);
    const [panelCollapsed, setPanelCollapsed] = useState<boolean>(false);
    const [manualTargetId, setManualTargetId] = useState<number | null>(null);
    const [undoDeliveryId, setUndoDeliveryId] = useState<number | null>(null);
    const [undoTimeoutId, setUndoTimeoutId] = useState<number | null>(null);

    const [userPosition, setUserPosition] = useState<LatLngTuple | null>(null);
    const [userAccuracyM, setUserAccuracyM] = useState<number | null>(null);
    const [userHeadingDeg, setUserHeadingDeg] = useState<number | null>(null);
    const [geoError, setGeoError] = useState<string | null>(null);
    const [follow, setFollow] = useState<boolean>(true);
    const [recenterKey, setRecenterKey] = useState<number>(0);

    const lastLocationSentAtMs = useRef<number>(0);
    const hasCenteredRef = useRef<boolean>(false);
    const blockAutoOffRef = useRef<boolean>(true);
    const autoDeliverLockRef = useRef<boolean>(false);

    const storedView = useMemo(() => {
        try {
            const raw = localStorage.getItem('foxmapper.mapView');
            if (!raw) return null;
            const parsed = JSON.parse(raw) as { lat: number; lng: number; zoom: number };
            if (!Number.isFinite(parsed.lat) || !Number.isFinite(parsed.lng) || !Number.isFinite(parsed.zoom)) {
                return null;
            }
            return parsed;
        } catch {
            return null;
        }
    }, []);

    const refreshRun = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/deliveryruns/${runId}`);
            if (!res.ok) {
                throw new Error(`API error: ${res.status}`);
            }
            const data = (await res.json()) as ApiDeliveryRun;
            const mapped = mapDeliveryRun(data);
            setDeliveryRun(mapped);
            localStorage.setItem(
                `foxmapper.run.${runId}`,
                JSON.stringify(mapped),
            );
            return;
        } catch (e) {
            const cached = localStorage.getItem(`foxmapper.run.${runId}`);
            if (cached) {
                try {
                    setDeliveryRun(JSON.parse(cached) as DeliveryRunDto);
                    return;
                } catch {
                    // fall through
                }
            }
            throw e;
        }
    }, [runId]);

    useEffect(() => {
        const loadRun = async () => {
            setLoading(true);
            setError(null);

            try {
                await refreshRun();
            } catch (e) {
                console.error(e);
                const msg =
                    e instanceof Error ? e.message : 'Unknown error while loading run';
                setError(msg);
                setDeliveryRun(null);
            } finally {
                setLoading(false);
            }
        };

        void loadRun();
    }, [refreshRun, runId]);

    useEffect(() => {
        setDeliveredPackageIds([]);
        hasCenteredRef.current = false;
        blockAutoOffRef.current = true;
        setPanelCollapsed(false);
        setManualTargetId(null);
        setUndoDeliveryId(null);
    }, [runId]);

    useEffect(() => {
        const interval = setInterval(() => {
            void (async () => {
                try {
                    await refreshRun();
                } catch (e) {
                    console.error(e);
                }
            })();
        }, 2000);

        return () => clearInterval(interval);
    }, [refreshRun, runId]);

    useEffect(() => {
        if (!('geolocation' in navigator)) {
            setGeoError('Geolocation is not supported in this browser.');
            return;
        }

        const id = navigator.geolocation.watchPosition(
            (pos) => {
                setGeoError(null);
                setUserPosition([pos.coords.latitude, pos.coords.longitude]);
                setUserAccuracyM(Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null);
                const heading = pos.coords.heading;
                setUserHeadingDeg(Number.isFinite(heading) ? heading : null);
            },
            (err) => {
                setGeoError(err.message || 'Geolocation error.');
            },
            {
                enableHighAccuracy: true,
                maximumAge: 0,
                timeout: 8000,
            },
        );

        return () => navigator.geolocation.clearWatch(id);
    }, []);

    useEffect(() => {
        if (!userPosition) return;
        if (!hasCenteredRef.current) {
            setFollow(true);
            setRecenterKey((prev) => prev + 1);
            blockAutoOffRef.current = true;
            const timeout = setTimeout(() => {
                blockAutoOffRef.current = false;
            }, 300);
            return () => clearTimeout(timeout);
        }

        return undefined;
    }, [userPosition]);

    useEffect(() => {
        if (!deliveryRun?.courierId) return;
        if (!userPosition) return;

        const location: UpdateCourierLocationRequest = {
            lat: userPosition[0],
            lng: userPosition[1],
            accuracyM: userAccuracyM ?? undefined,
            observedAtUtc: new Date().toISOString(),
        };

        const now = Date.now();
        if (now - lastLocationSentAtMs.current < 1000) return;
        lastLocationSentAtMs.current = now;

        void (async () => {
            try {
                await updateCourierLocation(deliveryRun.courierId, location);
            } catch (e) {
                console.error(e);
            }
        })();
    }, [deliveryRun?.courierId, userAccuracyM, userPosition]);


    const deliveredSet = useMemo(
        () => new Set(deliveredPackageIds),
        [deliveredPackageIds],
    );

    const gpsStatus = useMemo(() => {
        if (geoError) return 'lost';
        if (userAccuracyM && userAccuracyM > 60) return 'weak';
        return 'ok';
    }, [geoError, userAccuracyM]);

    const remainingPackages = useMemo(() => {
        if (!deliveryRun) return [];
        return deliveryRun.packages.filter((p) => !deliveredSet.has(p.id));
    }, [deliveryRun, deliveredSet]);

    const orderedStops = useMemo(() => {
        if (!deliveryRun) return [];
        return deliveryRun.routeStops
            .slice()
            .sort((a, b) => a.orderIndex - b.orderIndex);
    }, [deliveryRun]);

    const targetPackage = useMemo(() => {
        if (!deliveryRun) return null;

        if (manualTargetId) {
            const manual = deliveryRun.packages.find((p) => p.id === manualTargetId);
            if (manual) return manual;
        }

        if (remainingPackages.length === 0) return null;

        if (userPosition) {
            let nearest = remainingPackages[0];
            let best = Number.POSITIVE_INFINITY;
            for (const pkg of remainingPackages) {
                const dx = pkg.lat - userPosition[0];
                const dy = pkg.lng - userPosition[1];
                const d = dx * dx + dy * dy;
                if (d < best) {
                    best = d;
                    nearest = pkg;
                }
            }
            return nearest;
        }

        const nextStop = orderedStops.find(
            (stop) => stop.type === 'Package' && stop.packageId && !deliveredSet.has(stop.packageId),
        );
        if (!nextStop?.packageId) return remainingPackages[0];
        return deliveryRun.packages.find((p) => p.id === nextStop.packageId) ?? remainingPackages[0];
    }, [deliveryRun, remainingPackages, userPosition, orderedStops, deliveredSet, manualTargetId]);

    useEffect(() => {
        if (!manualTargetId || !deliveryRun) return;
        const stillExists = deliveryRun.packages.some((p) => p.id === manualTargetId);
        if (!stillExists) {
            setManualTargetId(null);
        }
    }, [manualTargetId, deliveryRun]);

    const targetCoords = useMemo<LatLngTuple | null>(() => {
        if (!targetPackage) return null;
        return [targetPackage.lat, targetPackage.lng];
    }, [targetPackage]);

    const routeLineCoords = useMemo<LatLngTuple[]>(() => {
        if (!deliveryRun || !targetCoords) return [];

        const geom = deliveryRun.routeGeometry.map(
            (pt): LatLngTuple => [pt.lat, pt.lng],
        );

        const findClosestIndex = (coords: LatLngTuple[], point: LatLngTuple) => {
            let best = 0;
            let bestDist = Number.POSITIVE_INFINITY;
            for (let i = 0; i < coords.length; i += 1) {
                const dx = coords[i][0] - point[0];
                const dy = coords[i][1] - point[1];
                const d = dx * dx + dy * dy;
                if (d < bestDist) {
                    bestDist = d;
                    best = i;
                }
            }
            return best;
        };

        if (geom.length > 1) {
            const targetIdx = findClosestIndex(geom, targetCoords);
            if (userPosition) {
                const userIdx = findClosestIndex(geom, userPosition);
                const start = Math.min(userIdx, targetIdx);
                const end = Math.max(userIdx, targetIdx);
                const slice = geom.slice(start, end + 1);
                if (slice.length > 1) {
                    return [userPosition, ...slice];
                }
                return geom;
            }

            const slice = geom.slice(0, targetIdx + 1);
            return slice.length > 1 ? slice : geom;
        }

        if (userPosition) return [userPosition, targetCoords];
        return [targetCoords];
    }, [deliveryRun, targetCoords, userPosition]);

    const focusCoords: LatLngTuple[] = useMemo(() => {
        const coords: LatLngTuple[] = [];
        if (userPosition) coords.push(userPosition);
        if (targetCoords) coords.push(targetCoords);
        return coords;
    }, [userPosition, targetCoords]);

    const arrowRotationDeg = userHeadingDeg ?? 0;
    const courierIcon = useMemo(
        () =>
            L.divIcon({
                className: 'courier-arrow-icon',
                html: `<div class="courier-arrow" style="transform: rotate(${arrowRotationDeg}deg)"></div>`,
                iconSize: [24, 24],
                iconAnchor: [12, 12],
            }),
        [arrowRotationDeg],
    );

    const progressText = useMemo(() => {
        if (!deliveryRun) return '';
        const delivered = deliveryRun.packages.length - remainingPackages.length;
        return `${delivered}/${deliveryRun.packages.length}`;
    }, [deliveryRun, remainingPackages.length]);

    const orderedPackageIds = useMemo(() => {
        return orderedStops
            .filter((stop) => stop.type === 'Package' && stop.packageId)
            .map((stop) => stop.packageId as number);
    }, [orderedStops]);

    const navPackageIds = useMemo(() => {
        if (orderedPackageIds.length > 0) return orderedPackageIds;
        return deliveryRun?.packages.map((pkg) => pkg.id) ?? [];
    }, [deliveryRun?.packages, orderedPackageIds]);

    const currentPointIndex = useMemo(() => {
        if (!targetPackage) return null;
        const index = navPackageIds.indexOf(targetPackage.id);
        if (index < 0) return null;
        return index + 1;
    }, [navPackageIds, targetPackage]);

    const isTargetDelivered = targetPackage ? deliveredSet.has(targetPackage.id) : false;

    const markDelivered = useCallback(
        (packageId: number) => {
            setDeliveredPackageIds((prev) =>
                prev.includes(packageId) ? prev : [...prev, packageId],
            );
            setManualTargetId(null);
            setUndoDeliveryId(packageId);

            if (undoTimeoutId) {
                window.clearTimeout(undoTimeoutId);
            }
            const id = window.setTimeout(() => {
                setUndoDeliveryId(null);
            }, 8000);
            setUndoTimeoutId(id);

            if ('vibrate' in navigator) {
                navigator.vibrate(120);
            }
            try {
                const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
                if (AudioContextCtor) {
                    const ctx = new AudioContextCtor();
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.value = 880;
                    gain.gain.value = 0.06;
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start();
                    osc.stop(ctx.currentTime + 0.08);
                    void ctx.close();
                }
            } catch {
                // ignore audio errors
            }
        },
        [undoTimeoutId],
    );

    const handleUndo = useCallback((packageId?: number) => {
        const targetId = packageId ?? undoDeliveryId;
        if (!targetId) return;
        setDeliveredPackageIds((prev) => prev.filter((id) => id !== targetId));
        if (!packageId) {
            setUndoDeliveryId(null);
        }
    }, [undoDeliveryId]);

    useEffect(() => {
        if (!userPosition || !targetCoords || !targetPackage) return;
        if (deliveredSet.has(targetPackage.id)) return;
        if (autoDeliverLockRef.current) return;

        const dx = targetCoords[0] - userPosition[0];
        const dy = targetCoords[1] - userPosition[1];
        const distanceM = Math.sqrt(dx * dx + dy * dy) * 111000;
        if (distanceM > 35) return;

        autoDeliverLockRef.current = true;
        const timeout = window.setTimeout(() => {
            markDelivered(targetPackage.id);
            autoDeliverLockRef.current = false;
        }, 1200);

        return () => {
            window.clearTimeout(timeout);
            autoDeliverLockRef.current = false;
        };
    }, [deliveredSet, markDelivered, targetCoords, targetPackage, userPosition]);

    return (
        <div style={{ height: '100%', width: '100%', position: 'relative' }}>
            {loading && (
                <div
                    style={{
                        position: 'absolute',
                        top: 8,
                        left: 8,
                        zIndex: 1000,
                        padding: '4px 8px',
                        background: 'rgba(255,255,255,0.9)',
                        borderRadius: 4,
                        fontSize: 12,
                    }}
                >
                    Loading...
                </div>
            )}

            {error && (
                <div
                    style={{
                        position: 'absolute',
                        top: 8,
                        left: 8,
                        zIndex: 1000,
                        padding: '4px 8px',
                        background: 'rgba(255,230,230,0.95)',
                        borderRadius: 4,
                        fontSize: 12,
                        color: '#b00000',
                    }}
                >
                    {error}
                </div>
            )}

            {geoError && (
                <div
                    style={{
                        position: 'absolute',
                        top: error ? 44 : 8,
                        left: 8,
                        zIndex: 1000,
                        padding: '4px 8px',
                        background: 'rgba(255,245,230,0.95)',
                        borderRadius: 4,
                        fontSize: 12,
                        color: '#7a4a00',
                    }}
                >
                    {geoError}
                </div>
            )}

            {gpsStatus !== 'ok' && (
                <div
                    style={{
                        position: 'absolute',
                        top: geoError ? 44 : 8,
                        right: 8,
                        zIndex: 1000,
                        padding: '4px 8px',
                        background: 'rgba(255,245,230,0.95)',
                        borderRadius: 999,
                        fontSize: 12,
                        color: '#7a4a00',
                        border: '1px solid rgba(122,74,0,0.2)',
                    }}
                >
                    {gpsStatus === 'lost' ? 'GPS utracony' : 'Słaby sygnał GPS'}
                </div>
            )}

            <div className="map-follow">
                <button
                    className={`map-follow__toggle${follow ? ' is-on' : ''}`}
                    onClick={() => {
                        if (follow) {
                            setFollow(false);
                            return;
                        }
                        setFollow(true);
                        setRecenterKey((prev) => prev + 1);
                    }}
                    aria-pressed={follow}
                >
                    <span className="map-follow__label">Auto-follow</span>
                    <span className="map-follow__switch" />
                </button>
            </div>

            {deliveryRun && (
                <div className={`map-panel${panelCollapsed ? ' is-collapsed' : ''}`}>
                    <div className="map-panel__header">
                        <div className="map-panel__title">Aktualny punkt</div>
                        <button
                            className="map-panel__toggle"
                            onClick={() => setPanelCollapsed((prev) => !prev)}
                            aria-label={panelCollapsed ? 'Rozwiń' : 'Zwiń'}
                            title={panelCollapsed ? 'Rozwiń' : 'Zwiń'}
                        >
                            <span
                                className={`icon-chevron ${panelCollapsed ? 'icon-chevron--down' : 'icon-chevron--up'}`}
                            />
                            <span className="sr-only">
                                {panelCollapsed ? 'Rozwiń' : 'Zwiń'}
                            </span>
                        </button>
                    </div>
                    {!panelCollapsed && (
                        <>
                            {targetPackage ? (
                                <div className="map-panel__content">
                                    <div className="map-panel__recipient">
                                        {targetPackage.recipientName || 'Odbiorca'}
                                    </div>
                                    <div className="map-panel__code">
                                        Kod: {targetPackage.externalCode || '-'}
                                    </div>
                                    <div className="map-panel__meta">
                                        Pozostało: {remainingPackages.length} paczek • Postęp: {progressText}
                                        {currentPointIndex !== null
                                            ? ` • Punkt: ${currentPointIndex}/${navPackageIds.length}`
                                            : ''}
                                    </div>
                                    <div className="map-panel__actions">
                                        <div className="map-panel__nav">
                                            <button
                                                className="map-panel__nav-button"
                                                onClick={() => {
                                                    if (!navPackageIds.length || !targetPackage) return;
                                                    const currentIndex = navPackageIds.indexOf(targetPackage.id);
                                                    const prevIndex =
                                                        currentIndex > 0
                                                            ? currentIndex - 1
                                                            : navPackageIds.length - 1;
                                                    setManualTargetId(navPackageIds[prevIndex]);
                                                }}
                                            >
                                                <span className="icon-arrow-left" />
                                                <span>Poprzedni</span>
                                            </button>
                                            <button
                                                className="map-panel__nav-button"
                                                onClick={() => {
                                                    if (!navPackageIds.length || !targetPackage) return;
                                                    const currentIndex = navPackageIds.indexOf(targetPackage.id);
                                                    const nextIndex =
                                                        currentIndex >= 0
                                                            ? (currentIndex + 1) % navPackageIds.length
                                                            : 0;
                                                    setManualTargetId(navPackageIds[nextIndex]);
                                                }}
                                            >
                                                <span>Następny</span>
                                                <span className="icon-arrow-right" />
                                            </button>
                                        </div>
                                        <button
                                            className="map-panel__button"
                                            onClick={() => {
                                                if (!targetPackage) return;
                                                markDelivered(targetPackage.id);
                                            }}
                                            disabled={isTargetDelivered}
                                        >
                                            Dostarczone
                                        </button>
                                        {isTargetDelivered && targetPackage && (
                                            <button
                                                className="map-panel__button map-panel__button--ghost"
                                                onClick={() => handleUndo(targetPackage.id)}
                                            >
                                                Cofnij dostarczenie
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="map-panel__content">
                                    Wszystkie paczki dostarczone.
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}

            <MapContainer
                center={userPosition ?? (storedView ? [storedView.lat, storedView.lng] : [52.0, 19.0])}
                zoom={userPosition ? FOLLOW_ZOOM : storedView?.zoom ?? 6}
                style={{ height: '100%', width: '100%' }}
            >
                <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution="&copy; OpenStreetMap contributors"
                />

                <FollowModeController setFollow={setFollow} blockAutoOffRef={blockAutoOffRef} />
                <FollowUserLocation
                    position={userPosition}
                    follow={follow}
                    followZoom={FOLLOW_ZOOM}
                    recenterKey={recenterKey}
                    hasCenteredRef={hasCenteredRef}
                />
                <MapStatePersistence />

                {userPosition && (
                    <>
                        <Marker position={userPosition} icon={courierIcon}>
                            <Popup>
                                Twoja pozycja
                                {userAccuracyM ? ` (±${Math.round(userAccuracyM)} m)` : ''}
                            </Popup>
                        </Marker>
                        {userAccuracyM && userAccuracyM > 0 && (
                            <Circle
                                center={userPosition}
                                radius={userAccuracyM}
                                pathOptions={{ color: '#1e88e5', weight: 1, fillColor: '#1e88e5', fillOpacity: 0.12 }}
                            />
                        )}
                    </>
                )}

                {targetCoords && (
                    <Marker position={targetCoords}>
                        <Popup>
                            <div>
                                <b>{targetPackage?.recipientName}</b>
                                <br />
                                Code: {targetPackage?.externalCode}
                            </div>
                        </Popup>
                    </Marker>
                )}

                {routeLineCoords.length > 0 && (
                    <Polyline positions={routeLineCoords} pathOptions={{ color: '#ff9800' }} />
                )}

                {focusCoords.length > 0 && (
                    <FitBounds coords={focusCoords} enabled={!userPosition} />
                )}
            </MapContainer>
        </div>
    );
}
