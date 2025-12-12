import { FractalType, FRACTAL_CONFIGS } from '../data/FractalTypes';
import { ColorPalette, COLOR_PALETTES } from '../data/ColorPalettes';
import { PrecisionMode, PRECISION_CONFIGS } from '../data/PrecisionModes';

interface ControlPanelProps {
    fractalType: FractalType;
    paletteId: string;
    precisionMode: PrecisionMode;
    maxIterations: number;
    onFractalTypeChange: (type: FractalType) => void;
    onPaletteChange: (paletteId: string) => void;
    onPrecisionModeChange: (mode: PrecisionMode) => void;
    onMaxIterationsChange: (iterations: number) => void;
    onClose: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
    fractalType,
    paletteId,
    precisionMode,
    maxIterations,
    onFractalTypeChange,
    onPaletteChange,
    onPrecisionModeChange,
    onMaxIterationsChange,
    onClose
}) => {
    const overlayStyle: React.CSSProperties = {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 100
    };

    const panelStyle: React.CSSProperties = {
        position: 'fixed',
        top: 0,
        left: 0,
        bottom: 0,
        width: '280px',
        backgroundColor: '#1a1a2e',
        color: 'white',
        padding: '20px',
        overflowY: 'auto',
        zIndex: 101,
        boxShadow: '2px 0 10px rgba(0,0,0,0.5)'
    };

    const headerStyle: React.CSSProperties = {
        fontSize: '1.5em',
        fontWeight: 'bold',
        marginBottom: '20px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
    };

    const closeButtonStyle: React.CSSProperties = {
        background: 'none',
        border: 'none',
        color: 'white',
        fontSize: '1.5em',
        cursor: 'pointer',
        padding: '5px 10px'
    };

    const sectionStyle: React.CSSProperties = {
        marginBottom: '24px'
    };

    const labelStyle: React.CSSProperties = {
        display: 'block',
        marginBottom: '8px',
        fontWeight: 'bold',
        fontSize: '0.9em',
        color: '#aaa'
    };

    const selectStyle: React.CSSProperties = {
        width: '100%',
        padding: '10px',
        fontSize: '1em',
        backgroundColor: '#2a2a4a',
        color: 'white',
        border: '1px solid #444',
        borderRadius: '6px',
        cursor: 'pointer'
    };

    const descriptionStyle: React.CSSProperties = {
        fontSize: '0.8em',
        color: '#888',
        marginTop: '4px'
    };

    const fractalTypes = Object.keys(FRACTAL_CONFIGS) as FractalType[];
    const precisionModes = Object.keys(PRECISION_CONFIGS) as PrecisionMode[];

    return (
        <>
            <div style={overlayStyle} onClick={onClose} />
            <div style={panelStyle}>
                <div style={headerStyle}>
                    <span>Settings</span>
                    <button style={closeButtonStyle} onClick={onClose}>
                        &times;
                    </button>
                </div>

                <div style={sectionStyle}>
                    <label style={labelStyle}>Fractal Type</label>
                    <select
                        style={selectStyle}
                        value={fractalType}
                        onChange={(e) => onFractalTypeChange(e.target.value as FractalType)}
                    >
                        {fractalTypes.map((type) => (
                            <option key={type} value={type}>
                                {FRACTAL_CONFIGS[type].name}
                            </option>
                        ))}
                    </select>
                    <div style={descriptionStyle}>
                        {FRACTAL_CONFIGS[fractalType].description}
                    </div>
                </div>

                <div style={sectionStyle}>
                    <label style={labelStyle}>Color Palette</label>
                    <select
                        style={selectStyle}
                        value={paletteId}
                        onChange={(e) => onPaletteChange(e.target.value)}
                    >
                        {COLOR_PALETTES.map((palette: ColorPalette) => (
                            <option key={palette.id} value={palette.id}>
                                {palette.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div style={sectionStyle}>
                    <label style={labelStyle}>Precision Mode</label>
                    <select
                        style={selectStyle}
                        value={precisionMode}
                        onChange={(e) => onPrecisionModeChange(e.target.value as PrecisionMode)}
                    >
                        {precisionModes.map((mode) => (
                            <option key={mode} value={mode}>
                                {PRECISION_CONFIGS[mode].name}
                            </option>
                        ))}
                    </select>
                    <div style={descriptionStyle}>
                        {PRECISION_CONFIGS[precisionMode].description}
                    </div>
                </div>

                <div style={sectionStyle}>
                    <label style={labelStyle}>Max Iterations: {maxIterations}</label>
                    <input
                        type="range"
                        min="100"
                        max="5000"
                        step="100"
                        value={maxIterations}
                        onChange={(e) => onMaxIterationsChange(Number(e.target.value))}
                        style={{
                            width: '100%',
                            cursor: 'pointer'
                        }}
                    />
                    <div style={descriptionStyle}>
                        Higher values show more detail but reduce performance
                    </div>
                </div>

                <div style={{ ...sectionStyle, marginTop: '40px', color: '#666', fontSize: '0.85em' }}>
                    <div style={{ marginBottom: '8px' }}>
                        <strong>Controls:</strong>
                    </div>
                    <div>Drag to pan</div>
                    <div>Scroll/pinch to zoom</div>
                </div>

                <div style={{ ...sectionStyle, color: '#4a4', fontSize: '0.8em' }}>
                    GPU Accelerated
                </div>
            </div>
        </>
    );
};
