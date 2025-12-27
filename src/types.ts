export type PackageDto = {
    id: number;
    externalCode: string;
    recipientName: string;
    lat: number;
    lng: number;
    status: string;
};

export type RouteStopDto = {
    orderIndex: number;
    type: string;
    packageId: number | null;
    lat: number;
    lng: number;
};

export type RoutePointDto = {
    lat: number;
    lng: number;
};

export type CourierLocationDto = {
    lat: number;
    lng: number;
    accuracyM?: number;
    headingDeg?: number;
    speedMps?: number;
    observedAtUtc: string;
};

export type DeliveryRunDto = {
    id: number;
    courierId: number;
    depotId: number;
    status: string;
    startTimeUtc: string;
    endTimeUtc: string | null;
    courierLocation?: CourierLocationDto | null;
    packages: PackageDto[];
    routeStops: RouteStopDto[];
    routeGeometry: RoutePointDto[];
};

export type DeliveryRunSummary = {
    id: number;
    code: string;          // np. "Run #1234"
    area: string;          // np. "Kraków – Krowodrza"
    packageCount: number;  // ile paczek w kursie
    estimatedMinutes?: number;
    distanceKm?: number;
};
