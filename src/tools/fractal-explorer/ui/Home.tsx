import { useState, useCallback, useRef } from 'react';
import { FractalCanvas } from './FractalCanvas';
import { ControlPanel } from './ControlPanel';
import { FractalType } from '../data/FractalTypes';
import { PrecisionMode, PRECISION_CONFIGS } from '../data/PrecisionModes';

const formatZoom = (zoom: number): string => {
    return zoom.toLocaleString('en-US', { maximumFractionDigits: 0 }) + 'x';
};

const FractalExplorerHome: React.FC = () => {
    const [fractalType, setFractalType] = useState<FractalType>('mandelbrot');
    const [paletteId, setPaletteId] = useState('classic');
    const [precisionMode, setPrecisionMode] = useState<PrecisionMode>('double-single');
    const [maxIterations, setMaxIterations] = useState(500);
    const [showControls, setShowControls] = useState(false);
    const [currentZoom, setCurrentZoom] = useState(250);

    // Ref for direct FPS DOM updates (bypasses React state)
    const fpsDisplayRef = useRef<HTMLDivElement>(null);

    const handleZoomChange = useCallback((zoom: number) => {
        setCurrentZoom(zoom);
    }, []);

    const containerStyle: React.CSSProperties = {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#000',
        overflow: 'hidden'
    };

    const canvasContainerStyle: React.CSSProperties = {
        width: '100%',
        height: '100%'
    };

    const settingsButtonStyle: React.CSSProperties = {
        position: 'absolute',
        top: 10,
        left: 10,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        color: 'white',
        border: 'none',
        borderRadius: '8px',
        padding: '10px 16px',
        fontSize: '1em',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        zIndex: 10
    };

    const fpsStyle: React.CSSProperties = {
        position: 'absolute',
        top: 10,
        right: 10,
        color: 'rgba(255, 255, 255, 0.7)',
        fontSize: '0.9em',
        fontFamily: 'monospace',
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        padding: '4px 8px',
        borderRadius: '4px',
        zIndex: 10
    };

    const zoomDisplayStyle: React.CSSProperties = {
        position: 'absolute',
        bottom: 10,
        left: 10,
        color: 'rgba(255, 255, 255, 0.7)',
        fontSize: '0.9em',
        fontFamily: 'monospace',
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        padding: '4px 8px',
        borderRadius: '4px',
        zIndex: 10
    };

    const titleStyle: React.CSSProperties = {
        position: 'absolute',
        bottom: 10,
        right: 10,
        color: 'rgba(255, 255, 255, 0.5)',
        fontSize: '0.9em',
        fontFamily: 'monospace',
        zIndex: 10
    };

    return (
        <div style={containerStyle}>
            <div style={canvasContainerStyle}>
                <FractalCanvas
                    fractalType={fractalType}
                    paletteId={paletteId}
                    maxIterations={maxIterations}
                    precisionMode={precisionMode}
                    onZoomChange={handleZoomChange}
                    fpsRef={fpsDisplayRef}
                />
            </div>

            <button
                style={settingsButtonStyle}
                onClick={() => setShowControls(true)}
            >
                <span style={{ fontSize: '1.2em' }}>&#9776;</span>
                <span>Settings</span>
            </button>

            <div ref={fpsDisplayRef} style={fpsStyle}>
                -- FPS
            </div>

            <div style={zoomDisplayStyle}>
                {formatZoom(currentZoom)}
                <div style={{ fontSize: '0.8em', marginTop: '2px', opacity: 0.7 }}>
                    {PRECISION_CONFIGS[precisionMode].name}
                </div>
            </div>

            {showControls && (
                <ControlPanel
                    fractalType={fractalType}
                    paletteId={paletteId}
                    precisionMode={precisionMode}
                    maxIterations={maxIterations}
                    onFractalTypeChange={setFractalType}
                    onPaletteChange={setPaletteId}
                    onPrecisionModeChange={setPrecisionMode}
                    onMaxIterationsChange={setMaxIterations}
                    onClose={() => setShowControls(false)}
                />
            )}

            <div style={titleStyle}>
                Fractal Explorer
            </div>
        </div>
    );
};

export default FractalExplorerHome;
