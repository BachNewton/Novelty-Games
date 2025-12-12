/// <reference types="@webgpu/types" />
import { FractalType } from '../data/FractalTypes';
import { PrecisionMode } from '../data/PrecisionModes';
import Decimal from 'decimal.js';

// Configure Decimal for high precision
Decimal.set({ precision: 80, rounding: Decimal.ROUND_HALF_UP });

export interface RenderParams {
    centerReal: Decimal;
    centerImag: Decimal;
    zoom: Decimal;
    maxIterations: number;
    fractalType: FractalType;
    paletteId: string;
    juliaReal: number;
    juliaImag: number;
}

const FRACTAL_TYPE_MAP: Record<FractalType, number> = {
    mandelbrot: 0,
    julia: 1,
    burningShip: 2,
    tricorn: 3
};

const PALETTE_TYPE_MAP: Record<string, number> = {
    classic: 0,
    fire: 1,
    rainbow: 2,
    ocean: 3,
    monochrome: 4
};

// Split a Decimal into high and low float parts for double-single
function splitDouble(value: Decimal): [number, number] {
    const hi = Math.fround(value.toNumber());
    const remainder = value.minus(new Decimal(hi));
    const lo = Math.fround(remainder.toNumber());
    return [hi, lo];
}

// Split a Decimal into 4 floats for quad-double
function splitQuad(value: Decimal): [number, number, number, number] {
    const x0 = Math.fround(value.toNumber());
    let remainder = value.minus(new Decimal(x0));

    const x1 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x1));

    const x2 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x2));

    const x3 = Math.fround(remainder.toNumber());

    return [x0, x1, x2, x3];
}

// WGSL Shader for double-single precision (2 floats per number)
const SHADER_DS = /* wgsl */`
struct Uniforms {
    resolution: vec2<f32>,
    centerReal: vec2<f32>,
    centerImag: vec2<f32>,
    invZoom: vec2<f32>,
    juliaC: vec2<f32>,
    maxIterations: i32,
    fractalType: i32,
    paletteType: i32,
    _padding: i32,
}

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
}

@vertex
fn vs_main(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
    // Fullscreen triangle
    var pos = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>(3.0, -1.0),
        vec2<f32>(-1.0, 3.0)
    );
    var output: VertexOutput;
    output.position = vec4<f32>(pos[vertexIndex], 0.0, 1.0);
    output.uv = pos[vertexIndex];
    return output;
}

// Double-single arithmetic using two f32 values
// ds.x = high part, ds.y = low part (error term)

fn ds_set(a: f32) -> vec2<f32> {
    return vec2<f32>(a, 0.0);
}

// Two-sum algorithm for error-free addition
fn ds_add(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    let s = a.x + b.x;
    let v = s - a.x;
    let e = (a.x - (s - v)) + (b.x - v) + a.y + b.y;
    return vec2<f32>(s + e, e);
}

fn ds_sub(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    return ds_add(a, vec2<f32>(-b.x, -b.y));
}

// Dekker split for multiplication
fn ds_split(a: f32) -> vec2<f32> {
    let t = a * 4097.0;
    let hi = t - (t - a);
    let lo = a - hi;
    return vec2<f32>(hi, lo);
}

// Double-single multiplication
fn ds_mul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    let p = a.x * b.x;
    let a_split = ds_split(a.x);
    let b_split = ds_split(b.x);
    var err = ((a_split.x * b_split.x - p) + a_split.x * b_split.y + a_split.y * b_split.x) + a_split.y * b_split.y;
    err = err + a.x * b.y + a.y * b.x;
    return vec2<f32>(p + err, err);
}

// Multiply double-single by single float
fn ds_mul_float(a: vec2<f32>, b: f32) -> vec2<f32> {
    let p = a.x * b;
    let a_split = ds_split(a.x);
    let b_split = ds_split(b);
    var err = ((a_split.x * b_split.x - p) + a_split.x * b_split.y + a_split.y * b_split.x) + a_split.y * b_split.y;
    err = err + a.y * b;
    return vec2<f32>(p + err, err);
}

fn ds_to_float(a: vec2<f32>) -> f32 {
    return a.x + a.y;
}

fn ds_gt(a: vec2<f32>, b: f32) -> bool {
    if (a.x > b) { return true; }
    if (a.x < b - 1.0e-6) { return false; }
    return (a.x - b) + a.y > 0.0;
}

// Color functions
fn getClassicColor(t: f32) -> vec3<f32> {
    let r = 9.0 * (1.0 - t) * t * t * t;
    let g = 15.0 * (1.0 - t) * (1.0 - t) * t * t;
    let b = 8.5 * (1.0 - t) * (1.0 - t) * (1.0 - t) * t;
    return vec3<f32>(r, g, b);
}

fn getFireColor(t: f32) -> vec3<f32> {
    if (t < 0.25) {
        return vec3<f32>(t * 4.0, 0.0, 0.0);
    } else if (t < 0.5) {
        let s = (t - 0.25) * 4.0;
        return vec3<f32>(1.0, s * 0.65, 0.0);
    } else if (t < 0.75) {
        let s = (t - 0.5) * 4.0;
        return vec3<f32>(1.0, 0.65 + s * 0.35, 0.0);
    } else {
        let s = (t - 0.75) * 4.0;
        return vec3<f32>(1.0, 1.0, s);
    }
}

fn hslToRgb(h: f32, s: f32, l: f32) -> vec3<f32> {
    let c = (1.0 - abs(2.0 * l - 1.0)) * s;
    let x = c * (1.0 - abs((h / 60.0) % 2.0 - 1.0));
    let m = l - c / 2.0;

    var rgb: vec3<f32>;
    if (h < 60.0) { rgb = vec3<f32>(c, x, 0.0); }
    else if (h < 120.0) { rgb = vec3<f32>(x, c, 0.0); }
    else if (h < 180.0) { rgb = vec3<f32>(0.0, c, x); }
    else if (h < 240.0) { rgb = vec3<f32>(0.0, x, c); }
    else if (h < 300.0) { rgb = vec3<f32>(x, 0.0, c); }
    else { rgb = vec3<f32>(c, 0.0, x); }

    return rgb + m;
}

fn getRainbowColor(t: f32) -> vec3<f32> {
    return hslToRgb(t * 360.0, 1.0, 0.5);
}

fn getOceanColor(t: f32) -> vec3<f32> {
    if (t < 0.5) {
        let s = t * 2.0;
        return vec3<f32>(0.0, s * 0.5, 0.25 + s * 0.75);
    } else {
        let s = (t - 0.5) * 2.0;
        return vec3<f32>(s, 0.5 + s * 0.5, 1.0);
    }
}

fn getMonochromeColor(t: f32) -> vec3<f32> {
    return vec3<f32>(t, t, t);
}

fn getColor(t: f32, paletteType: i32) -> vec3<f32> {
    switch (paletteType) {
        case 0: { return getClassicColor(t); }
        case 1: { return getFireColor(t); }
        case 2: { return getRainbowColor(t); }
        case 3: { return getOceanColor(t); }
        default: { return getMonochromeColor(t); }
    }
}

@fragment
fn fs_main(input: VertexOutput) -> @location(0) vec4<f32> {
    // Use floor to get exact pixel coordinates (avoid sub-pixel sampling)
    let pixelCoord = floor(input.position.xy);
    let pixelOffsetX = pixelCoord.x - u.resolution.x / 2.0;
    // Flip Y: screen Y increases downward, math Y increases upward
    let pixelOffsetY = u.resolution.y / 2.0 - pixelCoord.y;

    // Use extended-precision invZoom
    let offsetX = ds_mul_float(u.invZoom, pixelOffsetX);
    let offsetY = ds_mul_float(u.invZoom, pixelOffsetY);

    var real = ds_add(u.centerReal, offsetX);
    var imag = ds_add(u.centerImag, offsetY);

    var zr: vec2<f32>;
    var zi: vec2<f32>;
    var cr: vec2<f32>;
    var ci: vec2<f32>;

    if (u.fractalType == 1) {
        // Julia set
        zr = real;
        zi = imag;
        cr = ds_set(u.juliaC.x);
        ci = ds_set(u.juliaC.y);
    } else {
        // Mandelbrot and variants
        zr = ds_set(0.0);
        zi = ds_set(0.0);
        cr = real;
        ci = imag;
    }

    var iterations = 0;
    var zr2 = ds_mul(zr, zr);
    var zi2 = ds_mul(zi, zi);

    for (var i = 0; i < 10000; i = i + 1) {
        if (i >= u.maxIterations) { break; }
        if (ds_gt(ds_add(zr2, zi2), 4.0)) { break; }

        let zrzi = ds_mul(zr, zi);

        if (u.fractalType == 2) {
            // Burning Ship
            let absZrZi = abs(ds_to_float(zrzi));
            zi = ds_add(ds_set(2.0 * absZrZi), ci);
            zr = ds_add(ds_sub(zr2, zi2), cr);
        } else if (u.fractalType == 3) {
            // Tricorn
            zi = ds_add(ds_set(-2.0 * ds_to_float(zrzi)), ci);
            zr = ds_add(ds_sub(zr2, zi2), cr);
        } else {
            // Mandelbrot or Julia
            zi = ds_add(ds_add(zrzi, zrzi), ci);
            zr = ds_add(ds_sub(zr2, zi2), cr);
        }

        zr2 = ds_mul(zr, zr);
        zi2 = ds_mul(zi, zi);
        iterations = iterations + 1;
    }

    if (iterations >= u.maxIterations) {
        return vec4<f32>(0.0, 0.0, 0.0, 1.0);
    } else {
        let mag2 = ds_to_float(ds_add(zr2, zi2));
        let smoothIter = f32(iterations) - log2(log2(mag2)) + 4.0;
        var t = smoothIter / f32(u.maxIterations);
        t = clamp(t, 0.0, 1.0);
        let color = getColor(t, u.paletteType);

        return vec4<f32>(color, 1.0);
    }
}
`;

// WGSL Shader for quad precision (4 floats per number)
const SHADER_QUAD = /* wgsl */`
struct Uniforms {
    resolution: vec2<f32>,
    _pad0: vec2<f32>,
    centerReal: vec4<f32>,
    centerImag: vec4<f32>,
    invZoom: vec4<f32>,
    juliaC: vec2<f32>,
    maxIterations: i32,
    fractalType: i32,
    paletteType: i32,
    _pad1: i32,
    _pad2: i32,
    _pad3: i32,
}

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
}

@vertex
fn vs_main(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
    var pos = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>(3.0, -1.0),
        vec2<f32>(-1.0, 3.0)
    );
    var output: VertexOutput;
    output.position = vec4<f32>(pos[vertexIndex], 0.0, 1.0);
    output.uv = pos[vertexIndex];
    return output;
}

// Two-sum for quad-double
fn two_sum(a: f32, b: f32) -> vec2<f32> {
    let s = a + b;
    let v = s - a;
    let e = (a - (s - v)) + (b - v);
    return vec2<f32>(s, e);
}

fn quick_two_sum(a: f32, b: f32) -> vec2<f32> {
    let s = a + b;
    let e = b - (s - a);
    return vec2<f32>(s, e);
}

fn qd_split(a: f32) -> vec2<f32> {
    let t = a * 4097.0;
    let hi = t - (t - a);
    let lo = a - hi;
    return vec2<f32>(hi, lo);
}

fn qd_set(a: f32) -> vec4<f32> {
    return vec4<f32>(a, 0.0, 0.0, 0.0);
}

fn qd_renorm(c0_in: f32, c1_in: f32, c2_in: f32, c3_in: f32, c4_in: f32) -> vec4<f32> {
    var c0 = c0_in; var c1 = c1_in; var c2 = c2_in; var c3 = c3_in; var c4 = c4_in;
    var t: vec2<f32>;

    t = quick_two_sum(c3, c4); c3 = t.x; c4 = t.y;
    t = quick_two_sum(c2, c3); c2 = t.x; c3 = t.y;
    t = quick_two_sum(c1, c2); c1 = t.x; c2 = t.y;
    t = quick_two_sum(c0, c1); c0 = t.x; c1 = t.y;

    t = quick_two_sum(c2, c3); c2 = t.x; c3 = t.y;
    t = quick_two_sum(c1, c2); c1 = t.x; c2 = t.y;
    t = quick_two_sum(c0, c1); c0 = t.x; c1 = t.y;

    c3 = c3 + c4;

    return vec4<f32>(c0, c1, c2, c3);
}

fn qd_add(a: vec4<f32>, b: vec4<f32>) -> vec4<f32> {
    var result = a;
    var t: vec2<f32>;

    t = two_sum(result.x, b.x); result.x = t.x;
    t = two_sum(result.y, t.y); result.y = t.x;
    t = two_sum(result.z, t.y); result.z = t.x;
    result.w = result.w + t.y;

    t = two_sum(result.y, b.y); result.y = t.x;
    t = two_sum(result.z, t.y); result.z = t.x;
    result.w = result.w + t.y;

    t = two_sum(result.z, b.z); result.z = t.x;
    result.w = result.w + t.y;

    result.w = result.w + b.w;

    return qd_renorm(result.x, result.y, result.z, result.w, 0.0);
}

fn qd_sub(a: vec4<f32>, b: vec4<f32>) -> vec4<f32> {
    return qd_add(a, vec4<f32>(-b.x, -b.y, -b.z, -b.w));
}

fn qd_mul(a: vec4<f32>, b: vec4<f32>) -> vec4<f32> {
    let p0 = a.x * b.x;

    let a_split = qd_split(a.x);
    let b_split = qd_split(b.x);
    let q0 = ((a_split.x * b_split.x - p0) + a_split.x * b_split.y + a_split.y * b_split.x) + a_split.y * b_split.y;

    let p1 = a.x * b.y + a.y * b.x;
    let p2 = a.x * b.z + a.y * b.y + a.z * b.x;
    let p3 = a.x * b.w + a.y * b.z + a.z * b.y + a.w * b.x;

    let t0 = two_sum(q0, p1);
    let t1 = two_sum(t0.y, p2);
    let t2 = t1.y + p3;

    return qd_renorm(p0, t0.x, t1.x, t2, 0.0);
}

fn qd_mul_float(a: vec4<f32>, b: f32) -> vec4<f32> {
    let p0 = a.x * b;
    let p1 = a.y * b;
    let p2 = a.z * b;
    let p3 = a.w * b;

    let a_split = qd_split(a.x);
    let b_split = qd_split(b);
    let e0 = ((a_split.x * b_split.x - p0) + a_split.x * b_split.y + a_split.y * b_split.x) + a_split.y * b_split.y;

    let t0 = two_sum(p0, e0 + p1);
    let t1 = two_sum(t0.y, p2);
    let t2 = t1.y + p3;

    return qd_renorm(t0.x, t1.x, t2, 0.0, 0.0);
}

fn qd_to_float(a: vec4<f32>) -> f32 {
    return a.x + a.y + a.z + a.w;
}

fn qd_gt(a: vec4<f32>, b: f32) -> bool {
    if (a.x > b) { return true; }
    if (a.x < b - 1.0e-6) { return false; }
    return (a.x - b) + a.y + a.z + a.w > 0.0;
}

// Color functions (same as DS shader)
fn getClassicColor(t: f32) -> vec3<f32> {
    let r = 9.0 * (1.0 - t) * t * t * t;
    let g = 15.0 * (1.0 - t) * (1.0 - t) * t * t;
    let b = 8.5 * (1.0 - t) * (1.0 - t) * (1.0 - t) * t;
    return vec3<f32>(r, g, b);
}

fn getFireColor(t: f32) -> vec3<f32> {
    if (t < 0.25) { return vec3<f32>(t * 4.0, 0.0, 0.0); }
    else if (t < 0.5) { let s = (t - 0.25) * 4.0; return vec3<f32>(1.0, s * 0.65, 0.0); }
    else if (t < 0.75) { let s = (t - 0.5) * 4.0; return vec3<f32>(1.0, 0.65 + s * 0.35, 0.0); }
    else { let s = (t - 0.75) * 4.0; return vec3<f32>(1.0, 1.0, s); }
}

fn hslToRgb(h: f32, s: f32, l: f32) -> vec3<f32> {
    let c = (1.0 - abs(2.0 * l - 1.0)) * s;
    let x = c * (1.0 - abs((h / 60.0) % 2.0 - 1.0));
    let m = l - c / 2.0;
    var rgb: vec3<f32>;
    if (h < 60.0) { rgb = vec3<f32>(c, x, 0.0); }
    else if (h < 120.0) { rgb = vec3<f32>(x, c, 0.0); }
    else if (h < 180.0) { rgb = vec3<f32>(0.0, c, x); }
    else if (h < 240.0) { rgb = vec3<f32>(0.0, x, c); }
    else if (h < 300.0) { rgb = vec3<f32>(x, 0.0, c); }
    else { rgb = vec3<f32>(c, 0.0, x); }
    return rgb + m;
}

fn getRainbowColor(t: f32) -> vec3<f32> { return hslToRgb(t * 360.0, 1.0, 0.5); }
fn getOceanColor(t: f32) -> vec3<f32> {
    if (t < 0.5) { let s = t * 2.0; return vec3<f32>(0.0, s * 0.5, 0.25 + s * 0.75); }
    else { let s = (t - 0.5) * 2.0; return vec3<f32>(s, 0.5 + s * 0.5, 1.0); }
}
fn getMonochromeColor(t: f32) -> vec3<f32> { return vec3<f32>(t, t, t); }

fn getColor(t: f32, paletteType: i32) -> vec3<f32> {
    switch (paletteType) {
        case 0: { return getClassicColor(t); }
        case 1: { return getFireColor(t); }
        case 2: { return getRainbowColor(t); }
        case 3: { return getOceanColor(t); }
        default: { return getMonochromeColor(t); }
    }
}

@fragment
fn fs_main(input: VertexOutput) -> @location(0) vec4<f32> {
    let pixelCoord = floor(input.position.xy);
    let pixelOffsetX = pixelCoord.x - u.resolution.x / 2.0;
    // Flip Y: screen Y increases downward, math Y increases upward
    let pixelOffsetY = u.resolution.y / 2.0 - pixelCoord.y;

    let offsetX = qd_mul_float(u.invZoom, pixelOffsetX);
    let offsetY = qd_mul_float(u.invZoom, pixelOffsetY);

    var real = qd_add(u.centerReal, offsetX);
    var imag = qd_add(u.centerImag, offsetY);

    var zr: vec4<f32>;
    var zi: vec4<f32>;
    var cr: vec4<f32>;
    var ci: vec4<f32>;

    if (u.fractalType == 1) {
        zr = real; zi = imag;
        cr = qd_set(u.juliaC.x); ci = qd_set(u.juliaC.y);
    } else {
        zr = qd_set(0.0); zi = qd_set(0.0);
        cr = real; ci = imag;
    }

    var iterations = 0;
    var zr2 = qd_mul(zr, zr);
    var zi2 = qd_mul(zi, zi);

    for (var i = 0; i < 10000; i = i + 1) {
        if (i >= u.maxIterations) { break; }
        if (qd_gt(qd_add(zr2, zi2), 4.0)) { break; }

        let zrzi = qd_mul(zr, zi);

        if (u.fractalType == 2) {
            let absZrZi = abs(qd_to_float(zrzi));
            zi = qd_add(qd_set(2.0 * absZrZi), ci);
            zr = qd_add(qd_sub(zr2, zi2), cr);
        } else if (u.fractalType == 3) {
            zi = qd_add(qd_set(-2.0 * qd_to_float(zrzi)), ci);
            zr = qd_add(qd_sub(zr2, zi2), cr);
        } else {
            zi = qd_add(qd_add(zrzi, zrzi), ci);
            zr = qd_add(qd_sub(zr2, zi2), cr);
        }

        zr2 = qd_mul(zr, zr);
        zi2 = qd_mul(zi, zi);
        iterations = iterations + 1;
    }

    if (iterations >= u.maxIterations) {
        return vec4<f32>(0.0, 0.0, 0.0, 1.0);
    } else {
        let mag2 = qd_to_float(qd_add(zr2, zi2));
        let smoothIter = f32(iterations) - log2(log2(mag2)) + 4.0;
        var t = smoothIter / f32(u.maxIterations);
        t = clamp(t, 0.0, 1.0);
        let color = getColor(t, u.paletteType);
        return vec4<f32>(color, 1.0);
    }
}
`;

export class WebGPURenderer {
    private device: GPUDevice;
    private context: GPUCanvasContext;
    private pipelines: Record<PrecisionMode, GPURenderPipeline>;
    private uniformBuffers: Record<PrecisionMode, GPUBuffer>;
    private bindGroups: Record<PrecisionMode, GPUBindGroup>;
    private currentMode: PrecisionMode = 'double-single';
    private format: GPUTextureFormat;
    private canvas: HTMLCanvasElement;

    private constructor(
        device: GPUDevice,
        context: GPUCanvasContext,
        format: GPUTextureFormat,
        pipelines: Record<PrecisionMode, GPURenderPipeline>,
        uniformBuffers: Record<PrecisionMode, GPUBuffer>,
        bindGroups: Record<PrecisionMode, GPUBindGroup>,
        canvas: HTMLCanvasElement
    ) {
        this.device = device;
        this.context = context;
        this.format = format;
        this.pipelines = pipelines;
        this.uniformBuffers = uniformBuffers;
        this.bindGroups = bindGroups;
        this.canvas = canvas;
    }

    static async create(canvas: HTMLCanvasElement): Promise<WebGPURenderer> {
        if (!navigator.gpu) {
            throw new Error('WebGPU not supported in this browser');
        }

        const adapter = await navigator.gpu.requestAdapter();
        if (!adapter) {
            throw new Error('No WebGPU adapter found');
        }

        const device = await adapter.requestDevice();
        const context = canvas.getContext('webgpu');
        if (!context) {
            throw new Error('Could not get WebGPU context');
        }

        const format = navigator.gpu.getPreferredCanvasFormat();
        context.configure({
            device,
            format,
            alphaMode: 'opaque',
        });

        // Create pipelines for each precision mode
        const pipelines: Record<PrecisionMode, GPURenderPipeline> = {} as any;
        const uniformBuffers: Record<PrecisionMode, GPUBuffer> = {} as any;
        const bindGroups: Record<PrecisionMode, GPUBindGroup> = {} as any;

        // Double-single pipeline
        const dsModule = device.createShaderModule({ code: SHADER_DS });
        const dsBindGroupLayout = device.createBindGroupLayout({
            entries: [{
                binding: 0,
                visibility: GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX,
                buffer: { type: 'uniform' }
            }]
        });

        pipelines['double-single'] = device.createRenderPipeline({
            layout: device.createPipelineLayout({ bindGroupLayouts: [dsBindGroupLayout] }),
            vertex: {
                module: dsModule,
                entryPoint: 'vs_main',
            },
            fragment: {
                module: dsModule,
                entryPoint: 'fs_main',
                targets: [{ format }],
            },
            primitive: { topology: 'triangle-list' },
        });

        // DS uniform buffer: 48 bytes (padded to 16-byte alignment)
        // resolution(8) + centerReal(8) + centerImag(8) + invZoom(8) + juliaC(8) + maxIter(4) + fractalType(4) + paletteType(4) + padding(4) = 56 bytes -> 64 aligned
        uniformBuffers['double-single'] = device.createBuffer({
            size: 64,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        bindGroups['double-single'] = device.createBindGroup({
            layout: dsBindGroupLayout,
            entries: [{ binding: 0, resource: { buffer: uniformBuffers['double-single'] } }],
        });

        // Quad pipeline
        const quadModule = device.createShaderModule({ code: SHADER_QUAD });
        const quadBindGroupLayout = device.createBindGroupLayout({
            entries: [{
                binding: 0,
                visibility: GPUShaderStage.FRAGMENT | GPUShaderStage.VERTEX,
                buffer: { type: 'uniform' }
            }]
        });

        pipelines['quad'] = device.createRenderPipeline({
            layout: device.createPipelineLayout({ bindGroupLayouts: [quadBindGroupLayout] }),
            vertex: {
                module: quadModule,
                entryPoint: 'vs_main',
            },
            fragment: {
                module: quadModule,
                entryPoint: 'fs_main',
                targets: [{ format }],
            },
            primitive: { topology: 'triangle-list' },
        });

        // Quad uniform buffer: resolution(8) + pad(8) + centerReal(16) + centerImag(16) + invZoom(16) + juliaC(8) + ints(16) = 88 -> 96 aligned
        uniformBuffers['quad'] = device.createBuffer({
            size: 96,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        bindGroups['quad'] = device.createBindGroup({
            layout: quadBindGroupLayout,
            entries: [{ binding: 0, resource: { buffer: uniformBuffers['quad'] } }],
        });

        // For now, octal uses quad (can be extended later)
        pipelines['octal'] = pipelines['quad'];
        uniformBuffers['octal'] = uniformBuffers['quad'];
        bindGroups['octal'] = bindGroups['quad'];

        return new WebGPURenderer(device, context, format, pipelines, uniformBuffers, bindGroups, canvas);
    }

    setPrecision(mode: PrecisionMode): void {
        this.currentMode = mode;
    }

    getPrecision(): PrecisionMode {
        return this.currentMode;
    }

    resize(width: number, height: number): void {
        this.canvas.width = width;
        this.canvas.height = height;
        // Reconfigure context after resize to get new swap chain textures
        this.context.configure({
            device: this.device,
            format: this.format,
            alphaMode: 'opaque',
        });
    }

    render(params: RenderParams): void {
        const mode = this.currentMode === 'octal' ? 'quad' : this.currentMode;
        const canvas = this.context.canvas as HTMLCanvasElement;

        // Compute invZoom with Decimal precision
        const invZoom = new Decimal(1).div(params.zoom);

        if (mode === 'double-single') {
            const [invZoomHi, invZoomLo] = splitDouble(invZoom);
            const [realHi, realLo] = splitDouble(params.centerReal);
            const [imagHi, imagLo] = splitDouble(params.centerImag);

            const uniformData = new Float32Array([
                canvas.width, canvas.height,           // resolution
                realHi, realLo,                        // centerReal
                imagHi, imagLo,                        // centerImag
                invZoomHi, invZoomLo,                  // invZoom
                params.juliaReal, params.juliaImag,    // juliaC
            ]);

            const intData = new Int32Array([
                params.maxIterations,
                FRACTAL_TYPE_MAP[params.fractalType],
                PALETTE_TYPE_MAP[params.paletteId] ?? 0,
                0, // padding
            ]);

            const combinedData = new ArrayBuffer(64);
            new Float32Array(combinedData, 0, 10).set(uniformData);
            new Int32Array(combinedData, 40, 4).set(intData);

            this.device.queue.writeBuffer(this.uniformBuffers['double-single'], 0, combinedData);
        } else {
            // Quad mode
            const invZoomQD = splitQuad(invZoom);
            const realQD = splitQuad(params.centerReal);
            const imagQD = splitQuad(params.centerImag);

            // Layout matches WGSL struct with proper alignment:
            // resolution(8) + _pad0(8) + centerReal(16) + centerImag(16) + invZoom(16) + juliaC(8) + ints(4x6=24) = 96
            const combinedData = new ArrayBuffer(96);
            const floatView = new Float32Array(combinedData);
            const intView = new Int32Array(combinedData);

            floatView[0] = canvas.width;   // resolution.x
            floatView[1] = canvas.height;  // resolution.y
            floatView[2] = 0;              // _pad0.x
            floatView[3] = 0;              // _pad0.y
            floatView[4] = realQD[0];      // centerReal
            floatView[5] = realQD[1];
            floatView[6] = realQD[2];
            floatView[7] = realQD[3];
            floatView[8] = imagQD[0];      // centerImag
            floatView[9] = imagQD[1];
            floatView[10] = imagQD[2];
            floatView[11] = imagQD[3];
            floatView[12] = invZoomQD[0];  // invZoom
            floatView[13] = invZoomQD[1];
            floatView[14] = invZoomQD[2];
            floatView[15] = invZoomQD[3];
            floatView[16] = params.juliaReal;  // juliaC
            floatView[17] = params.juliaImag;
            intView[18] = params.maxIterations;
            intView[19] = FRACTAL_TYPE_MAP[params.fractalType];
            intView[20] = PALETTE_TYPE_MAP[params.paletteId] ?? 0;
            // _pad1, _pad2, _pad3 at indices 21, 22, 23

            this.device.queue.writeBuffer(this.uniformBuffers['quad'], 0, combinedData);
        }

        const commandEncoder = this.device.createCommandEncoder();
        const textureView = this.context.getCurrentTexture().createView();

        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [{
                view: textureView,
                clearValue: { r: 0, g: 0, b: 0, a: 1 },
                loadOp: 'clear',
                storeOp: 'store',
            }],
        });

        renderPass.setPipeline(this.pipelines[mode]);
        renderPass.setBindGroup(0, this.bindGroups[mode]);
        renderPass.draw(3); // Fullscreen triangle
        renderPass.end();

        this.device.queue.submit([commandEncoder.finish()]);
    }

    dispose(): void {
        this.uniformBuffers['double-single'].destroy();
        this.uniformBuffers['quad'].destroy();
    }
}
