# Pixel Studio

Pixel Studio is a browser-based pixel art editor built with plain HTML, CSS and JavaScript, with no frameworks or libraries. You draw on a 16×16 grid made of DOM elements using a paint tool, an eraser and a bucket fill, with a color palette and a custom color picker.

## Live Demo

![Pixel Studio live demo](pixel_live_demo.png)
Link: https://shobhitaditya-pixelreplay-16-16-pix.vercel.app/

## Features

- Drag to paint, with smooth strokes even when you move the mouse quickly
- Paint, eraser and bucket (flood fill) tools
- Unlimited undo and redo (Ctrl+Z / Ctrl+Y)
- Time-lapse replay that redraws your artwork step by step at 1×, 2× or 4× speed
- Your artwork and history are saved automatically in the browser (localStorage)
- Export your drawing as a PNG image
- Keyboard shortcuts: P (paint), E (eraser), F (bucket)

## What I learned

Handling pointer events, using the HTML canvas for exporting images, implementing a flood-fill algorithm, and designing an undo/redo history.
