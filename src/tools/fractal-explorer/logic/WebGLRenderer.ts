import { FractalType } from '../data/FractalTypes';
import { PrecisionMode } from '../data/PrecisionModes';
import Decimal from 'decimal.js';

// Vertex shader - simple fullscreen quad (shared by all precision modes)
const VERTEX_SHADER = `#version 300 es
in vec2 a_position;

void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// Shared color functions for all shaders
const COLOR_FUNCTIONS = `
vec3 getClassicColor(float t) {
    float r = 9.0 * (1.0 - t) * t * t * t;
    float g = 15.0 * (1.0 - t) * (1.0 - t) * t * t;
    float b = 8.5 * (1.0 - t) * (1.0 - t) * (1.0 - t) * t;
    return vec3(r, g, b);
}

vec3 getFireColor(float t) {
    if (t < 0.25) {
        return vec3(t * 4.0, 0.0, 0.0);
    } else if (t < 0.5) {
        float s = (t - 0.25) * 4.0;
        return vec3(1.0, s * 0.65, 0.0);
    } else if (t < 0.75) {
        float s = (t - 0.5) * 4.0;
        return vec3(1.0, 0.65 + s * 0.35, 0.0);
    } else {
        float s = (t - 0.75) * 4.0;
        return vec3(1.0, 1.0, s);
    }
}

vec3 hslToRgb(float h, float s, float l) {
    float c = (1.0 - abs(2.0 * l - 1.0)) * s;
    float x = c * (1.0 - abs(mod(h / 60.0, 2.0) - 1.0));
    float m = l - c / 2.0;

    vec3 rgb;
    if (h < 60.0) rgb = vec3(c, x, 0.0);
    else if (h < 120.0) rgb = vec3(x, c, 0.0);
    else if (h < 180.0) rgb = vec3(0.0, c, x);
    else if (h < 240.0) rgb = vec3(0.0, x, c);
    else if (h < 300.0) rgb = vec3(x, 0.0, c);
    else rgb = vec3(c, 0.0, x);

    return rgb + m;
}

vec3 getRainbowColor(float t) {
    return hslToRgb(t * 360.0, 1.0, 0.5);
}

vec3 getOceanColor(float t) {
    if (t < 0.5) {
        float s = t * 2.0;
        return vec3(0.0, s * 0.5, 0.25 + s * 0.75);
    } else {
        float s = (t - 0.5) * 2.0;
        return vec3(s, 0.5 + s * 0.5, 1.0);
    }
}

vec3 getMonochromeColor(float t) {
    return vec3(t);
}

vec3 getColor(float t, int paletteType) {
    if (paletteType == 0) return getClassicColor(t);
    if (paletteType == 1) return getFireColor(t);
    if (paletteType == 2) return getRainbowColor(t);
    if (paletteType == 3) return getOceanColor(t);
    return getMonochromeColor(t);
}
`;

// ============================================================================
// DOUBLE-SINGLE PRECISION SHADER (2 floats)
// ============================================================================
const FRAGMENT_SHADER_DS = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec2 u_centerRealDS;
uniform vec2 u_centerImagDS;
uniform vec2 u_invZoomDS;  // 1/zoom as double-single for extended precision
uniform int u_maxIterations;
uniform int u_fractalType;
uniform int u_paletteType;
uniform vec2 u_juliaC;

out vec4 fragColor;

// Anti-optimization: force the compiler to materialize a value
// by passing it through a function that appears to have side effects
float force(float x) { return x + 0.0; }

// Double-single arithmetic functions
// Using two-sum algorithm for error-free addition
vec2 ds_split(float a) {
    float t = a * 4097.0;
    float hi = t - (t - a);
    float lo = a - hi;
    return vec2(hi, lo);
}

vec2 ds_set(float a) {
    return vec2(a, 0.0);
}

// Two-sum: error-free addition that captures the rounding error
vec2 ds_add(vec2 a, vec2 b) {
    float s = a.x + b.x;
    float v = s - a.x;
    // Key: compute error term using forced intermediate values
    float e1 = a.x - (s - v);
    float e2 = b.x - v;
    float e = force(e1) + force(e2) + a.y + b.y;
    return vec2(s + e, e);
}

vec2 ds_sub(vec2 a, vec2 b) {
    return ds_add(a, vec2(-b.x, -b.y));
}

vec2 ds_mul(vec2 a, vec2 b) {
    float p = a.x * b.x;
    vec2 as = ds_split(a.x);
    vec2 bs = ds_split(b.x);
    // Compute error with forced materialization of intermediate products
    float err = force(force(as.x * bs.x - p) + as.x * bs.y + as.y * bs.x) + as.y * bs.y;
    err += a.x * b.y + a.y * b.x;
    return vec2(p + err, err);
}

float ds_to_float(vec2 a) {
    return a.x + a.y;
}

// Compare double-single > float with extended precision
bool ds_gt(vec2 a, float b) {
    if (a.x > b) return true;
    if (a.x < b - 1.0e-6) return false;
    float diff = a.x - b;
    float sum = force(diff) + a.y;
    return sum > 0.0;
}

// Multiply double-single by a single float with error tracking
vec2 ds_mul_float(vec2 a, float b) {
    float p = a.x * b;
    vec2 as = ds_split(a.x);
    vec2 bs = ds_split(b);
    float err = force(force(as.x * bs.x - p) + as.x * bs.y + as.y * bs.x) + as.y * bs.y;
    err += a.y * b;
    return vec2(p + err, err);
}

${COLOR_FUNCTIONS}

void main() {
    vec2 uv = gl_FragCoord.xy;
    float pixelOffsetX = uv.x - u_resolution.x / 2.0;
    float pixelOffsetY = uv.y - u_resolution.y / 2.0;

    // Use extended-precision invZoom and multiply in double-single
    vec2 offsetX = ds_mul_float(u_invZoomDS, pixelOffsetX);
    vec2 offsetY = ds_mul_float(u_invZoomDS, pixelOffsetY);

    vec2 real = ds_add(u_centerRealDS, offsetX);
    vec2 imag = ds_add(u_centerImagDS, offsetY);

    vec2 zr, zi, cr, ci;

    if (u_fractalType == 1) {
        zr = real;
        zi = imag;
        cr = ds_set(u_juliaC.x);
        ci = ds_set(u_juliaC.y);
    } else {
        zr = ds_set(0.0);
        zi = ds_set(0.0);
        cr = real;
        ci = imag;
    }

    int iterations = 0;
    vec2 zr2 = ds_mul(zr, zr);
    vec2 zi2 = ds_mul(zi, zi);

    for (int i = 0; i < 10000; i++) {
        if (i >= u_maxIterations) break;
        if (ds_gt(ds_add(zr2, zi2), 4.0)) break;

        vec2 zrzi = ds_mul(zr, zi);

        if (u_fractalType == 2) {
            float absZrZi = abs(ds_to_float(zrzi));
            zi = ds_add(ds_set(2.0 * absZrZi), ci);
            zr = ds_add(ds_sub(zr2, zi2), cr);
        } else if (u_fractalType == 3) {
            zi = ds_add(ds_set(-2.0 * ds_to_float(zrzi)), ci);
            zr = ds_add(ds_sub(zr2, zi2), cr);
        } else {
            zi = ds_add(ds_add(zrzi, zrzi), ci);
            zr = ds_add(ds_sub(zr2, zi2), cr);
        }

        zr2 = ds_mul(zr, zr);
        zi2 = ds_mul(zi, zi);
        iterations++;
    }

    if (iterations >= u_maxIterations) {
        fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    } else {
        float mag2 = ds_to_float(ds_add(zr2, zi2));
        float smoothIter = float(iterations) - log2(log2(mag2)) + 4.0;
        float t = smoothIter / float(u_maxIterations);
        t = clamp(t, 0.0, 1.0);
        vec3 color = getColor(t, u_paletteType);
        fragColor = vec4(color, 1.0);
    }

}
`;

// ============================================================================
// QUAD-DOUBLE PRECISION SHADER (4 floats)
// ============================================================================
const FRAGMENT_SHADER_QUAD = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec4 u_centerRealQD;
uniform vec4 u_centerImagQD;
uniform vec4 u_invZoomQD;  // 1/zoom as quad-double for extended precision
uniform int u_maxIterations;
uniform int u_fractalType;
uniform int u_paletteType;
uniform vec2 u_juliaC;

out vec4 fragColor;

// Anti-optimization: force the compiler to materialize a value
float force(float x) { return x + 0.0; }

// Two-sum: returns (sum, error) for a + b
vec2 two_sum(float a, float b) {
    float s = a + b;
    float v = s - a;
    float e1 = a - (s - v);
    float e2 = b - v;
    float e = force(e1) + force(e2);
    return vec2(s, e);
}

// Quick two-sum: assumes |a| >= |b|
vec2 quick_two_sum(float a, float b) {
    float s = a + b;
    float e = b - (s - a);
    return vec2(s, force(e));
}

// Split float for multiplication
vec2 qd_split(float a) {
    float t = a * 4097.0;
    float hi = t - (t - a);
    float lo = a - hi;
    return vec2(hi, lo);
}

// Create quad-double from float
vec4 qd_set(float a) {
    return vec4(a, 0.0, 0.0, 0.0);
}

// Renormalize quad-double to maintain precision
vec4 qd_renorm(float c0, float c1, float c2, float c3, float c4) {
    vec2 t;

    // First pass: propagate carries from low to high
    t = quick_two_sum(c3, c4); c3 = t.x; c4 = t.y;
    t = quick_two_sum(c2, c3); c2 = t.x; c3 = t.y;
    t = quick_two_sum(c1, c2); c1 = t.x; c2 = t.y;
    t = quick_two_sum(c0, c1); c0 = t.x; c1 = t.y;

    // Second pass: propagate remaining carries
    t = quick_two_sum(c2, c3); c2 = t.x; c3 = t.y;
    t = quick_two_sum(c1, c2); c1 = t.x; c2 = t.y;
    t = quick_two_sum(c0, c1); c0 = t.x; c1 = t.y;

    // Third pass for c3 and c4
    c3 = c3 + c4;

    return vec4(c0, c1, c2, c3);
}

// Add two quad-doubles using sequential summation
// This preserves precision when adding small offsets to larger values
vec4 qd_add(vec4 a, vec4 b) {
    vec4 result = a;
    vec2 t;

    // Add b.x to result, cascading error through all components
    t = two_sum(result.x, b.x);
    result.x = t.x;
    t = two_sum(result.y, t.y);
    result.y = t.x;
    t = two_sum(result.z, t.y);
    result.z = t.x;
    result.w = result.w + t.y;

    // Add b.y to result
    t = two_sum(result.y, b.y);
    result.y = t.x;
    t = two_sum(result.z, t.y);
    result.z = t.x;
    result.w = result.w + t.y;

    // Add b.z to result
    t = two_sum(result.z, b.z);
    result.z = t.x;
    result.w = result.w + t.y;

    // Add b.w to result
    result.w = result.w + b.w;

    return qd_renorm(result.x, result.y, result.z, result.w, 0.0);
}

// Subtract two quad-doubles
vec4 qd_sub(vec4 a, vec4 b) {
    return qd_add(a, vec4(-b.x, -b.y, -b.z, -b.w));
}

// Multiply two quad-doubles (sloppy but fast version)
vec4 qd_mul(vec4 a, vec4 b) {
    precise float p0 = a.x * b.x;

    vec2 as = qd_split(a.x);
    vec2 bs = qd_split(b.x);
    precise float q0 = ((as.x * bs.x - p0) + as.x * bs.y + as.y * bs.x) + as.y * bs.y;

    float p1 = a.x * b.y + a.y * b.x;
    float p2 = a.x * b.z + a.y * b.y + a.z * b.x;
    float p3 = a.x * b.w + a.y * b.z + a.z * b.y + a.w * b.x;

    vec2 t0 = two_sum(q0, p1);
    vec2 t1 = two_sum(t0.y, p2);
    float t2 = t1.y + p3;

    return qd_renorm(p0, t0.x, t1.x, t2, 0.0);
}

// Convert to float for comparison
float qd_to_float(vec4 a) {
    return a.x + a.y + a.z + a.w;
}

// Compare quad-double > float with extended precision
bool qd_gt(vec4 a, float b) {
    if (a.x > b) return true;
    if (a.x < b - 1.0e-6) return false;
    // Close case: sum all components and compare
    precise float sum = (a.x - b) + a.y + a.z + a.w;
    return sum > 0.0;
}

${COLOR_FUNCTIONS}

// Multiply a quad-double by a single float
vec4 qd_mul_float(vec4 a, float b) {
    precise float p0 = a.x * b;
    float p1 = a.y * b;
    float p2 = a.z * b;
    float p3 = a.w * b;

    // Compute error in p0
    vec2 as = qd_split(a.x);
    vec2 bs = qd_split(b);
    precise float e0 = ((as.x * bs.x - p0) + as.x * bs.y + as.y * bs.x) + as.y * bs.y;

    // Renormalize
    vec2 t0 = two_sum(p0, e0 + p1);
    vec2 t1 = two_sum(t0.y, p2);
    float t2 = t1.y + p3;

    return qd_renorm(t0.x, t1.x, t2, 0.0, 0.0);
}

void main() {
    vec2 uv = gl_FragCoord.xy;
    float pixelOffsetX = uv.x - u_resolution.x / 2.0;
    float pixelOffsetY = uv.y - u_resolution.y / 2.0;

    // Use extended-precision invZoom uniform (computed in JS with Decimal.js)
    vec4 offsetXQD = qd_mul_float(u_invZoomQD, pixelOffsetX);
    vec4 offsetYQD = qd_mul_float(u_invZoomQD, pixelOffsetY);

    vec4 real = qd_add(u_centerRealQD, offsetXQD);
    vec4 imag = qd_add(u_centerImagQD, offsetYQD);

    vec4 zr, zi, cr, ci;

    if (u_fractalType == 1) {
        zr = real;
        zi = imag;
        cr = qd_set(u_juliaC.x);
        ci = qd_set(u_juliaC.y);
    } else {
        zr = qd_set(0.0);
        zi = qd_set(0.0);
        cr = real;
        ci = imag;
    }

    int iterations = 0;
    vec4 zr2 = qd_mul(zr, zr);
    vec4 zi2 = qd_mul(zi, zi);

    for (int i = 0; i < 10000; i++) {
        if (i >= u_maxIterations) break;
        if (qd_gt(qd_add(zr2, zi2), 4.0)) break;

        vec4 zrzi = qd_mul(zr, zi);

        if (u_fractalType == 2) {
            float absZrZi = abs(qd_to_float(zrzi));
            zi = qd_add(qd_set(2.0 * absZrZi), ci);
            zr = qd_add(qd_sub(zr2, zi2), cr);
        } else if (u_fractalType == 3) {
            zi = qd_add(qd_set(-2.0 * qd_to_float(zrzi)), ci);
            zr = qd_add(qd_sub(zr2, zi2), cr);
        } else {
            zi = qd_add(qd_add(zrzi, zrzi), ci);
            zr = qd_add(qd_sub(zr2, zi2), cr);
        }

        zr2 = qd_mul(zr, zr);
        zi2 = qd_mul(zi, zi);
        iterations++;
    }

    if (iterations >= u_maxIterations) {
        fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    } else {
        float mag2 = qd_to_float(qd_add(zr2, zi2));
        float smoothIter = float(iterations) - log2(log2(mag2)) + 4.0;
        float t = smoothIter / float(u_maxIterations);
        t = clamp(t, 0.0, 1.0);
        vec3 color = getColor(t, u_paletteType);
        fragColor = vec4(color, 1.0);
    }
}
`;

// ============================================================================
// OCTAL PRECISION SHADER (8 floats - 2x vec4)
// ============================================================================
const FRAGMENT_SHADER_OCTAL = `#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform vec4 u_centerRealOctHi;
uniform vec4 u_centerRealOctLo;
uniform vec4 u_centerImagOctHi;
uniform vec4 u_centerImagOctLo;
uniform vec4 u_invZoomOctHi;  // 1/zoom high components
uniform vec4 u_invZoomOctLo;  // 1/zoom low components
uniform int u_maxIterations;
uniform int u_fractalType;
uniform int u_paletteType;
uniform vec2 u_juliaC;

out vec4 fragColor;

// Two-sum operations
// The 'precise' qualifier prevents compiler optimizations that would break error-free transformations
vec2 two_sum(float a, float b) {
    precise float s = a + b;
    precise float v = s - a;
    precise float e = (a - (s - v)) + (b - v);
    return vec2(s, e);
}

vec2 quick_two_sum(float a, float b) {
    precise float s = a + b;
    precise float e = b - (s - a);
    return vec2(s, e);
}

vec2 oct_split(float a) {
    precise float t = a * 4097.0;
    precise float hi = t - (t - a);
    float lo = a - hi;
    return vec2(hi, lo);
}

// Octal number: stored as (hi, lo) vec4 pair
// Value = hi.x + hi.y + hi.z + hi.w + lo.x + lo.y + lo.z + lo.w

void oct_set(float a, out vec4 hi, out vec4 lo) {
    hi = vec4(a, 0.0, 0.0, 0.0);
    lo = vec4(0.0, 0.0, 0.0, 0.0);
}

// Renormalize 8-component number
void oct_renorm(inout float c0, inout float c1, inout float c2, inout float c3,
                inout float c4, inout float c5, inout float c6, inout float c7) {
    vec2 t;
    // First pass - propagate errors up
    t = quick_two_sum(c6, c7); c6 = t.x; c7 = t.y;
    t = quick_two_sum(c5, c6); c5 = t.x; c6 = t.y;
    t = quick_two_sum(c4, c5); c4 = t.x; c5 = t.y;
    t = quick_two_sum(c3, c4); c3 = t.x; c4 = t.y;
    t = quick_two_sum(c2, c3); c2 = t.x; c3 = t.y;
    t = quick_two_sum(c1, c2); c1 = t.x; c2 = t.y;
    t = quick_two_sum(c0, c1); c0 = t.x; c1 = t.y;

    // Second pass
    t = quick_two_sum(c5, c6 + c7); c5 = t.x; c6 = t.y; c7 = 0.0;
    t = quick_two_sum(c4, c5); c4 = t.x; c5 = t.y;
    t = quick_two_sum(c3, c4); c3 = t.x; c4 = t.y;
    t = quick_two_sum(c2, c3); c2 = t.x; c3 = t.y;
    t = quick_two_sum(c1, c2); c1 = t.x; c2 = t.y;
    t = quick_two_sum(c0, c1); c0 = t.x; c1 = t.y;
}

void oct_add(vec4 a_hi, vec4 a_lo, vec4 b_hi, vec4 b_lo, out vec4 r_hi, out vec4 r_lo) {
    // Sequential summation to preserve precision when adding small to large
    float c0 = a_hi.x, c1 = a_hi.y, c2 = a_hi.z, c3 = a_hi.w;
    float c4 = a_lo.x, c5 = a_lo.y, c6 = a_lo.z, c7 = a_lo.w;
    vec2 t;

    // Add b_hi.x, cascading error through all components
    t = two_sum(c0, b_hi.x); c0 = t.x;
    t = two_sum(c1, t.y); c1 = t.x;
    t = two_sum(c2, t.y); c2 = t.x;
    t = two_sum(c3, t.y); c3 = t.x;
    t = two_sum(c4, t.y); c4 = t.x;
    t = two_sum(c5, t.y); c5 = t.x;
    t = two_sum(c6, t.y); c6 = t.x;
    c7 = c7 + t.y;

    // Add b_hi.y
    t = two_sum(c1, b_hi.y); c1 = t.x;
    t = two_sum(c2, t.y); c2 = t.x;
    t = two_sum(c3, t.y); c3 = t.x;
    t = two_sum(c4, t.y); c4 = t.x;
    t = two_sum(c5, t.y); c5 = t.x;
    t = two_sum(c6, t.y); c6 = t.x;
    c7 = c7 + t.y;

    // Add b_hi.z
    t = two_sum(c2, b_hi.z); c2 = t.x;
    t = two_sum(c3, t.y); c3 = t.x;
    t = two_sum(c4, t.y); c4 = t.x;
    t = two_sum(c5, t.y); c5 = t.x;
    t = two_sum(c6, t.y); c6 = t.x;
    c7 = c7 + t.y;

    // Add b_hi.w
    t = two_sum(c3, b_hi.w); c3 = t.x;
    t = two_sum(c4, t.y); c4 = t.x;
    t = two_sum(c5, t.y); c5 = t.x;
    t = two_sum(c6, t.y); c6 = t.x;
    c7 = c7 + t.y;

    // Add b_lo.x
    t = two_sum(c4, b_lo.x); c4 = t.x;
    t = two_sum(c5, t.y); c5 = t.x;
    t = two_sum(c6, t.y); c6 = t.x;
    c7 = c7 + t.y;

    // Add b_lo.y
    t = two_sum(c5, b_lo.y); c5 = t.x;
    t = two_sum(c6, t.y); c6 = t.x;
    c7 = c7 + t.y;

    // Add b_lo.z
    t = two_sum(c6, b_lo.z); c6 = t.x;
    c7 = c7 + t.y;

    // Add b_lo.w
    c7 = c7 + b_lo.w;

    oct_renorm(c0, c1, c2, c3, c4, c5, c6, c7);

    r_hi = vec4(c0, c1, c2, c3);
    r_lo = vec4(c4, c5, c6, c7);
}

void oct_sub(vec4 a_hi, vec4 a_lo, vec4 b_hi, vec4 b_lo, out vec4 r_hi, out vec4 r_lo) {
    oct_add(a_hi, a_lo, -b_hi, -b_lo, r_hi, r_lo);
}

// Simplified octal multiplication - focuses on high-order terms
void oct_mul(vec4 a_hi, vec4 a_lo, vec4 b_hi, vec4 b_lo, out vec4 r_hi, out vec4 r_lo) {
    // High-order product with error tracking
    precise float p0 = a_hi.x * b_hi.x;
    vec2 as = oct_split(a_hi.x);
    vec2 bs = oct_split(b_hi.x);
    precise float e0 = ((as.x * bs.x - p0) + as.x * bs.y + as.y * bs.x) + as.y * bs.y;

    // Cross products (truncated for performance)
    float p1 = a_hi.x * b_hi.y + a_hi.y * b_hi.x;
    float p2 = a_hi.x * b_hi.z + a_hi.y * b_hi.y + a_hi.z * b_hi.x;
    float p3 = a_hi.x * b_hi.w + a_hi.y * b_hi.z + a_hi.z * b_hi.y + a_hi.w * b_hi.x;
    float p4 = a_hi.x * b_lo.x + a_hi.y * b_hi.w + a_hi.z * b_hi.z + a_hi.w * b_hi.y + a_lo.x * b_hi.x;
    float p5 = a_hi.x * b_lo.y + a_hi.y * b_lo.x + a_hi.z * b_hi.w + a_hi.w * b_hi.z + a_lo.x * b_hi.y + a_lo.y * b_hi.x;
    float p6 = a_hi.x * b_lo.z + a_hi.y * b_lo.y + a_hi.z * b_lo.x + a_hi.w * b_hi.w + a_lo.x * b_hi.z + a_lo.y * b_hi.y + a_lo.z * b_hi.x;
    float p7 = a_hi.x * b_lo.w + a_hi.y * b_lo.z + a_hi.z * b_lo.y + a_hi.w * b_lo.x + a_lo.x * b_hi.w + a_lo.y * b_hi.z + a_lo.z * b_hi.y + a_lo.w * b_hi.x;

    float c0 = p0;
    float c1 = e0 + p1;
    float c2 = p2;
    float c3 = p3;
    float c4 = p4;
    float c5 = p5;
    float c6 = p6;
    float c7 = p7;

    oct_renorm(c0, c1, c2, c3, c4, c5, c6, c7);

    r_hi = vec4(c0, c1, c2, c3);
    r_lo = vec4(c4, c5, c6, c7);
}

float oct_to_float(vec4 hi, vec4 lo) {
    return hi.x + hi.y + hi.z + hi.w + lo.x + lo.y + lo.z + lo.w;
}

// Compare octal > float with extended precision
bool oct_gt(vec4 hi, vec4 lo, float b) {
    if (hi.x > b) return true;
    if (hi.x < b - 1.0e-6) return false;
    // Close case: sum all components and compare
    precise float sum = (hi.x - b) + hi.y + hi.z + hi.w + lo.x + lo.y + lo.z + lo.w;
    return sum > 0.0;
}

// Multiply an octal number by a single float with extended precision
void oct_mul_float(vec4 a_hi, vec4 a_lo, float b, out vec4 r_hi, out vec4 r_lo) {
    // Multiply each component by b
    precise float p0 = a_hi.x * b;
    float p1 = a_hi.y * b;
    float p2 = a_hi.z * b;
    float p3 = a_hi.w * b;
    float p4 = a_lo.x * b;
    float p5 = a_lo.y * b;
    float p6 = a_lo.z * b;
    float p7 = a_lo.w * b;

    // Compute error in p0 for high precision
    vec2 as = oct_split(a_hi.x);
    vec2 bs = oct_split(b);
    precise float e0 = ((as.x * bs.x - p0) + as.x * bs.y + as.y * bs.x) + as.y * bs.y;

    // Cascade with error term
    float c0 = p0;
    float c1 = e0 + p1;
    float c2 = p2;
    float c3 = p3;
    float c4 = p4;
    float c5 = p5;
    float c6 = p6;
    float c7 = p7;

    oct_renorm(c0, c1, c2, c3, c4, c5, c6, c7);

    r_hi = vec4(c0, c1, c2, c3);
    r_lo = vec4(c4, c5, c6, c7);
}

${COLOR_FUNCTIONS}

void main() {
    vec2 uv = gl_FragCoord.xy;
    float pixelOffsetX = uv.x - u_resolution.x / 2.0;
    float pixelOffsetY = uv.y - u_resolution.y / 2.0;

    // Use extended-precision invZoom uniforms (computed in JS with Decimal.js)
    vec4 offsetXHi, offsetXLo, offsetYHi, offsetYLo;
    oct_mul_float(u_invZoomOctHi, u_invZoomOctLo, pixelOffsetX, offsetXHi, offsetXLo);
    oct_mul_float(u_invZoomOctHi, u_invZoomOctLo, pixelOffsetY, offsetYHi, offsetYLo);

    // Add pixel offset to center
    vec4 realHi, realLo, imagHi, imagLo;
    oct_add(u_centerRealOctHi, u_centerRealOctLo, offsetXHi, offsetXLo, realHi, realLo);
    oct_add(u_centerImagOctHi, u_centerImagOctLo, offsetYHi, offsetYLo, imagHi, imagLo);

    vec4 zrHi, zrLo, ziHi, ziLo, crHi, crLo, ciHi, ciLo;

    if (u_fractalType == 1) {
        zrHi = realHi; zrLo = realLo;
        ziHi = imagHi; ziLo = imagLo;
        oct_set(u_juliaC.x, crHi, crLo);
        oct_set(u_juliaC.y, ciHi, ciLo);
    } else {
        oct_set(0.0, zrHi, zrLo);
        oct_set(0.0, ziHi, ziLo);
        crHi = realHi; crLo = realLo;
        ciHi = imagHi; ciLo = imagLo;
    }

    int iterations = 0;
    vec4 zr2Hi, zr2Lo, zi2Hi, zi2Lo;
    oct_mul(zrHi, zrLo, zrHi, zrLo, zr2Hi, zr2Lo);
    oct_mul(ziHi, ziLo, ziHi, ziLo, zi2Hi, zi2Lo);

    for (int i = 0; i < 10000; i++) {
        if (i >= u_maxIterations) break;

        vec4 magHi, magLo;
        oct_add(zr2Hi, zr2Lo, zi2Hi, zi2Lo, magHi, magLo);
        if (oct_gt(magHi, magLo, 4.0)) break;

        vec4 zrziHi, zrziLo;
        oct_mul(zrHi, zrLo, ziHi, ziLo, zrziHi, zrziLo);

        if (u_fractalType == 2) {
            // Burning Ship
            float absZrZi = abs(oct_to_float(zrziHi, zrziLo));
            vec4 twoAbsHi, twoAbsLo;
            oct_set(2.0 * absZrZi, twoAbsHi, twoAbsLo);
            oct_add(twoAbsHi, twoAbsLo, ciHi, ciLo, ziHi, ziLo);

            vec4 diffHi, diffLo;
            oct_sub(zr2Hi, zr2Lo, zi2Hi, zi2Lo, diffHi, diffLo);
            oct_add(diffHi, diffLo, crHi, crLo, zrHi, zrLo);
        } else if (u_fractalType == 3) {
            // Tricorn
            float negTwoZrZi = -2.0 * oct_to_float(zrziHi, zrziLo);
            vec4 negHi, negLo;
            oct_set(negTwoZrZi, negHi, negLo);
            oct_add(negHi, negLo, ciHi, ciLo, ziHi, ziLo);

            vec4 diffHi, diffLo;
            oct_sub(zr2Hi, zr2Lo, zi2Hi, zi2Lo, diffHi, diffLo);
            oct_add(diffHi, diffLo, crHi, crLo, zrHi, zrLo);
        } else {
            // Mandelbrot or Julia
            vec4 twoZrZiHi, twoZrZiLo;
            oct_add(zrziHi, zrziLo, zrziHi, zrziLo, twoZrZiHi, twoZrZiLo);
            oct_add(twoZrZiHi, twoZrZiLo, ciHi, ciLo, ziHi, ziLo);

            vec4 diffHi, diffLo;
            oct_sub(zr2Hi, zr2Lo, zi2Hi, zi2Lo, diffHi, diffLo);
            oct_add(diffHi, diffLo, crHi, crLo, zrHi, zrLo);
        }

        oct_mul(zrHi, zrLo, zrHi, zrLo, zr2Hi, zr2Lo);
        oct_mul(ziHi, ziLo, ziHi, ziLo, zi2Hi, zi2Lo);
        iterations++;
    }

    if (iterations >= u_maxIterations) {
        fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    } else {
        vec4 magHi, magLo;
        oct_add(zr2Hi, zr2Lo, zi2Hi, zi2Lo, magHi, magLo);
        float mag2 = oct_to_float(magHi, magLo);
        float smoothIter = float(iterations) - log2(log2(mag2)) + 4.0;
        float t = smoothIter / float(u_maxIterations);
        t = clamp(t, 0.0, 1.0);
        vec3 color = getColor(t, u_paletteType);
        fragColor = vec4(color, 1.0);
    }
}
`;

// ============================================================================
// RENDERER IMPLEMENTATION
// ============================================================================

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

// Configure Decimal for high precision (enough for 8 floats worth)
Decimal.set({ precision: 80, rounding: Decimal.ROUND_HALF_UP });


// Split a Decimal into high and low float parts for double-single
function splitDouble(value: Decimal): [number, number] {
    const hi = Math.fround(value.toNumber());
    const remainder = value.minus(new Decimal(hi));
    const lo = Math.fround(remainder.toNumber());
    return [hi, lo];
}

// Split a Decimal into 4 floats for quad-double
function splitQuad(value: Decimal): [number, number, number, number] {
    // Extract components one at a time, keeping full Decimal precision for remainders
    const x0 = Math.fround(value.toNumber());
    let remainder = value.minus(new Decimal(x0));

    const x1 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x1));

    const x2 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x2));

    const x3 = Math.fround(remainder.toNumber());

    return [x0, x1, x2, x3];
}

// Split a Decimal into 8 floats for octal
function splitOctal(value: Decimal): [number, number, number, number, number, number, number, number] {
    const x0 = Math.fround(value.toNumber());
    let remainder = value.minus(new Decimal(x0));

    const x1 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x1));

    const x2 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x2));

    const x3 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x3));

    const x4 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x4));

    const x5 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x5));

    const x6 = Math.fround(remainder.toNumber());
    remainder = remainder.minus(new Decimal(x6));

    const x7 = Math.fround(remainder.toNumber());

    return [x0, x1, x2, x3, x4, x5, x6, x7];
}

interface ProgramInfo {
    program: WebGLProgram;
    uniforms: Record<string, WebGLUniformLocation>;
}

export class WebGLRenderer {
    private gl: WebGL2RenderingContext;
    private programs: Record<PrecisionMode, ProgramInfo>;
    private currentMode: PrecisionMode = 'double-single';
    private positionBuffer: WebGLBuffer;

    constructor(canvas: HTMLCanvasElement) {
        const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
        if (!gl) {
            throw new Error('WebGL 2.0 not supported');
        }
        this.gl = gl;

        // Create all shader programs
        this.programs = {
            'double-single': this.createProgramInfo(FRAGMENT_SHADER_DS, [
                'u_resolution', 'u_centerRealDS', 'u_centerImagDS', 'u_invZoomDS',
                'u_maxIterations', 'u_fractalType', 'u_paletteType', 'u_juliaC'
            ]),
            'quad': this.createProgramInfo(FRAGMENT_SHADER_QUAD, [
                'u_resolution', 'u_centerRealQD', 'u_centerImagQD', 'u_invZoomQD',
                'u_maxIterations', 'u_fractalType', 'u_paletteType', 'u_juliaC'
            ]),
            'octal': this.createProgramInfo(FRAGMENT_SHADER_OCTAL, [
                'u_resolution', 'u_centerRealOctHi', 'u_centerRealOctLo',
                'u_centerImagOctHi', 'u_centerImagOctLo',
                'u_invZoomOctHi', 'u_invZoomOctLo',
                'u_maxIterations', 'u_fractalType', 'u_paletteType', 'u_juliaC'
            ])
        };

        // Create fullscreen quad
        this.positionBuffer = this.createQuad();

        // Set initial program
        gl.useProgram(this.programs[this.currentMode].program);
    }

    private createShader(type: number, source: string): WebGLShader {
        const gl = this.gl;
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const error = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            throw new Error(`Shader compilation error: ${error}`);
        }

        return shader;
    }

    private createProgram(vertexSource: string, fragmentSource: string): WebGLProgram {
        const gl = this.gl;
        const vertexShader = this.createShader(gl.VERTEX_SHADER, vertexSource);
        const fragmentShader = this.createShader(gl.FRAGMENT_SHADER, fragmentSource);

        const program = gl.createProgram()!;
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);

        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const error = gl.getProgramInfoLog(program);
            gl.deleteProgram(program);
            throw new Error(`Program linking error: ${error}`);
        }

        // Clean up shaders after linking
        gl.deleteShader(vertexShader);
        gl.deleteShader(fragmentShader);

        return program;
    }

    private createProgramInfo(fragmentSource: string, uniformNames: string[]): ProgramInfo {
        const gl = this.gl;
        const program = this.createProgram(VERTEX_SHADER, fragmentSource);

        const uniforms: Record<string, WebGLUniformLocation> = {};
        for (const name of uniformNames) {
            const location = gl.getUniformLocation(program, name);
            if (location) {
                uniforms[name] = location;
            }
        }

        return { program, uniforms };
    }

    private createQuad(): WebGLBuffer {
        const gl = this.gl;

        const vertices = new Float32Array([
            -1, -1,
             1, -1,
            -1,  1,
             1,  1
        ]);

        const buffer = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

        return buffer;
    }

    private setupVertexAttrib(program: WebGLProgram): void {
        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
        const positionLocation = gl.getAttribLocation(program, 'a_position');
        gl.enableVertexAttribArray(positionLocation);
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
    }

    setPrecision(mode: PrecisionMode): void {
        if (mode !== this.currentMode) {
            this.currentMode = mode;
            this.gl.useProgram(this.programs[mode].program);
            this.setupVertexAttrib(this.programs[mode].program);
        }
    }

    getPrecision(): PrecisionMode {
        return this.currentMode;
    }

    resize(width: number, height: number): void {
        const gl = this.gl;
        gl.canvas.width = width;
        gl.canvas.height = height;
        gl.viewport(0, 0, width, height);
    }

    render(params: RenderParams): void {
        const gl = this.gl;
        const programInfo = this.programs[this.currentMode];
        const { uniforms } = programInfo;

        // Ensure correct program is active and vertex attribs set
        gl.useProgram(programInfo.program);
        this.setupVertexAttrib(programInfo.program);

        // Set common uniforms (shared by all precision modes)
        gl.uniform2f(uniforms.u_resolution, gl.canvas.width, gl.canvas.height);
        gl.uniform1i(uniforms.u_maxIterations, params.maxIterations);
        gl.uniform1i(uniforms.u_fractalType, FRACTAL_TYPE_MAP[params.fractalType]);
        gl.uniform1i(uniforms.u_paletteType, PALETTE_TYPE_MAP[params.paletteId] ?? 0);
        gl.uniform2f(uniforms.u_juliaC, params.juliaReal, params.juliaImag);

        // Set precision-specific uniforms
        if (this.currentMode === 'double-single') {
            // Double-single: compute 1/zoom with Decimal precision, split to double-single
            const invZoom = new Decimal(1).div(params.zoom);
            const [invZoomHi, invZoomLo] = splitDouble(invZoom);
            gl.uniform2f(uniforms.u_invZoomDS, invZoomHi, invZoomLo);

            const [realHi, realLo] = splitDouble(params.centerReal);
            const [imagHi, imagLo] = splitDouble(params.centerImag);
            gl.uniform2f(uniforms.u_centerRealDS, realHi, realLo);
            gl.uniform2f(uniforms.u_centerImagDS, imagHi, imagLo);
        } else if (this.currentMode === 'quad') {
            // Quad: compute 1/zoom with Decimal precision, split to quad-double
            const invZoom = new Decimal(1).div(params.zoom);
            const invZoomQD = splitQuad(invZoom);
            gl.uniform4f(uniforms.u_invZoomQD, ...invZoomQD);

            const realQD = splitQuad(params.centerReal);
            const imagQD = splitQuad(params.centerImag);
            gl.uniform4f(uniforms.u_centerRealQD, ...realQD);
            gl.uniform4f(uniforms.u_centerImagQD, ...imagQD);
        } else {
            // Octal: compute 1/zoom with Decimal precision, split to octal
            const invZoom = new Decimal(1).div(params.zoom);
            const invZoomOct = splitOctal(invZoom);
            gl.uniform4f(uniforms.u_invZoomOctHi, invZoomOct[0], invZoomOct[1], invZoomOct[2], invZoomOct[3]);
            gl.uniform4f(uniforms.u_invZoomOctLo, invZoomOct[4], invZoomOct[5], invZoomOct[6], invZoomOct[7]);

            const realOct = splitOctal(params.centerReal);
            const imagOct = splitOctal(params.centerImag);
            gl.uniform4f(uniforms.u_centerRealOctHi, realOct[0], realOct[1], realOct[2], realOct[3]);
            gl.uniform4f(uniforms.u_centerRealOctLo, realOct[4], realOct[5], realOct[6], realOct[7]);
            gl.uniform4f(uniforms.u_centerImagOctHi, imagOct[0], imagOct[1], imagOct[2], imagOct[3]);
            gl.uniform4f(uniforms.u_centerImagOctLo, imagOct[4], imagOct[5], imagOct[6], imagOct[7]);
        }

        // Draw fullscreen quad
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    dispose(): void {
        const gl = this.gl;
        for (const mode of Object.keys(this.programs) as PrecisionMode[]) {
            gl.deleteProgram(this.programs[mode].program);
        }
        gl.deleteBuffer(this.positionBuffer);
    }
}
