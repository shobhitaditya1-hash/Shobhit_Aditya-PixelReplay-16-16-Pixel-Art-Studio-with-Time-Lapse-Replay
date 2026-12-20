# Pixel Studio

Pixel Studio is a browser-based pixel art editor built with plain HTML, CSS and JavaScript, with no frameworks or libraries. You draw on a 16×16 grid made of DOM elements using a paint tool, an eraser and a bucket fill, with a color palette and a custom color picker.

## Live Demo

![Pixel Studio live demo](pixel_live_demo.png)
Link : https://shobhitaditya-pixelreplay-16-16-pix.vercel.app/ 

## Features

- Drag to paint, with smooth strokes even when you move the mouse quickly
- Paint, eraser and bucket (flood fill) tools
- Palette of 10 colors plus a custom color picker
- Unlimited undo and redo (Ctrl+Z / Ctrl+Y)
- Time-lapse replay that redraws your artwork step by step at 1×, 2× or 4× speed
- Your artwork and history are saved automatically in the browser (localStorage)
- Export your drawing as a PNG image
- Clear Board button with a confirmation prompt
- Keyboard shortcuts: P (paint), E (eraser), F (bucket)

## Project Structure

```
pixel-studio/
├── index.html   - page layout (grid, tools, palette, history, replay, board buttons)
├── styles.css   - styling and responsive layout
├── script.js    - all the logic
└── pixel_live_demo.png
```

## How to Run

Download the files and open `index.html` in any modern browser. No install or build step is needed.

## How It Works (Data Structures)

All the state lives in a few variables at the top of `script.js`:

| Variable | What it holds |
| --- | --- |
| `gridData` | Array of 256 items, one per cell. Each is a color string like `"#111111"`, or `null` if the cell is empty. |
| `past` | The **undo stack**. Each item is one edit (one stroke or one fill). |
| `future` | The **redo stack**. Edits that were undone are moved here. |
| `strokeCells` | A temporary object that only exists while the mouse is held down. It remembers the *original* color of each cell touched during the current drag. |
| `isReplaying` | `true` while the time-lapse replay is running. |

One edit in `past` looks like this:

```js
{ cells: [ [index, colorBefore, colorAfter], [index, colorBefore, colorAfter], ... ] }
```

Undo walks through `cells` and restores `colorBefore`. Redo restores `colorAfter`. Replay only paints `colorAfter`.

---

## README Questions

### Question 01

**When I drag across 5 cells in one go, what exact data are you pushing to undoStack? And if my mouse moves over the same cell twice during that drag, how do you make sure you don't overwrite its original color?**

*(In my code the undo stack is the array called `past`, and the redo stack is `future`.)*

**What gets pushed.** A drag is treated as one single undo step, so exactly **one** item is pushed to `past` when the mouse is released, not five. That item holds one `[index, colorBefore, colorAfter]` entry for each cell touched. For example, dragging a black (`#111111`) line across 5 empty cells gives:

```js
{
  cells: [
    [34, null, "#111111"],
    [35, null, "#111111"],
    [36, null, "#111111"],
    [37, null, "#111111"],
    [38, null, "#111111"]
  ]
}
```

This is how it happens in the code:

1. `pointerdown` on the grid creates an empty object, `strokeCells = {}`, and calls `paintAt(index)` for the first cell.
2. Every time the pointer moves onto a new cell, `paintAt(index)` is called again (and `getLinePoints()` fills in any cells skipped by a fast mouse move). Each call changes `gridData` and the cell's color on screen straight away, so you see the drawing live, but nothing is added to `past` yet.
3. On `pointerup` (or `pointercancel` / window `blur`), `endStroke()` runs. It loops over `strokeCells`, builds the `[index, before, after]` list (`before` comes from `strokeCells`, `after` is read from `gridData`), and then `addToHistory(edits)` pushes one item to `past`, clears `future` (a new edit makes the old redo steps invalid) and saves to `localStorage`.

**Why moving over the same cell twice doesn't lose the original color.** Two checks in `paintAt()` protect it:

```js
function paintAt(index) {
  if (strokeCells === null) return;

  var newColor = null;
  if (tool !== "erase") {
    newColor = currentColor;
  }
  var oldColor = gridData[index];
  if (oldColor === newColor) return;          // check 1

  // remember what the cell looked like before this stroke
  if (!(index in strokeCells)) {              // check 2
    strokeCells[index] = oldColor;
  }
  gridData[index] = newColor;
  paintCell(index, newColor);
}
```

- **Check 2 (the main one):** the original color is saved into `strokeCells[index]` only the **first** time the cell is touched. If the cell is visited again, `index in strokeCells` is already true, so the saved original is never overwritten. This is what keeps the "before" color correct even if the cell has already been repainted during the same drag.
- **Check 1:** if the cell already has the color we are about to paint (which is what happens on a second pass with the same tool and color), the function returns immediately and does nothing.

Also, `pointermove` skips the call when the pointer is still on the same cell (`index === lastIndex`), so staying on one cell doesn't repeat any work. The result is that undoing the drag puts back the true original colors, and the cell appears only once in the history entry.

---

### Question 02

**For the replay feature, are you reading from undoStack or a separate log? Show me what happens in your code if I change the speed or hit Clear Board while a replay is running.**

**Where the replay reads from.** There is no separate log. The replay reads straight from the same `past` array that is used for undo. `startReplay()` does the following:

1. Returns early if a replay is already running or `past` is empty.
2. Sets `isReplaying = true` and draws an **empty** board with `drawGrid(emptyBoard)`. This only changes what you see on screen. The real `gridData` is **not** touched, so your artwork is safe.
3. Uses `nextStep()` to go through `past` one edit at a time, painting the `colorAfter` value of each cell in that edit, then schedules the next step with `setTimeout`.
4. When all steps are done (or Stop is pressed), `stopReplay()` runs. It clears the timer, sets `isReplaying = false` and redraws the board from `gridData`, so the final artwork comes back exactly as it was.

Since replay uses `past`, steps that were undone (they are in `future`) are not replayed, which matches what is currently on the canvas.

**What happens if I change the speed during a replay.** The speed buttons are *not* disabled while replaying. Clicking one only changes the `speed` variable and refreshes the button highlight:

```js
speed2Btn.addEventListener("click", function () {
  speed = 2;
  updateUI();
});
```

Inside `nextStep()` the delay is calculated fresh for every step:

```js
replayTimer = setTimeout(nextStep, STEP_TIME / speed);
```

So the new speed takes effect from the next step onward, without restarting the replay. The step that is already waiting finishes at the old speed.

**What happens if I hit Clear Board during a replay.** Nothing happens, because it is blocked in three ways:

1. `updateUI()` disables the button while replaying (`clearBtn` is in the `editButtons` list and gets `disabled = isReplaying`), and the CSS ignores clicks on disabled buttons.
2. Even if a click got through, `clearBoard()` starts with a guard:
   ```js
   function clearBoard() {
     if (isReplaying) return;
     ...
   ```
3. For the same reason, painting (`pointerdown`), undo, redo and the keyboard shortcuts all check `isReplaying` and return early. This means `past` cannot change while the replay is reading from it.

To clear the board you first press **Stop** (the Replay button turns into a Stop button while running), which calls `stopReplay()`, and then press Clear Board.

---

## Other Things I Implemented

- **Flood fill** (`floodFill()`): uses a stack and a `visited` object to fill every connected cell of the same color, using `getNeighbors()` to find the cells above, below, left and right. The whole fill is stored as one undo step.
- **Smooth strokes** (`getLinePoints()`): works out the cells between the last cell and the current one, so fast mouse movements don't leave gaps.
- **Saving** (`saveData()` / `loadData()`): stores `gridData`, `past` and `future` in `localStorage`, so your art and undo history come back after a reload.
- **PNG export** (`exportPng()`): draws the board onto a hidden 256×256 `<canvas>` and downloads it as `pixel-art.png`.

## What I Learned

Handling pointer events, using the HTML canvas for exporting images, implementing a flood-fill algorithm, and designing an undo/redo history.
