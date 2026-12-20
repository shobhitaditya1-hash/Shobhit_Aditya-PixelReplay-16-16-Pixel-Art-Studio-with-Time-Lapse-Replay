// Pixel Studio
// 16x16 pixel art editor with undo/redo and a time-lapse replay

var SIZE = 16;
var TOTAL = SIZE * SIZE;
var EXPORT_SCALE = 16;
var STORAGE_KEY = "pixel-studio-v1";
var STEP_TIME = 350; // ms between replay steps
var COLORS = ["#111111", "#ffffff", "#e63946", "#f4a261", "#ffd166", "#2a9d8f", "#4cc9f0", "#3a0ca3", "#7b2cbf", "#ff70a6"];

// elements
var gridDiv = document.getElementById("grid");
var statusSpan = document.getElementById("status");
var paletteDiv = document.getElementById("palette");
var customInput = document.getElementById("custom-color");

var paintBtn = document.getElementById("btn-paint");
var eraseBtn = document.getElementById("btn-erase");
var fillBtn = document.getElementById("btn-fill");
var undoBtn = document.getElementById("btn-undo");
var redoBtn = document.getElementById("btn-redo");
var replayBtn = document.getElementById("btn-replay");
var clearBtn = document.getElementById("btn-clear");
var exportBtn = document.getElementById("btn-export");
var speed1Btn = document.getElementById("btn-speed-1");
var speed2Btn = document.getElementById("btn-speed-2");
var speed4Btn = document.getElementById("btn-speed-4");

// app state
var gridData = []; // color of each cell, null = empty
var past = []; // list of edits that were made
var future = []; // edits that were undone
var tool = "paint";
var currentColor = "#111111";
var speed = 1;
var isReplaying = false;
var replayTimer = null;
var strokeCells = null; // used while the mouse is down
var lastIndex = -1;

var cells = [];
var swatches = [];

// ---------- setup ----------

// make the 256 cells
for (var i = 0; i < TOTAL; i++) {
  var cell = document.createElement("div");
  cell.className = "cell";
  cell.setAttribute("data-i", i);
  gridDiv.appendChild(cell);
  cells.push(cell);
}

// make the color swatches
for (var j = 0; j < COLORS.length; j++) {
  var swatch = document.createElement("button");
  swatch.className = "swatch";
  swatch.style.background = COLORS[j];
  swatch.title = COLORS[j];
  swatch.setAttribute("data-color", COLORS[j]);
  swatch.addEventListener("click", onSwatchClick);
  paletteDiv.appendChild(swatch);
  swatches.push(swatch);
}

// ---------- saving and loading ----------

function loadData() {
  // start with an empty board
  gridData = [];
  for (var k = 0; k < TOTAL; k++) {
    gridData.push(null);
  }
  past = [];
  future = [];

  var saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      var data = JSON.parse(saved);
      if (data.grid && data.grid.length === TOTAL) {
        gridData = data.grid;
        past = data.past || [];
        future = data.future || [];
      }
    } catch (err) {
      console.log("couldn't load saved board", err);
    }
  }
}

function saveData() {
  var data = { grid: gridData, past: past, future: future };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// ---------- drawing helpers ----------

function paintCell(index, color) {
  if (color) {
    cells[index].style.backgroundColor = color;
  } else {
    cells[index].style.backgroundColor = "";
  }
}

function drawGrid(values) {
  for (var k = 0; k < TOTAL; k++) {
    paintCell(k, values[k]);
  }
}

function updateUI() {
  // status text
  if (isReplaying) {
    statusSpan.textContent = "Replaying...";
  } else {
    var painted = 0;
    for (var k = 0; k < TOTAL; k++) {
      if (gridData[k]) painted++;
    }
    statusSpan.textContent = painted + " px painted - " + past.length + " steps in history";
  }

  // disable stuff while replaying
  var editButtons = [paintBtn, eraseBtn, fillBtn, clearBtn, customInput];
  for (var a = 0; a < editButtons.length; a++) {
    editButtons[a].disabled = isReplaying;
  }
  for (var b = 0; b < swatches.length; b++) {
    swatches[b].disabled = isReplaying;
  }
  undoBtn.disabled = isReplaying || past.length === 0;
  redoBtn.disabled = isReplaying || future.length === 0;

  if (isReplaying) {
    replayBtn.textContent = "Stop";
  } else {
    replayBtn.textContent = "Replay";
  }
  replayBtn.disabled = !isReplaying && past.length === 0;

  // highlight the selected tool
  paintBtn.classList.toggle("active", tool === "paint");
  eraseBtn.classList.toggle("active", tool === "erase");
  fillBtn.classList.toggle("active", tool === "fill");

  // highlight the selected color
  for (var c = 0; c < swatches.length; c++) {
    var isSelected = swatches[c].getAttribute("data-color") === currentColor;
    swatches[c].classList.toggle("active", isSelected);
  }

  // highlight the selected speed
  speed1Btn.classList.toggle("active", speed === 1);
  speed2Btn.classList.toggle("active", speed === 2);
  speed4Btn.classList.toggle("active", speed === 4);

  customInput.value = currentColor;
}

// ---------- painting ----------

function addToHistory(edits) {
  if (edits.length === 0) return;
  past.push({ cells: edits });
  future = []; // can't redo after a new edit
  saveData();
}

function paintAt(index) {
  if (strokeCells === null) return;

  var newColor = null;
  if (tool !== "erase") {
    newColor = currentColor;
  }
  var oldColor = gridData[index];
  if (oldColor === newColor) return;

  // remember what the cell looked like before this stroke
  if (!(index in strokeCells)) {
    strokeCells[index] = oldColor;
  }
  gridData[index] = newColor;
  paintCell(index, newColor);
}

function endStroke() {
  if (strokeCells === null) return;

  var edits = [];
  for (var key in strokeCells) {
    var index = parseInt(key);
    edits.push([index, strokeCells[key], gridData[index]]);
  }
  strokeCells = null;
  lastIndex = -1;

  addToHistory(edits);
  updateUI();
}

function getNeighbors(index) {
  var x = index % SIZE;
  var y = Math.floor(index / SIZE);
  var result = [];
  if (x > 0) result.push(index - 1);
  if (x < SIZE - 1) result.push(index + 1);
  if (y > 0) result.push(index - SIZE);
  if (y < SIZE - 1) result.push(index + SIZE);
  return result;
}

function floodFill(start) {
  var target = gridData[start];
  if (target === currentColor) return;

  var edits = [];
  var visited = {};
  var stack = [start];

  while (stack.length > 0) {
    var index = stack.pop();
    if (visited[index]) continue;
    if (gridData[index] !== target) continue;

    visited[index] = true;
    edits.push([index, target, currentColor]);

    var neighbors = getNeighbors(index);
    for (var n = 0; n < neighbors.length; n++) {
      stack.push(neighbors[n]);
    }
  }

  for (var e = 0; e < edits.length; e++) {
    gridData[edits[e][0]] = edits[e][2];
    paintCell(edits[e][0], edits[e][2]);
  }

  addToHistory(edits);
  updateUI();
}

// gets all the cells between two cells so fast mouse moves don't leave gaps
function getLinePoints(from, to) {
  if (from < 0) return [to];

  var x0 = from % SIZE;
  var y0 = Math.floor(from / SIZE);
  var dx = (to % SIZE) - x0;
  var dy = Math.floor(to / SIZE) - y0;
  var steps = Math.max(Math.abs(dx), Math.abs(dy));
  if (steps === 0) return [to];

  var points = [];
  for (var s = 0; s <= steps; s++) {
    var x = Math.round(x0 + (dx * s) / steps);
    var y = Math.round(y0 + (dy * s) / steps);
    points.push(y * SIZE + x);
  }
  return points;
}

// ---------- undo / redo / clear ----------

function undo() {
  if (isReplaying || past.length === 0) return;

  var edit = past.pop();
  for (var k = 0; k < edit.cells.length; k++) {
    var index = edit.cells[k][0];
    var before = edit.cells[k][1];
    gridData[index] = before;
    paintCell(index, before);
  }
  future.push(edit);
  saveData();
  updateUI();
}

function redo() {
  if (isReplaying || future.length === 0) return;

  var edit = future.pop();
  for (var k = 0; k < edit.cells.length; k++) {
    var index = edit.cells[k][0];
    var after = edit.cells[k][2];
    gridData[index] = after;
    paintCell(index, after);
  }
  past.push(edit);
  saveData();
  updateUI();
}

function clearBoard() {
  if (isReplaying) return;

  var hasArt = past.length > 0;
  for (var k = 0; k < TOTAL; k++) {
    if (gridData[k]) hasArt = true;
  }
  if (hasArt) {
    var ok = window.confirm("Clear the board and erase its history?");
    if (!ok) return;
  }

  gridData = [];
  for (var m = 0; m < TOTAL; m++) {
    gridData.push(null);
  }
  past = [];
  future = [];
  drawGrid(gridData);
  saveData();
  updateUI();
}

// ---------- replay ----------

function stopReplay() {
  clearTimeout(replayTimer);
  isReplaying = false;
  drawGrid(gridData);
  updateUI();
}

function startReplay() {
  if (isReplaying || past.length === 0) return;

  isReplaying = true;
  var emptyBoard = [];
  for (var k = 0; k < TOTAL; k++) {
    emptyBoard.push(null);
  }
  drawGrid(emptyBoard);
  updateUI();

  var step = 0;
  function nextStep() {
    if (step >= past.length) {
      stopReplay();
      return;
    }
    var edit = past[step];
    step++;
    for (var c = 0; c < edit.cells.length; c++) {
      paintCell(edit.cells[c][0], edit.cells[c][2]);
    }
    replayTimer = setTimeout(nextStep, STEP_TIME / speed);
  }
  replayTimer = setTimeout(nextStep, STEP_TIME / speed);
}

// ---------- export ----------

function exportPng() {
  var size = SIZE * EXPORT_SCALE;
  var canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  var ctx = canvas.getContext("2d");

  // white background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  for (var k = 0; k < TOTAL; k++) {
    if (!gridData[k]) continue;
    var x = (k % SIZE) * EXPORT_SCALE;
    var y = Math.floor(k / SIZE) * EXPORT_SCALE;
    ctx.fillStyle = gridData[k];
    ctx.fillRect(x, y, EXPORT_SCALE, EXPORT_SCALE);
  }

  canvas.toBlob(function (blob) {
    if (!blob) return;
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "pixel-art.png";
    link.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }, "image/png");
}

// ---------- events ----------

function getCellIndex(target) {
  if (!target || !target.classList) return null;
  if (!target.classList.contains("cell")) return null;
  return parseInt(target.getAttribute("data-i"));
}

gridDiv.addEventListener("pointerdown", function (e) {
  if (isReplaying || e.button !== 0) return;

  var index = getCellIndex(e.target);
  if (index === null) return;

  if (tool === "fill") {
    floodFill(index);
    return;
  }

  strokeCells = {};
  lastIndex = index;
  paintAt(index);
});

window.addEventListener("pointermove", function (e) {
  if (strokeCells === null) return;
  if (e.buttons === 0) {
    endStroke();
    return;
  }

  var index = getCellIndex(e.target);
  if (index === null || index === lastIndex) return;

  var points = getLinePoints(lastIndex, index);
  for (var p = 0; p < points.length; p++) {
    paintAt(points[p]);
  }
  lastIndex = index;
});

window.addEventListener("pointerup", endStroke);
window.addEventListener("pointercancel", endStroke);
window.addEventListener("blur", endStroke);

paintBtn.addEventListener("click", function () {
  tool = "paint";
  updateUI();
});
eraseBtn.addEventListener("click", function () {
  tool = "erase";
  updateUI();
});
fillBtn.addEventListener("click", function () {
  tool = "fill";
  updateUI();
});

function onSwatchClick(e) {
  currentColor = e.currentTarget.getAttribute("data-color");
  if (tool === "erase") tool = "paint";
  updateUI();
}

customInput.addEventListener("input", function () {
  currentColor = customInput.value;
  if (tool === "erase") tool = "paint";
  updateUI();
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearBoard);
exportBtn.addEventListener("click", exportPng);

replayBtn.addEventListener("click", function () {
  if (isReplaying) {
    stopReplay();
  } else {
    startReplay();
  }
});

speed1Btn.addEventListener("click", function () {
  speed = 1;
  updateUI();
});
speed2Btn.addEventListener("click", function () {
  speed = 2;
  updateUI();
});
speed4Btn.addEventListener("click", function () {
  speed = 4;
  updateUI();
});

window.addEventListener("keydown", function (e) {
  if (isReplaying) return;

  var ctrl = e.ctrlKey || e.metaKey;
  var key = e.key.toLowerCase();

  if (ctrl && key === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if (ctrl && (key === "y" || (key === "z" && e.shiftKey))) {
    e.preventDefault();
    redo();
  } else if (!ctrl && !e.altKey) {
    if (key === "p") tool = "paint";
    if (key === "e") tool = "erase";
    if (key === "f") tool = "fill";
    if (key === "p" || key === "e" || key === "f") updateUI();
  }
});

// ---------- start ----------
loadData();
drawGrid(gridData);
updateUI();
