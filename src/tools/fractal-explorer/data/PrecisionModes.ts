export type PrecisionMode = 'double-single' | 'quad' | 'octal';

export interface PrecisionConfig {
    mode: PrecisionMode;
    name: string;
    description: string;
    floatCount: number;
    maxZoom: number;
}

export const PRECISION_CONFIGS: Record<PrecisionMode, PrecisionConfig> = {
    'double-single': {
        mode: 'double-single',
        name: 'Standard (2-float)',
        description: 'Good performance, zoom to 10^14',
        floatCount: 2,
        maxZoom: 1e14
    },
    'quad': {
        mode: 'quad',
        name: 'Quad (4-float)',
        description: 'Higher precision, zoom to 10^28, ~4x slower',
        floatCount: 4,
        maxZoom: 1e28
    },
    'octal': {
        mode: 'octal',
        name: 'Octal (8-float)',
        description: 'Maximum precision, zoom to 10^56, ~16x slower',
        floatCount: 8,
        maxZoom: 1e56
    }
};
