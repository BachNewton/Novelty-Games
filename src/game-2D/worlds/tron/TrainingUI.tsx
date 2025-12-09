import React, { useState } from 'react';
import { GenerationStats } from './GeneticAlgorithm';

interface TrainingUIProps {
    stats: GenerationStats[];
    currentGeneration: number;
    totalGenerations: number;
    isTraining: boolean;
    onStart: () => void;
    onStop: () => void;
    onSave: () => void;
    onLoad: () => void;
    onExportStats: () => void;
    onGenerationsChange: (generations: number) => void;
}

export const TrainingUI: React.FC<TrainingUIProps> = ({
    stats,
    currentGeneration,
    totalGenerations,
    isTraining,
    onStart,
    onStop,
    onSave,
    onLoad,
    onExportStats,
    onGenerationsChange
}) => {
    const [expanded, setExpanded] = useState(true);

    const currentStats = stats.length > 0 ? stats[stats.length - 1] : null;
    const progress = totalGenerations > 0 ? (currentGeneration / totalGenerations) * 100 : 0;

    const containerStyle: React.CSSProperties = {
        position: 'absolute',
        top: '10px',
        right: '10px',
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
        color: '#00FF00',
        padding: '15px',
        borderRadius: '8px',
        fontFamily: 'monospace',
        fontSize: '14px',
        minWidth: '300px',
        maxWidth: '400px',
        border: '2px solid #00FF00',
        zIndex: 1000,
        pointerEvents: 'auto'
    };

    const buttonStyle: React.CSSProperties = {
        backgroundColor: '#00FF00',
        color: '#000',
        border: 'none',
        padding: '8px 16px',
        marginRight: '8px',
        marginTop: '8px',
        cursor: 'pointer',
        borderRadius: '4px',
        fontFamily: 'monospace',
        fontWeight: 'bold'
    };

    const disabledButtonStyle: React.CSSProperties = {
        ...buttonStyle,
        backgroundColor: '#555',
        cursor: 'not-allowed'
    };

    const graphStyle: React.CSSProperties = {
        width: '100%',
        height: '100px',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        border: '1px solid #00FF00',
        marginTop: '10px',
        position: 'relative'
    };

    const inputStyle: React.CSSProperties = {
        backgroundColor: '#111',
        color: '#00FF00',
        border: '1px solid #00FF00',
        padding: '8px',
        borderRadius: '4px',
        fontFamily: 'monospace',
        fontSize: '14px',
        width: '100%',
        marginTop: '10px'
    };

    return (
        <div style={containerStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ margin: 0, color: '#00FFFF' }}>AI Training</h3>
                <button
                    onClick={() => setExpanded(!expanded)}
                    style={{ ...buttonStyle, padding: '4px 8px' }}
                >
                    {expanded ? '−' : '+'}
                </button>
            </div>

            {expanded && (
                <>
                    {/* Generation Config */}
                    <div style={{ marginBottom: '15px' }}>
                        <label style={{ display: 'block', marginBottom: '5px' }}>
                            Generations:
                        </label>
                        <input
                            type="number"
                            min="1"
                            max="1000"
                            value={totalGenerations}
                            onChange={(e) => onGenerationsChange(parseInt(e.target.value) || 100)}
                            disabled={isTraining}
                            style={{
                                ...inputStyle,
                                marginTop: '0',
                                opacity: isTraining ? 0.5 : 1,
                                cursor: isTraining ? 'not-allowed' : 'text'
                            }}
                        />
                    </div>

                    {/* Progress Bar */}
                    <div style={{ marginBottom: '15px' }}>
                        <div style={{ marginBottom: '5px' }}>
                            Generation {currentGeneration} / {totalGenerations}
                        </div>
                        <div style={{
                            width: '100%',
                            height: '20px',
                            backgroundColor: 'rgba(0, 255, 0, 0.2)',
                            borderRadius: '4px',
                            overflow: 'hidden'
                        }}>
                            <div style={{
                                width: `${progress}%`,
                                height: '100%',
                                backgroundColor: '#00FF00',
                                transition: 'width 0.3s ease'
                            }} />
                        </div>
                    </div>

                    {/* Current Stats */}
                    {currentStats && (
                        <div style={{ marginBottom: '15px' }}>
                            <div><strong>Best Fitness:</strong> {currentStats.bestFitness.toFixed(2)}</div>
                            <div><strong>Avg Fitness:</strong> {currentStats.averageFitness.toFixed(2)}</div>
                            <div><strong>Worst Fitness:</strong> {currentStats.worstFitness.toFixed(2)}</div>
                        </div>
                    )}

                    {/* Simple Fitness Graph */}
                    {stats.length > 0 && (
                        <div style={graphStyle}>
                            <FitnessGraph stats={stats} />
                        </div>
                    )}

                    {/* Controls */}
                    <div style={{ marginTop: '15px' }}>
                        <button
                            onClick={onStart}
                            disabled={isTraining}
                            style={isTraining ? disabledButtonStyle : buttonStyle}
                        >
                            Start Training
                        </button>
                        <button
                            onClick={onStop}
                            disabled={!isTraining}
                            style={!isTraining ? disabledButtonStyle : buttonStyle}
                        >
                            Stop
                        </button>
                    </div>

                    <div>
                        <button onClick={onSave} style={buttonStyle}>
                            Save Best AI
                        </button>
                        <button onClick={onLoad} style={buttonStyle}>
                            Load AI
                        </button>
                    </div>

                    <div>
                        <button onClick={onExportStats} style={buttonStyle}>
                            Export Stats
                        </button>
                    </div>
                </>
            )}
        </div>
    );
};

const FitnessGraph: React.FC<{ stats: GenerationStats[] }> = ({ stats }) => {
    if (stats.length === 0) return null;

    const maxFitness = Math.max(...stats.map(s => s.bestFitness));
    const minFitness = Math.min(...stats.map(s => s.worstFitness));
    const range = maxFitness - minFitness || 1;

    const width = 100; // percentage
    const height = 100; // pixels
    const padding = 10;

    const normalize = (value: number) => {
        return height - padding - ((value - minFitness) / range) * (height - 2 * padding);
    };

    const points = stats.map((stat, index) => {
        const x = (index / Math.max(stats.length - 1, 1)) * (width - 2);
        const y = normalize(stat.bestFitness);
        return `${x}%,${y}`;
    }).join(' ');

    const avgPoints = stats.map((stat, index) => {
        const x = (index / Math.max(stats.length - 1, 1)) * (width - 2);
        const y = normalize(stat.averageFitness);
        return `${x}%,${y}`;
    }).join(' ');

    return (
        <svg width="100%" height="100" style={{ position: 'absolute', top: 0, left: 0 }}>
            {/* Best fitness line */}
            <polyline
                points={points}
                fill="none"
                stroke="#00FF00"
                strokeWidth="2"
            />
            {/* Average fitness line */}
            <polyline
                points={avgPoints}
                fill="none"
                stroke="#00FFFF"
                strokeWidth="1"
                strokeDasharray="3,3"
            />

            {/* Legend */}
            <text x="5" y="15" fill="#00FF00" fontSize="10" fontFamily="monospace">
                Best
            </text>
            <text x="5" y="30" fill="#00FFFF" fontSize="10" fontFamily="monospace">
                Avg
            </text>
        </svg>
    );
};
