import type {
    CourierLocationDto,
    DeliveryRunDto,
    PackageDto,
    RoutePointDto,
    RouteStopDto,
    DeliveryRunSummary,
} from './types';

// ====== TYPY ODWZOROWUJĄCE ODPOWIEDZI BACKENDU ======

export type ApiPackage = {
    id: number;
    externalCode?: string;
    ExternalCode?: string;
    recipientName?: string;
    RecipientName?: string;
    lat?: number;
    Lat?: number;
    lng?: number;
    Lng?: number;
    status?: string;
    Status?: string;
};

export type ApiRouteStop = {
    orderIndex?: number;
    OrderIndex?: number;
    type?: string;
    Type?: string;
    packageId?: number | null;
    PackageId?: number | null;
    lat?: number;
    Lat?: number;
    lng?: number;
    Lng?: number;
};

export type ApiRoutePoint = {
    lat?: number;
    Lat?: number;
    lng?: number;
    Lng?: number;
};

export type ApiDeliveryRun = {
    id: number;
    courierId?: number;
    CourierId?: number;
    depotId?: number;
    DepotId?: number;
    status?: string;
    Status?: string;
    startTimeUtc?: string;
    StartTimeUtc?: string;
    endTimeUtc?: string | null;
    EndTimeUtc?: string | null;
    courierLocation?: ApiCourierLocation | null;
    CourierLocation?: ApiCourierLocation | null;
    packages?: ApiPackage[];
    Packages?: ApiPackage[];
    routeStops?: ApiRouteStop[];
    RouteStops?: ApiRouteStop[];
    routeGeometry?: ApiRoutePoint[];
    RouteGeometry?: ApiRoutePoint[];
};

export type ApiCourierLocation = {
    lat?: number;
    Lat?: number;
    lng?: number;
    Lng?: number;
    accuracyM?: number;
    AccuracyM?: number;
    headingDeg?: number;
    HeadingDeg?: number;
    speedMps?: number;
    SpeedMps?: number;
    observedAtUtc?: string;
    ObservedAtUtc?: string;
};

export type ApiDeliveryRunSummary = {
    id: number;
    code?: string;
    Code?: string;
    area?: string;
    Area?: string;
    packageCount?: number;
    PackageCount?: number;
    estimatedMinutes?: number;
    EstimatedMinutes?: number;
    distanceKm?: number;
    DistanceKm?: number;
};

// ====== MAPOWANIE API → DTO ======

function mapPackage(api: ApiPackage): PackageDto {
    return {
        id: api.id,
        externalCode: api.externalCode ?? api.ExternalCode ?? '',
        recipientName: api.recipientName ?? api.RecipientName ?? '',
        lat: api.lat ?? api.Lat ?? 0,
        lng: api.lng ?? api.Lng ?? 0,
        status: api.status ?? api.Status ?? '',
    };
}

function mapRouteStop(api: ApiRouteStop): RouteStopDto {
    return {
        orderIndex: api.orderIndex ?? api.OrderIndex ?? 0,
        type: api.type ?? api.Type ?? '',
        packageId: api.packageId ?? api.PackageId ?? null,
        lat: api.lat ?? api.Lat ?? 0,
        lng: api.lng ?? api.Lng ?? 0,
    };
}

function mapRoutePoint(api: ApiRoutePoint): RoutePointDto {
    return {
        lat: api.lat ?? api.Lat ?? 0,
        lng: api.lng ?? api.Lng ?? 0,
    };
}

function mapCourierLocation(api: ApiCourierLocation): CourierLocationDto {
    return {
        lat: api.lat ?? api.Lat ?? 0,
        lng: api.lng ?? api.Lng ?? 0,
        accuracyM: api.accuracyM ?? api.AccuracyM,
        headingDeg: api.headingDeg ?? api.HeadingDeg,
        speedMps: api.speedMps ?? api.SpeedMps,
        observedAtUtc: api.observedAtUtc ?? api.ObservedAtUtc ?? '',
    };
}

export function mapDeliveryRun(api: ApiDeliveryRun): DeliveryRunDto {
    const pkgs = api.packages ?? api.Packages ?? [];
    const stops = api.routeStops ?? api.RouteStops ?? [];
    const geom = api.routeGeometry ?? api.RouteGeometry ?? [];
    const courierLocation = api.courierLocation ?? api.CourierLocation ?? null;

    return {
        id: api.id,
        courierId: api.courierId ?? api.CourierId ?? 0,
        depotId: api.depotId ?? api.DepotId ?? 0,
        status: api.status ?? api.Status ?? '',
        startTimeUtc: api.startTimeUtc ?? api.StartTimeUtc ?? '',
        endTimeUtc: api.endTimeUtc ?? api.EndTimeUtc ?? null,
        courierLocation: courierLocation ? mapCourierLocation(courierLocation) : null,
        packages: pkgs.map(mapPackage),
        routeStops: stops.map(mapRouteStop),
        routeGeometry: geom.map(mapRoutePoint),
    };
}

export function mapDeliveryRunSummary(api: ApiDeliveryRunSummary): DeliveryRunSummary {
    return {
        id: api.id,
        code: api.code ?? api.Code ?? `Run #${api.id}`,
        area: api.area ?? api.Area ?? '',
        packageCount: api.packageCount ?? api.PackageCount ?? 0,
        estimatedMinutes: api.estimatedMinutes ?? api.EstimatedMinutes,
        distanceKm: api.distanceKm ?? api.DistanceKm,
    };
}

// ====== KONFIGURACJA BAZOWEGO URL API ======

const fallbackHost =
    typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const API_BASE_URL: string =
    import.meta.env.VITE_API_BASE_URL ?? `https://${fallbackHost}:7037`;

// ====== FUNKCJE DO KOMUNIKACJI Z BACKENDEM ======

/**
 * Pobiera listę dostępnych kursów do wyboru przez kuriera.
 * GET /api/deliveryruns/available
 */
export async function fetchAvailableRuns(): Promise<DeliveryRunSummary[]> {
    const res = await fetch(`${API_BASE_URL}/api/deliveryruns/available`);
    if (!res.ok) {
        throw new Error(`Failed to load runs: ${res.status}`);
    }
    const data = (await res.json()) as ApiDeliveryRunSummary[];
    return data.map(mapDeliveryRunSummary);
}

/**
 * Rozpoczyna wskazany kurs.
 * POST /api/deliveryruns/{id}/start
 *
 * Backend powinien:
 * - ustawić status runu (np. InProgress),
 * - wygenerować/odświeżyć trasę (OSRM),
 * - zwrócić pełne dane DeliveryRun.
 */
export async function startRun(runId: number): Promise<DeliveryRunDto> {
    const res = await fetch(`${API_BASE_URL}/api/deliveryruns/${runId}/start`, {
        method: 'POST',
    });

    if (!res.ok) {
        throw new Error(`Failed to start run ${runId}: ${res.status}`);
    }

    const data = (await res.json()) as ApiDeliveryRun;
    return mapDeliveryRun(data);
}

export type UpdateCourierLocationRequest = {
    lat: number;
    lng: number;
    accuracyM?: number;
    headingDeg?: number;
    speedMps?: number;
    observedAtUtc?: string;
};

export async function updateCourierLocation(
    courierId: number,
    location: UpdateCourierLocationRequest,
): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/couriers/${courierId}/location`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(location),
    });

    if (!res.ok) {
        throw new Error(`Failed to update courier location: ${res.status}`);
    }
}
