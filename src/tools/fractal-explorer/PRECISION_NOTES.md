# Fractal Explorer: Extended Precision Investigation

## The Problem

At deep zoom levels (noticeable around 700,000,000x), the fractal renderer shows **blocky pixelation** - large regions of identical colors where adjacent pixels should show smoothly varying iteration counts. This happens regardless of which precision mode is selected (double-single, quad, or octal).

## Root Cause (Uncertain)

The exact root cause was not definitively identified. There are **multiple potential precision bottlenecks**:

### Potential Issue 1: JavaScript → GPU Value Transfer

Even when using Decimal.js for high-precision math in JavaScript, values must be converted to floats to pass to the GPU:

```typescript
const hi = Math.fround(value.toNumber());  // Decimal → float64 → float32
```

For very small values like `1/zoom` where zoom is 10^28, this conversion may lose all significant digits before the shader even runs.

### Potential Issue 2: Shader Compiler Optimization

GPU shader compilers aggressively optimize using algebraic identities, potentially breaking error-tracking arithmetic (see details below).

### Potential Issue 3: Iteration Accumulation

Even if initial coordinates are precise, errors may accumulate over hundreds of iterations in ways that extended precision can't compensate for.

**We were unable to definitively determine which of these (or combination) caused the pixelation.**

## Background: Why Extended Precision is Needed

Single-precision float32 has ~7 decimal digits of precision. At zoom level 10^14, the coordinate difference between adjacent pixels is smaller than float32 can represent distinctly. The solution is "emulated extended precision" - using multiple float32 values to represent one high-precision number.

### The Two-Sum Algorithm

Extended precision arithmetic relies on the **two-sum algorithm** to capture rounding errors:

```glsl
float s = a + b;        // Sum (may lose precision)
float v = s - a;        //
float e = (a - (s - v)) + (b - v);  // Recovers the lost bits
// Result: s + e exactly equals a + b
```

### The Core Problem: Compiler Optimization

GPU shader compilers (GLSL, and apparently WGSL too) aggressively optimize arithmetic expressions using algebraic identities. The compiler sees:

```glsl
float v = s - a;           // where s = a + b
float e = (a - (s - v))... // compiler simplifies (s - v) to a
                           // so (a - a) = 0
```

The compiler legally transforms `(s - v)` → `a` because algebraically `(a + b) - ((a + b) - a) = a`. But this optimization **destroys the error-tracking mechanism** that makes extended precision work.

**Result:** The `.y` components (error terms) become zero, and we're left with just single-float precision despite all the extra arithmetic.

## What We Tried

### 1. Decimal.js for JavaScript-side Precision
- Used Decimal.js library for arbitrary-precision arithmetic when computing center coordinates and 1/zoom
- Split high-precision values into multiple float32 components to pass to GPU
- **Did not solve the problem** - reason unclear (may be conversion bottleneck or shader issues)

### 2. WebGL 1.0 with GLSL ES 1.00
- Implemented double-single (2 floats), quad (4 floats), and octal (8 floats) precision
- All modes rendered identically
- Debug visualization showed `.y` error components were zero after iteration

### 3. Anti-Optimization Tricks in GLSL
- **Intermediate variables** - compiler still optimized across assignments
- **mix() function** - compiler saw through it
- **Uniform `u_one = 1.0` multiplication** - partially preserved error terms but caused severe performance degradation and pixelation persisted

### 4. WebGL 2.0 with `precise` Qualifier
- Attempted to use GLSL's `precise` qualifier to prevent optimization
- **Failed** - `precise` is only available in GLSL ES 3.20 (OpenGL ES 3.2)
- WebGL 2.0 only supports GLSL ES 3.00

### 5. WebGPU with WGSL
- Migrated to WebGPU hoping WGSL has more predictable compilation
- **Current status:** Functional but still shows precision issues at deep zoom
- WGSL may also be optimizing the arithmetic, or there's another bottleneck

## Why WebGPU Might Help

1. **More Predictable Compilation:** WGSL is designed to be more portable and predictable than GLSL. The spec is stricter about what optimizations are allowed.

2. **Modern API:** WebGPU is the future of web graphics. Even if we can't solve extended precision immediately, the codebase is positioned for future improvements.

3. **Better Debugging:** WebGPU has better error messages and debugging capabilities.

## Current Status

The WebGPU implementation is functional but appears to have the same precision issues as WebGL. The fundamental problem is that **all GPU shader languages prioritize performance over precision**, and the algebraic optimizations they perform break extended-precision emulation.

## Potential Future Solutions

1. **Perturbation Theory:** Instead of computing each pixel independently with extended precision, compute a reference orbit at the center with arbitrary precision (on CPU), then compute pixel offsets using perturbation. This is how professional fractal explorers like Kalles Fraktaler achieve deep zooms.

2. **Compute Shaders with Explicit Memory:** Use GPU compute shaders with explicit memory operations that can't be optimized away.

3. **CPU Rendering:** For extreme zoom levels, fall back to CPU rendering with true arbitrary precision (slower but correct).

4. **WebAssembly + SIMD:** Use WebAssembly with SIMD instructions for extended precision on CPU, potentially with GPU for final coloring.

## Files Modified

- `src/tools/fractal-explorer/logic/WebGLRenderer.ts` - Original WebGL implementation (kept for reference)
- `src/tools/fractal-explorer/logic/WebGPURenderer.ts` - New WebGPU implementation
- `src/tools/fractal-explorer/ui/FractalCanvas.tsx` - Updated to use WebGPU
- `src/tools/fractal-explorer/data/PrecisionModes.ts` - Precision mode definitions

## Key Insight

> Emulated extended precision on GPUs is fundamentally difficult because shader compilers are designed to optimize aggressively using algebraic identities. The very identities they exploit (like `(a + b) - b = a`) are exactly what extended precision algorithms rely on being computed **inexactly** to capture rounding errors.

The GPU is "too smart" - it correctly applies mathematical identities that would be valid in infinite precision, but those transformations break algorithms designed to exploit finite-precision rounding behavior.
