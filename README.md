# FRAxis

FRAxis is a frame-based glitch renderer that generates stylized animated GIFs from an input SVG using a custom palette and analog-inspired distortion effects.

## Overview

The pipeline converts a static vector logo into an animated glitch GIF by:

1. Rasterizing the SVG into a fixed-size bitmap
2. Generating per-frame transformations (glitch + noise + shake)
3. Encoding frames into a palette-constrained GIF using FFmpeg

The output mimics analog signal corruption with:

- Horizontal slice displacement
- Frame stutter (temporal reuse)
- Subtle camera jitter
- CRT-style background noise
- Palette-constrained dithering

## Pipeline

```mermaid
flowchart TD
    A[logo.svg] --> B[Rasterize with sharp]
    B --> C[Base Frame Buffer]
    C --> D[Apply Camera Shake]
    D --> E[Generate Row Noise]
    E --> F[Blend Noise + Logo]
    F --> G{Glitch?}
    G -->|No| H[Frame Output]
    G -->|Yes| I[Extract Horizontal Slices]
    I --> J[Shift Slices]
    J --> H
    H --> K[Save to .build/frames]
    K --> L[FFmpeg Encode]
    L --> M[Final GIF Output]
```

## Directory Structure

```text
assets/
  logo.svg
  palette.png

.build/
  frames/
    f_0.png
    f_1.png
    ...

output/
  fraxis_<timestamp>.gif
```

## How It Works

### Rasterization

The input SVG is converted into a fixed-size PNG using `sharp`:

- Resized to a square (`SIZE`)
- Flattened onto a black background
- Ensures consistent pixel data for all frames

### Frame Generation

Each frame is generated independently:

#### Temporal Stutter

Some frames reuse the previous frame to simulate signal instability

#### Camera Shake

A small random offset is applied to the entire image:

```text
±2–3 pixels on X and Y
```

#### Background Noise

Noise is generated per row:

- Horizontal banding instead of pixel noise
- Low amplitude flicker
- Blue/green biased tones
- Blended using `overlay`

#### Glitch Slices

Random horizontal slices are:

- Extracted from the frame
- Shifted left or right
- Reapplied

Properties:

- 1–3 slices per frame
- Not applied on every frame
- Occasional stronger displacement

### Frame Storage

Frames are written to:

```text
.build/frames/f_<index>.png
```

### GIF Encoding

Frames are encoded using FFmpeg:

```bash
ffmpeg -framerate <FPS> -i .build/frames/f_%d.png -i palette.png -lavfi paletteuse -loop 0 output.gif
```

Key details:

- Uses predefined palette
- Bayer dithering
- Infinite looping

## Configuration

Adjust these constants in `index.ts`:

| Variable   | Description       |
| ---------- | ----------------- |
| `SIZE`     | Output resolution |
| `FPS`      | Frames per second |
| `DURATION` | Animation length  |
| `FRAMES`   | Total frame count |

## Output

Generated file:

```text
output/fraxis_<YYYYMMDD_HHMMSS>.gif
```

Each run produces a unique animation due to randomness in:

- Slice placement
- Noise generation
- Frame reuse

## Requirements

- Bun (v1.3+)
- FFmpeg (available in PATH)
- Sharp

## Run

```bash
bun install
bun run index.ts
```
