import data from './operators.json';

const operators = [...data.operators].sort((a, b) => b.sort - a.sort);
const byId = new Map(operators.map((op) => [op.id, op]));
const FULL_BASE = new URL('chibi/', document.baseURI).href;
const STORAGE_KEY = 'arknights-matrix-v1';
const MAX_H = Math.max(...operators.map((op) => op.h));
const MAX_W = Math.max(...operators.map((op) => op.w));

const chart = document.getElementById('chart');
const board = document.getElementById('board');
const shelf = document.getElementById('shelf');
const emptyHint = document.getElementById('emptyHint');
const countText = document.getElementById('countText');
const dragLayer = document.getElementById('dragLayer');
const resetBtn = document.getElementById('resetBtn');
const searchInput = document.getElementById('searchInput');

const positions = new Map();
const shelfCache = new Map();
let lastDroppedId = null;
let drag = null;
let lastBoardTap = { id: null, at: 0 };
let query = '';
let searchTimer = 0;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const fullUrl = (id) => `${FULL_BASE}${id}.webp`;

function computeChibiScale() {
  const mobile = window.matchMedia('(max-width: 700px)').matches;
  const short = window.matchMedia('(max-height: 720px)').matches;
  const targetH = mobile ? 100 : short ? 100 : 120;
  const targetW = mobile ? 190 : short ? 220 : 260;
  return Math.min(targetH / MAX_H, targetW / MAX_W);
}

let chibiScale = computeChibiScale();
document.documentElement.style.setProperty('--chibi-scale', String(chibiScale));

function markLoaded(img) {
  img.classList.add('is-loaded');
}

function fullImage(op) {
  const img = new Image();
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.addEventListener('load', () => markLoaded(img), { once: true });
  img.addEventListener('error', () => markLoaded(img), { once: true });
  img.src = fullUrl(op.id);
  if (img.complete && img.naturalWidth) markLoaded(img);
  return img;
}

function thumbImage(op) {
  const img = new Image();
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.dataset.src = fullUrl(op.id);
  img.addEventListener('load', () => markLoaded(img), { once: true });
  img.addEventListener('error', () => markLoaded(img), { once: true });
  return img;
}

function loadThumb(button) {
  const img = button.querySelector('img[data-src]');
  if (!img) return;
  img.src = img.dataset.src;
  img.removeAttribute('data-src');
}

const thumbObserver =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            loadThumb(entry.target);
            thumbObserver.unobserve(entry.target);
          }
        },
        { root: shelf, rootMargin: '0px 700px 0px 700px' },
      )
    : null;

function watchThumb(button) {
  if (!button.querySelector('img[data-src]')) return;
  if (thumbObserver) thumbObserver.observe(button);
  else loadThumb(button);
}

function loadPositions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || saved.version !== 1 || typeof saved.positions !== 'object') return;
    for (const [id, point] of Object.entries(saved.positions)) {
      if (!byId.has(id) || !point) continue;
      const x = Number(point.x);
      const y = Number(point.y);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        positions.set(id, { x: clamp(x, 0.08, 0.92), y: clamp(y, 0.08, 0.92) });
      }
    }
  } catch {
    // A broken or unavailable localStorage should never block the page.
  }
}

function savePositions() {
  try {
    const payload = { version: 1, positions: Object.fromEntries(positions) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Private mode / quota failures are non-fatal.
  }
}

function matches(op) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    op.name.toLowerCase().includes(q) ||
    (op.en || '').toLowerCase().includes(q) ||
    op.id.toLowerCase().includes(q) ||
    (op.prof || '').includes(q)
  );
}

function getShelfItem(op) {
  if (shelfCache.has(op.id)) return shelfCache.get(op.id);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chibi shelf-item';
  button.dataset.id = op.id;
  button.style.setProperty('--w', String(op.w));
  button.style.setProperty('--h', String(op.h));
  button.setAttribute('aria-label', `${op.name}，待选干员，拖动到象限`);
  button.append(thumbImage(op));

  button.addEventListener('pointerdown', (event) => startDrag(event, op.id, 'shelf'));
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      addAtFreeSpot(op.id);
    }
  });

  shelfCache.set(op.id, button);
  return button;
}

function boardButton(op, point) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chibi board-item';
  button.dataset.id = op.id;
  button.style.zIndex = String(10 + Math.round((1 - point.y) * 100));
  button.setAttribute('aria-label', `${op.name}，已放入象限，双击退回待选区`);
  button.append(fullImage(op));

  if (lastDroppedId === op.id) {
    button.classList.add('just-dropped');
  }

  button.addEventListener('pointerdown', (event) => startDrag(event, op.id, 'board'));
  button.addEventListener('dblclick', () => removeFromBoard(op.id));
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeFromBoard(op.id);
    }
  });

  return button;
}

function layoutBoard() {
  const rect = board.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  for (const el of board.children) {
    const id = el.dataset.id;
    const point = positions.get(id);
    const op = byId.get(id);
    if (!point || !op) continue;
    const width = Math.max(16, Math.round(op.w * chibiScale));
    const height = Math.max(16, Math.round(op.h * chibiScale));
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.left = `${Math.round(point.x * rect.width - width / 2)}px`;
    el.style.top = `${Math.round((1 - point.y) * rect.height - height / 2)}px`;
  }
}

function render() {
  const previousScroll = shelf.scrollLeft;
  board.replaceChildren();
  for (const [id, point] of positions) {
    const op = byId.get(id);
    if (!op) continue;
    board.append(boardButton(op, point));
  }
  layoutBoard();

  const remaining = operators.filter((op) => !positions.has(op.id) && matches(op));
  shelf.replaceChildren();
  for (const op of remaining) {
    const item = getShelfItem(op);
    shelf.append(item);
    watchThumb(item);
  }
  shelf.scrollLeft = previousScroll;

  emptyHint.classList.toggle('is-hidden', positions.size > 0);
  countText.textContent = `${positions.size} / ${operators.length}`;
  lastDroppedId = null;
}

function freeSpot() {
  const candidates = [
    [0.5, 0.5],
    [0.37, 0.46],
    [0.63, 0.54],
    [0.5, 0.66],
    [0.5, 0.34],
    [0.3, 0.64],
    [0.7, 0.36],
    [0.3, 0.34],
    [0.7, 0.64],
    [0.18, 0.5],
    [0.82, 0.5],
  ];
  for (const [x, y] of candidates) {
    let clear = true;
    for (const point of positions.values()) {
      if (Math.hypot(point.x - x, point.y - y) < 0.13) {
        clear = false;
        break;
      }
    }
    if (clear) return { x, y };
  }
  return { x: 0.5, y: 0.5 };
}

function addAtFreeSpot(id) {
  if (positions.has(id)) return;
  const spot = freeSpot();
  positions.set(id, spot);
  lastDroppedId = id;
  render();
  savePositions();
  const next = board.querySelector(`[data-id="${id}"]`);
  next?.focus({ preventScroll: true });
}

function removeFromBoard(id) {
  if (!positions.has(id)) return;
  positions.delete(id);
  lastDroppedId = null;
  render();
  savePositions();
}

function pointFromClient(clientX, clientY, id) {
  const rect = chart.getBoundingClientRect();
  const op = byId.get(id);
  const halfW = ((op?.w || 1) * chibiScale) / 2;
  const halfH = ((op?.h || 1) * chibiScale) / 2;
  const padX = Math.min(0.3, halfW / rect.width);
  const padY = Math.min(0.3, halfH / rect.height);
  return {
    x: clamp((clientX - rect.left) / rect.width, padX, 1 - padX),
    y: clamp(1 - (clientY - rect.top) / rect.height, padY, 1 - padY),
  };
}

function updateZone(clientX, clientY) {
  const rect = chart.getBoundingClientRect();
  const inside =
    clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
  if (!inside) {
    chart.removeAttribute('data-zone');
    return;
  }
  const nx = (clientX - rect.left) / rect.width;
  const ny = 1 - (clientY - rect.top) / rect.height;
  chart.dataset.zone = `${ny >= 0.5 ? 't' : 'b'}${nx >= 0.5 ? 'r' : 'l'}`;
}

function startDrag(event, id, source) {
  if (drag) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (event.target.closest('button') !== event.currentTarget) return;

  const element = event.currentTarget;
  const rect = element.getBoundingClientRect();
  element.focus({ preventScroll: true });

  drag = {
    id,
    source,
    pointerId: event.pointerId,
    element,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    width: rect.width,
    height: rect.height,
    moved: false,
    ghost: null,
  };

  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
}

function makeGhost() {
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  ghost.style.width = `${drag.width}px`;
  ghost.style.height = `${drag.height}px`;
  const img = new Image();
  img.alt = '';
  img.draggable = false;
  img.src = fullUrl(drag.id);
  ghost.append(img);
  dragLayer.append(ghost);
  drag.ghost = ghost;
}

function moveGhost(clientX, clientY) {
  if (!drag?.ghost) return;
  drag.ghost.style.left = `${clientX - drag.offsetX}px`;
  drag.ghost.style.top = `${clientY - drag.offsetY}px`;
}

function onPointerMove(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  event.preventDefault();

  const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
  if (!drag.moved && distance > 4) {
    drag.moved = true;
    document.body.classList.add('is-dragging');
    drag.element.classList.add('is-source');
    makeGhost();
  }

  if (drag.moved) {
    moveGhost(event.clientX, event.clientY);
    updateZone(event.clientX, event.clientY);
  }
}

function finishDrag(place) {
  if (!drag) return;
  const current = drag;
  const { id, source, moved } = current;

  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('pointercancel', onPointerCancel);
  current.ghost?.remove();
  current.element.classList.remove('is-source');
  document.body.classList.remove('is-dragging');
  chart.removeAttribute('data-zone');
  drag = null;

  if (!moved) {
    if (source === 'shelf') {
      addAtFreeSpot(id);
    } else if (source === 'board') {
      const now = performance.now();
      if (lastBoardTap.id === id && now - lastBoardTap.at < 340) {
        lastBoardTap = { id: null, at: 0 };
        removeFromBoard(id);
      } else {
        lastBoardTap = { id, at: now };
      }
    }
    return;
  }

  lastBoardTap = { id: null, at: 0 };

  if (place) {
    positions.set(id, pointFromClient(place.x, place.y, id));
    lastDroppedId = id;
    render();
    savePositions();
    return;
  }

  if (source === 'board') {
    positions.delete(id);
    render();
    savePositions();
  }
}

function onPointerUp(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  if (drag.moved) {
    const rect = chart.getBoundingClientRect();
    const centerX = event.clientX + (drag.width / 2 - drag.offsetX);
    const centerY = event.clientY + (drag.height / 2 - drag.offsetY);
    const inside =
      centerX >= rect.left &&
      centerX <= rect.right &&
      centerY >= rect.top &&
      centerY <= rect.bottom;
    finishDrag(inside ? { x: centerX, y: centerY } : null);
  } else {
    finishDrag(null);
  }
}

function onPointerCancel() {
  finishDrag(null);
}

function resetAll() {
  positions.clear();
  render();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

searchInput.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    query = searchInput.value;
    shelf.scrollLeft = 0;
    render();
  }, 120);
});

resetBtn.addEventListener('click', resetAll);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && drag) {
    finishDrag(null);
  }
});

window.addEventListener('blur', () => {
  if (drag) finishDrag(null);
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    chibiScale = computeChibiScale();
    document.documentElement.style.setProperty('--chibi-scale', String(chibiScale));
    layoutBoard();
  }, 80);
});

loadPositions();
render();
