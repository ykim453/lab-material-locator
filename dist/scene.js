export function createScene(canvas, onSelect) {
  const ctx = canvas.getContext('2d');
  const camera = { yaw: 0.55, pitch: 0.57, zoom: 1 };
  let room, selected, hovered, drag, width, height;
  let faces = [];
  const palette = {
    wall: ['#dce8f8', '#b4c9e5', '#d0def0'], floor: ['#f0f5fc', '#bacbe2', '#f3f7fd'],
    cabinet: ['#a5bad8', '#7794bc', '#d4e3f7'], bench: ['#9bb4d8', '#6c8ab2', '#e5edf9'],
    counter: ['#37587e', '#2e506e', '#adc4e1'], shelf: ['#6b83a6', '#5c7699', '#cad8eb'],
    crate: ['#76afa5', '#508d83', '#b3ded4'], instrument: ['#93a9c4', '#68809e', '#e9f2ff']
  };

  function project([x, y, z]) {
    const cos = Math.cos(camera.yaw), sin = Math.sin(camera.yaw);
    const depth = x * sin + z * cos;
    const scale = Math.min(width / 12.6, height / 7.95) * camera.zoom;
    return [width * 0.5 + (x * cos - z * sin) * scale,
      height * 0.57 + (depth * Math.sin(camera.pitch) - y * Math.cos(camera.pitch)) * scale,
      depth * Math.cos(camera.pitch) + y * Math.sin(camera.pitch)];
  }

  function addFace(points, fill, options = {}) {
    const projected = points.map(project);
    const depth = projected.reduce((sum, point) => sum + point[2], 0) / projected.length;
    faces.push({ points: projected, depth: depth + (options.bias ?? 0), fill, ...options });
  }

  function box(x, y, z, w, h, d, colors, frontBias = 0) {
    const far = z - d / 2, near = z + d / 2, left = x - w / 2, right = x + w / 2, top = y + h;
    addFace([[left, y, near], [right, y, near], [right, top, near], [left, top, near]], colors[0], { bias: frontBias });
    addFace([[right, y, far], [right, y, near], [right, top, near], [right, top, far]], colors[1]);
    addFace([[left, top, far], [right, top, far], [right, top, near], [left, top, near]], colors[2]);
  }

  function cabinet(x, z, drawers, w = 1.65) {
    const depth = 0.83;
    const h = 0.18 + drawers.length * 0.48;
    box(x, 0, z, w, h, depth, palette.cabinet, -0.66);
    box(x, h, z, w + 0.09, 0.075, depth + 0.08, palette.counter);
    drawers.forEach((drawer, index) => {
      const top = h - 0.075 - index * 0.48, bottom = top - 0.415;
      const near = z + depth / 2 + 0.006;
      const l = x - w / 2 + 0.065, r = x + w / 2 - 0.065;
      const active = drawer.id === selected, hover = drawer.id === hovered;
      addFace([[l, bottom, near], [r, bottom, near], [r, top, near], [l, top, near]],
        active ? '#3668ec' : hover ? '#bcceff' : '#e9f1ff',
        { id: drawer.id, label: drawer.short, active, stroke: active ? '#123faf' : '#6d8bb3', bias: 0.15 });
    });
  }

  function bench(x, z, size) {
    for (const offset of [-size * 0.41, size * 0.41]) {
      box(x + offset, 0, z - 0.48, 0.13, 1.1, 0.13, palette.bench);
      box(x + offset, 0, z + 0.48, 0.13, 1.1, 0.13, palette.bench);
    }
    box(x, 1.02, z, size, 0.14, 1.18, palette.counter);
    box(x - size / 4, 1.16, z - 0.19, 0.52, 0.26, 0.42, palette.instrument);
    box(x + size / 4, 1.16, z + 0.09, 0.47, 0.18, 0.44, palette.crate);
  }

  function line(points, color, weight = 1) {
    ctx.beginPath();
    for (const [index, point] of points.entries()) ctx[index ? 'lineTo' : 'moveTo'](point[0], point[1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  }

  function drawFace(face) {
    ctx.beginPath();
    for (const [index, point] of face.points.entries()) ctx[index ? 'lineTo' : 'moveTo'](point[0], point[1]);
    ctx.closePath();
    ctx.fillStyle = face.fill;
    ctx.fill();
    ctx.strokeStyle = face.stroke ?? '#7c96b948';
    ctx.lineWidth = face.active ? 1.55 : 0.75;
    ctx.stroke();
    if (face.label) {
      const [a, b, c, d] = face.points;
      const x = (a[0] + b[0] + c[0] + d[0]) / 4;
      const y = (a[1] + b[1] + c[1] + d[1]) / 4;
      const faceWidth = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const size = Math.max(7.5, Math.min(faceWidth * 0.18, Math.abs(a[1] - d[1]) * 0.76, 12));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
      ctx.font = `700 ${size}px system-ui`;
      ctx.fillStyle = face.active ? '#fff' : '#29476d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(face.label, 0, 0, faceWidth * 0.88);
      ctx.restore();
    }
  }

  function draw() {
    if (!room || !width || !height) return;
    faces = [];
    ctx.clearRect(0, 0, width, height);
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#f4f8ff');
    bg.addColorStop(1, '#dfeafb');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#a6bbdb60';
    for (let x = 12; x < width; x += 15) for (let y = 12; y < height; y += 15) ctx.fillRect(x, y, 1, 1);
    box(0, -0.31, 0, 9.6, 0.29, 6.5, palette.floor);
    faces.forEach(drawFace);
    faces = [];
    for (let x = -4.5; x <= 4.5; x += 0.75) line([project([x, 0, -3.25]), project([x, 0, 3.25])], '#b4c7e160', 0.7);
    for (let z = -3; z <= 3; z += 0.75) line([project([-4.8, 0, z]), project([4.8, 0, z])], '#b4c7e160', 0.7);
    box(0, 0, -3.22, 9.6, 2.32, 0.16, palette.wall);
    box(-4.7, 0, -0.08, 0.16, 2.32, 6.29, palette.wall);
    box(1.24, 1.26, -3.1, 4.05, 0.78, 0.055, ['#adc9ec', '#a1bde4', '#eaf4ff']);
    for (const x of [-0.79, 0.57, 1.93, 3.26]) box(x, 1.22, -3.06, 0.05, 0.88, 0.045, palette.wall);
    faces.forEach(drawFace);
    faces = [];
    if (room.variant % 2 === 0) {
      bench(0.9, 0.25, 3.4);
      bench(1.65, 2.02, 2.4);
    } else {
      bench(0.7, 0.12, 2.8);
      bench(2.02, 1.8, 2.7);
    }
    const groups = room.groups;
    cabinet(-2.94, -2.42, groups[0]);
    cabinet(-0.95, -2.42, groups[1]);
    cabinet(-2.91, 0.7, groups[2], 1.55);
    if (room.variant === 0) {
      box(3.42, 0, -2.41, 1.57, 2.05, 0.79, palette.shelf);
      for (const y of [0.38, 0.93, 1.48]) {
        box(3.42, y, -1.99, 1.49, 0.09, 0.2, palette.counter);
        box(3.11, y + 0.09, -1.89, 0.46, 0.25, 0.32, palette.crate);
        box(3.74, y + 0.09, -1.89, 0.46, 0.23, 0.35, palette.instrument);
      }
    } else box(3.44, 0, -2.28, 1.32, 0.99, 0.88, palette.counter);
    faces.sort((a, b) => a.depth - b.depth).forEach(drawFace);
  }

  function hit(x, y) {
    for (let i = faces.length - 1; i >= 0; i--) {
      const face = faces[i];
      const sides = face.points.map((point, j, points) => {
        const next = points[(j + 1) % points.length];
        return (next[0] - point[0]) * (y - point[1]) - (next[1] - point[1]) * (x - point[0]);
      });
      if (sides.every(side => side <= 0.0001) || sides.every(side => side >= -0.0001)) return face.id;
    }
  }

  function hitEvent(event) {
    const rect = canvas.getBoundingClientRect();
    return hit(event.clientX - rect.left, event.clientY - rect.top);
  }

  new ResizeObserver(() => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }).observe(canvas);

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, yaw: camera.yaw, pitch: camera.pitch, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag) {
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) < 5 && !drag.moved) return;
      drag.moved = true;
      camera.yaw = Math.max(0.05, Math.min(1.04, drag.yaw + dx * 0.006));
      camera.pitch = Math.max(0.31, Math.min(0.99, drag.pitch - dy * 0.006));
      canvas.classList.add('dragging');
      draw();
      return;
    }
    const next = hitEvent(event);
    if (next !== hovered) { hovered = next; canvas.style.cursor = next ? 'pointer' : 'grab'; draw(); }
  });
  canvas.addEventListener('pointerup', event => {
    if (drag && !drag.moved) {
      const id = hitEvent(event);
      if (id) onSelect(id);
    }
    drag = undefined;
    canvas.classList.remove('dragging');
  });
  canvas.addEventListener('pointercancel', () => { drag = undefined; canvas.classList.remove('dragging'); });
  canvas.addEventListener('pointerleave', () => { hovered = undefined; draw(); });

  return {
    show(nextRoom, nextSelected) { room = nextRoom; selected = nextSelected; draw(); },
    camera(action) {
      if (action === 'left') camera.yaw = Math.max(0.05, camera.yaw - 0.18);
      if (action === 'right') camera.yaw = Math.min(1.04, camera.yaw + 0.18);
      if (action === 'in') camera.zoom = Math.min(1.8, camera.zoom + 0.16);
      if (action === 'out') camera.zoom = Math.max(0.62, camera.zoom - 0.16);
      if (action === 'reset') Object.assign(camera, { yaw: 0.55, pitch: 0.57, zoom: 1 });
      draw();
    }
  };
}
