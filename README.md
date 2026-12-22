# Shipping Label Crop

Crop, resize and arrange shipping labels for Amazon, Flipkart, Meesho, Delhivery and more. 100% client-side PDF processing — no uploads, no server, your data stays on your device.

## Features

- **Platform Presets** — One-click sizes for Amazon, Flipkart, Meesho, Delhivery and standard paper formats
- **Custom Sizes** — Set any width/height in inches, cm, or mm with save/load support
- **Arrange on Page** — Tile multiple labels onto A4 sheets (Auto, 2, 4, 6, or custom grid) to save paper
- **Batch Processing** — Handle up to 100+ label pages in a single PDF
- **Live Preview** — Instant original vs resized preview with page navigation
- **Download & Print** — Export the final PDF or print directly from the browser
- **PWA Support** — Install as a home screen app for quick access
- **Fully Client-Side** — All PDF processing happens in the browser using pdf-lib and PDF.js

## Tech Stack

- **Ruby** 3.2.0
- **Rails** 7.1
- **Tailwind CSS** via tailwindcss-rails
- **Stimulus.js** for interactive UI
- **pdf-lib** for PDF creation and manipulation
- **PDF.js** for rendering previews
- **Importmap** for JavaScript module management

## Getting Started

### Prerequisites

- Ruby 3.2.0
- Bundler

### Setup

```bash
git clone https://github.com/devboy-eng/Shipping-Label-Custom-Print-.git
cd Shipping-Label-Custom-Print-
bundle install
bin/rails server
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### No Database Required

This app has no database — it's a single-page tool that processes PDFs entirely in the browser.

## How It Works

1. **Upload** a shipping label PDF (single or multi-page)
2. **Select a size** — pick a platform preset, paper size, or enter custom dimensions
3. **Arrange** — optionally tile multiple labels onto A4 pages to save paper
4. **Download or Print** the result

## Powered by

[kuposu.co](https://kuposu.co)
