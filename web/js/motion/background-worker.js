// Moves and draws the symbols for `background.js`. They follow the scroll at different depths, and
// move away from the pointer.

const PIXELS_PER_SHAPE = 38_000;
const MIN_SHAPES = 14;
const MAX_SHAPES = 40;
/** Shapes leave and enter the screen this far outside of it. */
const MARGIN = 60;
const POINTER_RADIUS = 150;
const POINTER_FORCE = 900;
const CLICK_RADIUS = 320;
const CLICK_SPEED = 520;

/** The outline of each symbol, which fits in a circle with a radius of 1. */
const OUTLINES = {
  triangle: "M0-1 .95.7-.95.7Z",
  circle: "M0-.9A.9.9 0 1 1 0 .9A.9.9 0 1 1 0-.9Z",
  cross: "M-.3-.9H.3V-.3H.9V.3H.3V.9H-.3V.3H-.9V-.3H-.3Z",
  square: "M-.8-.8H.8V.8H-.8Z"
};
const SYMBOLS = Object.entries(OUTLINES).map(([name, outline]) => ({ name, path: new Path2D(outline) }));

let context;
let colors = {};
let frameMs;
let width = 0;
let height = 0;
let scrollTop = 0;
let pointer = null;
let shapes = [];
let nextFrame = 0;
let lastFrame = 0;

const handlers = {
  start({ surface, framesPerSecond }) {
    context = surface.getContext("2d");
    frameMs = 1000 / framesPerSecond;
  },
  /** `colors` has the color of each symbol, and of their `line` and `shade`. */
  recolor(message) {
    colors = message.colors;
    draw();
  },
  resize({ ratio, ...size }) {
    ({ width, height } = size);
    context.canvas.width = width * ratio;
    context.canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.lineJoin = "round";

    const count = Math.round((width * height) / PIXELS_PER_SHAPE);
    const length = Math.min(MAX_SHAPES, Math.max(MIN_SHAPES, count));
    shapes = Array.from({ length }, (_, index) => shapes[index] ?? createShape(index));
    draw();
  },
  animate({ isOn }) {
    cancelAnimationFrame(nextFrame);
    if (isOn) nextFrame = requestAnimationFrame(animate);
  },
  scroll({ top }) {
    scrollTop = top;
  },
  point(message) {
    pointer = message.pointer;
  },
  push({ from }) {
    for (const shape of shapes) push(shape, from, CLICK_RADIUS, CLICK_SPEED);
  }
};

addEventListener("message", ({ data }) => handlers[data.type](data));

function animate(now) {
  nextFrame = requestAnimationFrame(animate);
  // Screens refresh slightly off the beat, so this accepts frames that are a little early.
  if (now - lastFrame < frameMs - 4) return;

  move(Math.min(0.05, (now - lastFrame) / 1000));
  lastFrame = now;
  draw();
}

function createShape(index) {
  const depth = 0.35 + Math.random() * 0.65; // 1 is the closest to the visitor.

  return {
    symbol: SYMBOLS[index % SYMBOLS.length],
    size: 8 + depth * 18,
    depth,
    x: Math.random() * width,
    y: Math.random() * height,
    speedX: 0,
    speedY: 0,
    rise: 14 + depth * 22,
    sway: Math.random() * Math.PI * 2,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.9
  };
}

/** Where a shape is on the screen, including its sway and the scroll. */
function position({ x, y, sway, depth }) {
  return {
    x: wrap(x + Math.sin(sway) * 16, width),
    y: wrap(y - scrollTop * depth * 0.3, height)
  };
}

function wrap(value, size) {
  const range = size + MARGIN * 2;
  return ((((value + MARGIN) % range) + range) % range) - MARGIN;
}

function move(seconds) {
  const friction = Math.exp(-2.2 * seconds);

  for (const shape of shapes) {
    if (pointer) push(shape, pointer, POINTER_RADIUS, POINTER_FORCE * seconds);
    shape.speedX *= friction;
    shape.speedY *= friction;
    shape.x += shape.speedX * seconds;
    shape.y += (shape.speedY - shape.rise) * seconds;
    shape.sway += 0.8 * seconds;
    shape.angle += (shape.spin + shape.speedX * 0.012) * seconds;
  }
}

/** Speeds a shape up away from a point, more so when it's near. */
function push(shape, from, radius, speed) {
  const { x, y } = position(shape);
  const distance = Math.hypot(x - from.x, y - from.y) || 1;
  if (distance > radius) return;

  const strength = (speed * (1 - distance / radius)) / distance;
  shape.speedX += (x - from.x) * strength;
  shape.speedY += (y - from.y) * strength;
}

function draw() {
  context.clearRect(0, 0, width, height);
  shapes.forEach(drawShape);
}

function drawShape(shape) {
  const { x, y } = position(shape);
  const shadow = shape.depth * 5;

  paint(shape, x + shadow, y + shadow, colors.shade, colors.shade);
  paint(shape, x, y, colors[shape.symbol.name], colors.line);
}

function paint({ symbol, size, angle }, x, y, fill, outline) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.scale(size, size);
  context.fillStyle = fill;
  context.strokeStyle = outline;
  context.lineWidth = 2.5 / size;
  context.fill(symbol.path);
  context.stroke(symbol.path);
  context.restore();
}
