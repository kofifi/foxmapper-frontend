import { useEffect, useState } from 'react';
import type { DeliveryRunSummary } from '../types';
import { fetchAvailableRuns, startRun, updateCourierLocation } from '../api';

type RunSelectionScreenProps = {
    onRunSelected: (runId: number) => void;
};

export function RunSelectionScreen({ onRunSelected }: RunSelectionScreenProps) {
    const [runs, setRuns] = useState<DeliveryRunSummary[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [startingRunId, setStartingRunId] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [geoNotice, setGeoNotice] = useState<string | null>(null);

    // Ładowanie listy kursów przy starcie
    useEffect(() => {
        const loadRuns = async () => {
            setLoading(true);
            setError(null);
            try {
                const data = await fetchAvailableRuns();
                setRuns(data);
            } catch (e) {
                console.error(e);
                const msg =
                    e instanceof Error ? e.message : 'Failed to load available runs.';
                setError(msg);
            } finally {
                setLoading(false);
            }
        };

        void loadRuns();
    }, []);

    const handleSelectRun = async (runId: number) => {
        setStartingRunId(runId);
        setError(null);
        setGeoNotice(null);

        try {
            try {
                if (!('geolocation' in navigator)) {
                    setGeoNotice('Geolokalizacja niedostępna. Kontynuuję bez GPS.');
                } else {
                    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
                        navigator.geolocation.getCurrentPosition(resolve, reject, {
                            enableHighAccuracy: true,
                            timeout: 8000,
                            maximumAge: 1000,
                        });
                    });

                    await updateCourierLocation(1, {
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                        accuracyM: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : undefined,
                        observedAtUtc: new Date().toISOString(),
                    });
                }
            } catch (e) {
                let msg = 'Nie udało się pobrać lokalizacji. Kontynuuję bez GPS.';
                if (e && typeof e === 'object' && 'code' in e) {
                    const code = (e as GeolocationPositionError).code;
                    if (code === 1) msg = 'Brak zgody na geolokalizację. Kontynuuję bez GPS.';
                    if (code === 2) msg = 'Pozycja niedostępna. Kontynuuję bez GPS.';
                    if (code === 3) msg = 'Przekroczono czas pobierania lokalizacji. Kontynuuję bez GPS.';
                }
                setGeoNotice(msg);
            }

            // Start tworzy nowy run i zwraca jego ID.
            const startedRun = await startRun(runId);
            onRunSelected(startedRun.id);
        } catch (e) {
            console.error(e);
            const msg =
                e instanceof Error ? e.message : `Failed to start run #${runId}.`;
            setError(msg);
        } finally {
            setStartingRunId(null);
        }
    };

    return (
        <div className="run-selection">
            <h1 className="run-selection__title">Wybierz zestaw paczek</h1>

            <p className="run-selection__subtitle">
                Wybierz kurs, który chcesz doręczyć. Aplikacja poprowadzi Cię najpierw do
                punktu odbioru paczek, a potem po wszystkich adresach.
            </p>

            {loading && <div>Ładowanie dostępnych kursów...</div>}

            {error && <div className="notice notice--error">{error}</div>}

            {geoNotice && <div className="notice notice--geo">{geoNotice}</div>}

            {!loading && runs.length === 0 && !error && (
                <div className="run-selection__empty">Brak dostępnych kursów do podjęcia.</div>
            )}

            <div className="run-selection__list">
                {runs.map((run) => {
                    const isStarting = startingRunId === run.id;

                    return (
                        <div key={run.id} className="run-card">
                            <div className="run-card__header">
                                <span className="run-card__code">{run.code}</span>
                                <span className="run-card__id">ID: {run.id}</span>
                            </div>

                            {run.area && (
                                <div className="run-card__label">Obszar: {run.area}</div>
                            )}

                            <div className="run-card__count">
                                Paczki: <strong>{run.packageCount}</strong>
                            </div>

                            {(run.estimatedMinutes || run.distanceKm) && (
                                <div className="run-card__meta">
                                    {run.estimatedMinutes
                                        ? `Szacowany czas: ok. ${run.estimatedMinutes} min`
                                        : null}
                                    {run.estimatedMinutes && run.distanceKm ? ' • ' : null}
                                    {run.distanceKm ? `Dystans: ~${run.distanceKm.toFixed(1)} km` : null}
                                </div>
                            )}

                            <div className="run-card__actions">
                                <button
                                    onClick={() => void handleSelectRun(run.id)}
                                    disabled={isStarting}
                                    className={`run-card__button${isStarting ? ' is-starting' : ''}`}
                                >
                                    {isStarting ? 'Uruchamianie...' : 'Wybierz'}
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
