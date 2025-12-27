import { useState } from 'react';
import { RunSelectionScreen } from './components/RunSelectionScreen';
import { DeliveryRunMap } from './components/DeliveryRunMap';

function App() {
    const [currentRunId, setCurrentRunId] = useState<number | null>(null);

    const handleRunSelected = (runId: number) => {
        setCurrentRunId(runId);
    };

    const handleBackToList = () => {
        setCurrentRunId(null);
    };

    return (
        <div className="app-shell">
            {/* Górny pasek aplikacji */}
            <div className="app-header">
                {currentRunId !== null && (
                    <button onClick={handleBackToList} className="app-back-button">
                        <span className="icon-arrow-left" />
                        <span>Kursy</span>
                    </button>
                )}

                <span className="app-title">FoxMapper Kurier</span>

                {currentRunId !== null && (
                    <span className="app-run-id">Kurs ID: {currentRunId}</span>
                )}
            </div>

            {/* Główna część: wybór kursu ALBO mapa */}
            <div className="app-content">
                {currentRunId === null ? (
                    <RunSelectionScreen onRunSelected={handleRunSelected} />
                ) : (
                    <DeliveryRunMap runId={currentRunId} />
                )}
            </div>

            <div className="app-footer" />
        </div>
    );
}

export default App;
