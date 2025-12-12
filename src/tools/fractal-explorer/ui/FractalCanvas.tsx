import { useEffect, useRef, useCallback, useState } from 'react';
import Decimal from 'decimal.js';
import { FractalType, FRACTAL_CONFIGS } from '../data/FractalTypes';
import { PrecisionMode, PRECISION_CONFIGS } from '../data/PrecisionModes';
import { WebGPURenderer } from '../logic/WebGPURenderer';

// Configure Decimal for high precision
Decimal.set({ precision: 50 });

interface FractalCanvasProps {
    fractalType: FractalType;
    paletteId: string;
    maxIterations: number;
    precisionMode: PrecisionMode;
    juliaReal?: number;
    juliaImag?: number;
    onZoomChange?: (zoom: number) => void;
    fpsRef?: React.RefObject<HTMLDivElement>;
}

interface ViewportState {
    centerReal: Decimal;
    centerImag: Decimal;
    zoom: Decimal;
}

export const FractalCanvas: React.FC<FractalCanvasProps> = ({
    fractalType,
    paletteId,
    maxIterations,
    precisionMode,
    juliaReal,
    juliaImag,
    onZoomChange,
    fpsRef
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rendererRef = useRef<WebGPURenderer | null>(null);
    const viewportRef = useRef<ViewportState | null>(null);
    const isDraggingRef = useRef(false);
    const lastMousePosRef = useRef({ x: 0, y: 0 });
    const lastTouchDistanceRef = useRef(0);
    const animationFrameRef = useRef<number | null>(null);
    const initializingRef = useRef(false);
    const [initError, setInitError] = useState<string | null>(null);

    // FPS tracking
    const fpsTrackingRef = useRef({ frameCount: 0, lastTime: performance.now() });
    const renderLoopRef = useRef<number | null>(null);

    // Store props in ref for use in callbacks
    const propsRef = useRef({ fractalType, paletteId, maxIterations, precisionMode, juliaReal, juliaImag, onZoomChange, fpsRef });
    propsRef.current = { fractalType, paletteId, maxIterations, precisionMode, juliaReal, juliaImag, onZoomChange, fpsRef };

    // Update FPS counter - direct DOM manipulation, no React state
    const updateFps = useCallback(() => {
        const now = performance.now();
        fpsTrackingRef.current.frameCount++;

        const elapsed = now - fpsTrackingRef.current.lastTime;
        if (elapsed >= 500) {
            const fps = Math.round((fpsTrackingRef.current.frameCount * 1000) / elapsed);
            fpsTrackingRef.current.frameCount = 0;
            fpsTrackingRef.current.lastTime = now;

            const fpsElement = propsRef.current.fpsRef?.current;
            if (fpsElement) {
                fpsElement.textContent = `${fps} FPS`;
            }
        }
    }, []);

    // Render the fractal (single frame)
    const renderFrame = useCallback(() => {
        if (!rendererRef.current || !viewportRef.current) return;

        const props = propsRef.current;
        const config = FRACTAL_CONFIGS[props.fractalType];

        // Update precision mode on renderer
        rendererRef.current.setPrecision(props.precisionMode);

        // Dynamically increase iterations based on zoom level for deeper detail
        const zoomLevel = Math.log10(viewportRef.current.zoom.toNumber());
        const dynamicIterations = Math.min(
            10000,
            Math.max(props.maxIterations, Math.floor(props.maxIterations * (1 + zoomLevel * 0.5)))
        );

        rendererRef.current.render({
            centerReal: viewportRef.current.centerReal,
            centerImag: viewportRef.current.centerImag,
            zoom: viewportRef.current.zoom,
            maxIterations: dynamicIterations,
            fractalType: props.fractalType,
            paletteId: props.paletteId,
            juliaReal: props.juliaReal ?? config.juliaC?.real ?? -0.7,
            juliaImag: props.juliaImag ?? config.juliaC?.imag ?? 0.27015
        });

        updateFps();
    }, [updateFps]);

    // Continuous render loop for FPS tracking
    const startRenderLoop = useCallback(() => {
        const loop = () => {
            renderFrame();
            renderLoopRef.current = requestAnimationFrame(loop);
        };
        renderLoopRef.current = requestAnimationFrame(loop);
    }, [renderFrame]);

    const stopRenderLoop = useCallback(() => {
        if (renderLoopRef.current) {
            cancelAnimationFrame(renderLoopRef.current);
            renderLoopRef.current = null;
        }
    }, []);

    // Schedule a single render
    const scheduleRender = useCallback(() => {
        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
        }
        animationFrameRef.current = requestAnimationFrame(() => {
            renderFrame();
            animationFrameRef.current = null;
        });
    }, [renderFrame]);

    // Initialize canvas and WebGPU renderer
    const initCanvas = useCallback(async () => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        // Account for device pixel ratio (Retina/HiDPI displays)
        const dpr = window.devicePixelRatio || 1;
        const width = Math.floor(rect.width * dpr);
        const height = Math.floor(rect.height * dpr);

        if (!rendererRef.current) {
            // Prevent multiple simultaneous initialization attempts
            if (initializingRef.current) return;
            initializingRef.current = true;

            try {
                rendererRef.current = await WebGPURenderer.create(canvas);
                setInitError(null);
            } catch (e) {
                console.error('Failed to initialize WebGPU:', e);
                setInitError(e instanceof Error ? e.message : 'WebGPU initialization failed');
                initializingRef.current = false;
                return;
            }
            initializingRef.current = false;
        }

        rendererRef.current.resize(width, height);

        const props = propsRef.current;
        const config = FRACTAL_CONFIGS[props.fractalType];

        if (!viewportRef.current) {
            viewportRef.current = {
                centerReal: new Decimal(config.defaultCenter.real),
                centerImag: new Decimal(config.defaultCenter.imag),
                zoom: new Decimal(config.defaultZoom)
            };
            props.onZoomChange?.(config.defaultZoom);
        }

        renderFrame();
    }, [renderFrame]);

    // Pan the viewport using Decimal arithmetic
    const pan = useCallback((deltaX: number, deltaY: number) => {
        if (!viewportRef.current) return;

        const { centerReal, centerImag, zoom } = viewportRef.current;

        // deltaX / zoom and deltaY / zoom using Decimal
        const dx = new Decimal(deltaX).dividedBy(zoom);
        const dy = new Decimal(deltaY).dividedBy(zoom);

        // Dragging right (positive deltaX) should move view left (decrease centerReal)
        // Dragging down (positive deltaY) should move view up in math coords (increase centerImag)
        viewportRef.current = {
            centerReal: centerReal.minus(dx),
            centerImag: centerImag.plus(dy),
            zoom
        };

        scheduleRender();
    }, [scheduleRender]);

    // Zoom the viewport using Decimal arithmetic
    const zoom = useCallback((factor: number, screenX: number, screenY: number) => {
        if (!viewportRef.current || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const { centerReal, centerImag, zoom: currentZoom } = viewportRef.current;

        // Get max zoom for current precision mode
        const maxZoom = PRECISION_CONFIGS[propsRef.current.precisionMode].maxZoom;

        // Canvas coordinates
        const canvasX = screenX - rect.left;
        const canvasY = screenY - rect.top;
        const halfWidth = rect.width / 2;
        const halfHeight = rect.height / 2;

        // Convert to complex plane coordinates before zoom (using Decimal)
        // Screen Y increases downward, math Y increases upward
        const offsetX = new Decimal(canvasX - halfWidth).dividedBy(currentZoom);
        const offsetY = new Decimal(halfHeight - canvasY).dividedBy(currentZoom); // Flip Y
        const complexX = centerReal.plus(offsetX);
        const complexY = centerImag.plus(offsetY);

        // Apply zoom with precision-specific limit
        let newZoom = currentZoom.times(factor);
        if (newZoom.lessThan(10)) {
            newZoom = new Decimal(10);
        } else if (newZoom.greaterThan(maxZoom)) {
            newZoom = new Decimal(maxZoom);
        }

        // Adjust center to keep point under cursor stationary
        const newOffsetX = new Decimal(canvasX - halfWidth).dividedBy(newZoom);
        const newOffsetY = new Decimal(halfHeight - canvasY).dividedBy(newZoom); // Flip Y
        const newCenterReal = complexX.minus(newOffsetX);
        const newCenterImag = complexY.minus(newOffsetY);

        viewportRef.current = {
            centerReal: newCenterReal,
            centerImag: newCenterImag,
            zoom: newZoom
        };

        // Report zoom change (as number for display)
        propsRef.current.onZoomChange?.(newZoom.toNumber());

        scheduleRender();
    }, [scheduleRender]);

    // Mouse handlers
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        isDraggingRef.current = true;
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    }, []);

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (!isDraggingRef.current) return;

        const deltaX = e.clientX - lastMousePosRef.current.x;
        const deltaY = e.clientY - lastMousePosRef.current.y;
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };

        pan(deltaX, deltaY);
    }, [pan]);

    const handleMouseUp = useCallback(() => {
        isDraggingRef.current = false;
    }, []);

    const handleWheel = useCallback((e: WheelEvent) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
        zoom(factor, e.clientX, e.clientY);
    }, [zoom]);

    // Touch handlers
    const handleTouchStart = useCallback((e: React.TouchEvent) => {
        if (e.touches.length === 1) {
            isDraggingRef.current = true;
            lastMousePosRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY
            };
        } else if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            lastTouchDistanceRef.current = Math.sqrt(dx * dx + dy * dy);
        }
    }, []);

    const handleTouchMove = useCallback((e: React.TouchEvent) => {
        e.preventDefault();

        if (e.touches.length === 1 && isDraggingRef.current) {
            const deltaX = e.touches[0].clientX - lastMousePosRef.current.x;
            const deltaY = e.touches[0].clientY - lastMousePosRef.current.y;
            lastMousePosRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY
            };
            pan(deltaX, deltaY);
        } else if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (lastTouchDistanceRef.current > 0) {
                const factor = distance / lastTouchDistanceRef.current;
                const centerX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
                const centerY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
                zoom(factor, centerX, centerY);
            }

            lastTouchDistanceRef.current = distance;
        }
    }, [pan, zoom]);

    const handleTouchEnd = useCallback(() => {
        isDraggingRef.current = false;
        lastTouchDistanceRef.current = 0;
    }, []);

    // Initialize on mount and start render loop
    useEffect(() => {
        let mounted = true;

        const init = async () => {
            await initCanvas();
            if (mounted && rendererRef.current) {
                startRenderLoop();
            }
        };
        init();

        const handleResize = () => { initCanvas(); };
        window.addEventListener('resize', handleResize);

        const canvas = canvasRef.current;
        if (canvas) {
            canvas.addEventListener('wheel', handleWheel, { passive: false });
        }

        return () => {
            mounted = false;
            window.removeEventListener('resize', handleResize);
            if (canvas) {
                canvas.removeEventListener('wheel', handleWheel);
            }
            stopRenderLoop();
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
            if (rendererRef.current) {
                rendererRef.current.dispose();
                rendererRef.current = null;
            }
        };
    }, [initCanvas, handleWheel, startRenderLoop, stopRenderLoop]);

    // Re-render when fractal type changes (reset viewport)
    useEffect(() => {
        const config = FRACTAL_CONFIGS[fractalType];
        viewportRef.current = {
            centerReal: new Decimal(config.defaultCenter.real),
            centerImag: new Decimal(config.defaultCenter.imag),
            zoom: new Decimal(config.defaultZoom)
        };
        onZoomChange?.(config.defaultZoom);
        scheduleRender();
    }, [fractalType, scheduleRender, onZoomChange]);

    // Re-render when other params change
    useEffect(() => {
        scheduleRender();
    }, [paletteId, maxIterations, precisionMode, juliaReal, juliaImag, scheduleRender]);

    const canvasStyle: React.CSSProperties = {
        width: '100%',
        height: '100%',
        display: 'block',
        cursor: isDraggingRef.current ? 'grabbing' : 'grab',
        touchAction: 'none'
    };

    if (initError) {
        return (
            <div style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#1a1a2e',
                color: '#fff',
                padding: '20px',
                textAlign: 'center'
            }}>
                <h2 style={{ marginBottom: '10px' }}>WebGPU Not Available</h2>
                <p style={{ color: '#aaa', maxWidth: '400px' }}>
                    {initError}
                </p>
                <p style={{ color: '#888', fontSize: '0.9em', marginTop: '20px' }}>
                    WebGPU requires Chrome 113+, Edge 113+, or Firefox 121+
                </p>
            </div>
        );
    }

    return (
        <canvas
            ref={canvasRef}
            style={canvasStyle}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
        />
    );
};
