const canvas = document.querySelector('#paintCanvas');
const frame = document.querySelector('#canvasFrame');
const context = canvas.getContext('2d');
const palette = document.querySelector('#colorPalette');
const backgroundPalette = document.querySelector('#backgroundPalette');
const brushInput = document.querySelector('#brushSize');
const brushValue = document.querySelector('#brushSizeValue');
const customColor = document.querySelector('#customColor');
const mirrorSelect = document.querySelector('#mirrorSelect');
const tuneSelect = document.querySelector('#tuneSelect');
const emojiPalette = document.querySelector('#emojiPalette');
const paintModeButton = document.querySelector('#paintModeButton');
const eraserButton = document.querySelector('#eraserButton');
const undoButton = document.querySelector('#undoButton');
const clearButton = document.querySelector('#clearButton');
const saveButton = document.querySelector('#saveButton');
const soundButton = document.querySelector('#soundButton');
const emptyMessage = document.querySelector('#emptyMessage');
const hint = document.querySelector('#canvasHint');
const horizontalAxis = document.querySelector('#horizontalAxis');
const verticalAxis = document.querySelector('#verticalAxis');
const hexAxes = document.querySelector('#hexAxes');
const confettiLayer = document.querySelector('#confettiLayer');
const galleryButton = document.querySelector('#galleryButton');
const galleryModal = document.querySelector('#galleryModal');
const galleryGrid = document.querySelector('#galleryGrid');
const closeGalleryButton = document.querySelector('#closeGalleryButton');

const colors = ['#ff5c96', '#ff9d43', '#ffd94c', '#5ccf91', '#58b9ec', '#7d78e9', '#b66bd8', '#8c5a42', '#ffffff', '#36435a'];
const backgroundColors = ['#fffefa', '#fff0f6', '#fff7d7', '#e7f9f0', '#e7f5ff', '#eee7ff'];
const emojis = ['🦄', '🌈', '⭐', '🦋', '❤️', '🌸', '🐱', '🚀', '🍓', '🦖'];
let color = colors[0];
let canvasBackground = backgroundColors[0];
let brushSize = Number(brushInput.value);
let mirrorMode = 'vertical';
let toolMode = 'paint';
let selectedEmoji = emojis[0];
let drawing = false;
let lastPoint = null;
let history = [];
let hasPainted = false;
let soundOn = false;
let musicTimer = null;
let musicStep = 0;
let musicContext = null;
let tune = 'bouncy';

function makePalette() {
  colors.forEach((shade, index) => {
    const button = document.createElement('button');
    button.className = `color-button${index === 0 ? ' active' : ''}`;
    button.style.setProperty('--color', shade);
    button.type = 'button';
    button.setAttribute('aria-label', `Choose color ${index + 1}`);
    button.addEventListener('click', () => {
      color = shade;
      selectTool('paint');
      document.querySelectorAll('.color-button').forEach((item) => item.classList.toggle('active', item === button));
      customColor.classList.remove('active');
      chirp(510);
    });
    palette.append(button);
  });
}

function makeBackgroundPalette() {
  backgroundColors.forEach((shade, index) => {
    const button = document.createElement('button');
    button.className = `background-button${index === 0 ? ' active' : ''}`;
    button.style.setProperty('--background', shade);
    button.type = 'button';
    button.setAttribute('aria-label', `Choose canvas background ${index + 1}`);
    button.addEventListener('click', () => {
      canvasBackground = shade;
      frame.style.setProperty('--canvas-background', shade);
      document.querySelectorAll('.background-button').forEach((item) => item.classList.toggle('active', item === button));
      chirp(650 + index * 18);
    });
    backgroundPalette.append(button);
  });
}

function makeEmojiPalette() {
  emojis.forEach((emoji, index) => {
    const button = document.createElement('button');
    button.className = 'emoji-button';
    button.type = 'button';
    button.textContent = emoji;
    button.setAttribute('aria-label', `Use ${emoji} emoji stamp`);
    button.addEventListener('click', () => {
      selectTool('emoji');
      selectedEmoji = emoji;
      document.querySelectorAll('.emoji-button').forEach((item) => item.classList.toggle('active', item === button));
      document.querySelectorAll('.color-button').forEach((item) => item.classList.remove('active'));
      customColor.classList.remove('active');
      chirp(760 + index * 20);
    });
    emojiPalette.append(button);
  });
}

function selectTool(mode) {
  toolMode = mode;
  const painting = mode === 'paint';
  const erasing = mode === 'eraser';
  paintModeButton.classList.toggle('active', painting);
  paintModeButton.setAttribute('aria-pressed', painting);
  eraserButton.classList.toggle('active', erasing);
  eraserButton.setAttribute('aria-pressed', erasing);
  if (mode !== 'emoji') document.querySelectorAll('.emoji-button').forEach((item) => item.classList.remove('active'));
}

function resizeCanvas() {
  const snapshot = canvas.width ? context.getImageData(0, 0, canvas.width, canvas.height) : null;
  const width = Math.round(frame.clientWidth * window.devicePixelRatio);
  const height = Math.round(frame.clientHeight * window.devicePixelRatio);
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  if (snapshot) context.putImageData(snapshot, 0, 0);
}

function pointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
}

function symmetryPoints(point) {
  const w = canvas.width;
  const h = canvas.height;
  if (mirrorMode === 'vertical') return [point, { x: w - point.x, y: point.y }];
  if (mirrorMode === 'horizontal') return [point, { x: point.x, y: h - point.y }];
  if (mirrorMode === 'quad') return [point, { x: w - point.x, y: point.y }, { x: point.x, y: h - point.y }, { x: w - point.x, y: h - point.y }];
  if (mirrorMode === 'hex') {
    const centerX = w / 2;
    const centerY = h / 2;
    const dx = point.x - centerX;
    const dy = point.y - centerY;
    return Array.from({ length: 6 }, (_, index) => {
      const angle = (Math.PI / 3) * index;
      return { x: centerX + dx * Math.cos(angle) - dy * Math.sin(angle), y: centerY + dx * Math.sin(angle) + dy * Math.cos(angle) };
    });
  }
  return [point];
}

function drawSegment(from, to) {
  const fromPoints = symmetryPoints(from);
  const toPoints = symmetryPoints(to);
  context.save();
  context.globalCompositeOperation = toolMode === 'eraser' ? 'destination-out' : 'source-over';
  context.strokeStyle = color;
  context.lineWidth = brushSize * window.devicePixelRatio;
  for (let index = 0; index < fromPoints.length; index += 1) {
    context.beginPath();
    context.moveTo(fromPoints[index].x, fromPoints[index].y);
    context.lineTo(toPoints[index].x, toPoints[index].y);
    context.stroke();
  }
  context.restore();
}

function stamp(point) {
  context.save();
  context.globalCompositeOperation = toolMode === 'eraser' ? 'destination-out' : 'source-over';
  context.fillStyle = color;
  context.beginPath();
  context.arc(point.x, point.y, (brushSize * window.devicePixelRatio) / 2, 0, Math.PI * 2);
  context.fill();
  symmetryPoints(point).slice(1).forEach((mirrored) => {
    context.beginPath();
    context.arc(mirrored.x, mirrored.y, (brushSize * window.devicePixelRatio) / 2, 0, Math.PI * 2);
    context.fill();
  });
  context.restore();
}

function stampEmoji(point) {
  const size = Math.max(22, brushSize * 1.8) * window.devicePixelRatio;
  context.save();
  context.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  symmetryPoints(point).forEach((mirrored) => context.fillText(selectedEmoji, mirrored.x, mirrored.y));
  context.restore();
}

function saveHistory() {
  history.push(context.getImageData(0, 0, canvas.width, canvas.height));
  if (history.length > 20) history.shift();
  undoButton.disabled = false;
}

function showPaintingState() {
  hasPainted = true;
  emptyMessage.classList.add('hidden');
}

function canvasHasPaint() {
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] !== 0) return true;
  }
  return false;
}

function updateHint() {
  const labels = { vertical: 'Draw on one side and watch the magic happen!', horizontal: 'Everything you paint is reflected above and below!', quad: 'Four-corners magic is making a beautiful pattern!', hex: 'Six-fold kaleidoscope magic is ready to sparkle!', none: 'Free paint mode — every mark is all yours!' };
  hint.textContent = labels[mirrorMode];
  verticalAxis.classList.toggle('hidden', !['vertical', 'quad'].includes(mirrorMode));
  horizontalAxis.classList.toggle('hidden', !['horizontal', 'quad'].includes(mirrorMode));
  hexAxes.classList.toggle('hidden', mirrorMode !== 'hex');
}

function getMusicContext() {
  if (!musicContext && window.AudioContext) musicContext = new AudioContext();
  return musicContext;
}

function chirp(frequency = 620) {
  const audio = getMusicContext();
  if (!soundOn || !audio) return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
  gain.gain.setValueAtTime(.045, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .14);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + .14);
}

function playMusicStep() {
  const audio = getMusicContext();
  if (!audio) return;
  const tunes = {
    bouncy: [523.25, 659.25, 783.99, 659.25, 587.33, 739.99, 880, 739.99, 659.25, 783.99, 1046.5, 783.99],
    twinkle: [783.99, 880, 1046.5, 880, 783.99, 659.25, 783.99, 1046.5, 1174.66, 1046.5, 880, 783.99],
    sunny: [523.25, 587.33, 659.25, 698.46, 783.99, 698.46, 659.25, 587.33, 523.25, 659.25, 783.99, 1046.5]
  };
  const melody = tunes[tune];
  const now = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.value = melody[musicStep % melody.length];
  gain.gain.setValueAtTime(.035, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + .3);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + .32);
  musicStep += 1;
}

function toggleMusic() {
  soundOn = !soundOn;
  soundButton.setAttribute('aria-pressed', soundOn);
  soundButton.setAttribute('aria-label', soundOn ? 'Turn fun music off' : 'Turn fun music on');
  if (soundOn) {
    getMusicContext()?.resume();
    playMusicStep();
    musicTimer = window.setInterval(playMusicStep, 340);
  } else {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}

function launchConfetti() {
  const confettiColors = ['#ff719f', '#ffbd54', '#70cfac', '#6dbde8', '#af7ce0'];
  for (let index = 0; index < 70; index += 1) {
    const piece = document.createElement('i');
    piece.className = 'confetti';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.setProperty('--confetti-color', confettiColors[index % confettiColors.length]);
    piece.style.setProperty('--drift', `${-150 + Math.random() * 300}px`);
    piece.style.setProperty('--spin', `${360 + Math.random() * 720}deg`);
    piece.style.setProperty('--delay', `${Math.random() * .36}s`);
    confettiLayer.append(piece);
    window.setTimeout(() => piece.remove(), 3000);
  }
}

function readCreations() {
  try { return JSON.parse(localStorage.getItem('miraMirrorCreations') || '[]'); }
  catch { return []; }
}

function saveCreation(image) {
  try {
    const creations = readCreations();
    creations.unshift({ id: Date.now(), image, createdAt: new Date().toLocaleString() });
    localStorage.setItem('miraMirrorCreations', JSON.stringify(creations.slice(0, 30)));
  } catch { /* The regular PNG download still works if browser storage is full. */ }
}

function renderGallery() {
  const creations = readCreations();
  galleryGrid.replaceChildren();
  if (!creations.length) {
    const empty = document.createElement('p');
    empty.className = 'gallery-empty';
    empty.textContent = 'Your saved masterpieces will appear here. Paint something wonderful!';
    galleryGrid.append(empty);
    return;
  }
  creations.forEach((creation) => {
    const item = document.createElement('article');
    item.className = 'gallery-item';
    const image = document.createElement('img');
    image.src = creation.image;
    image.alt = `Saved mirror painting from ${creation.createdAt}`;
    const date = document.createElement('p');
    date.textContent = creation.createdAt;
    item.append(image, date);
    galleryGrid.append(item);
  });
}

function openGallery() {
  renderGallery();
  galleryModal.hidden = false;
  closeGalleryButton.focus();
}

function closeGallery() { galleryModal.hidden = true; }

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  resizeCanvas();
  saveHistory();
  drawing = true;
  lastPoint = pointFromEvent(event);
  if (toolMode === 'emoji') stampEmoji(lastPoint);
  else stamp(lastPoint);
  showPaintingState();
  chirp(570);
});

canvas.addEventListener('pointermove', (event) => {
  if (!drawing) return;
  const point = pointFromEvent(event);
  if (toolMode === 'emoji') {
    const distance = Math.hypot(point.x - lastPoint.x, point.y - lastPoint.y);
    if (distance > brushSize * window.devicePixelRatio * .7) {
      stampEmoji(point);
      lastPoint = point;
    }
  } else drawSegment(lastPoint, point);
  lastPoint = point;
});

canvas.addEventListener('pointerup', () => { drawing = false; lastPoint = null; });
canvas.addEventListener('pointercancel', () => { drawing = false; lastPoint = null; });

brushInput.addEventListener('input', () => {
  brushSize = Number(brushInput.value);
  brushValue.value = brushSize;
  brushInput.style.background = `linear-gradient(to right, #9d77c3 ${((brushSize - 4) / 50) * 100}%, #eadff3 ${((brushSize - 4) / 50) * 100}%)`;
});

mirrorSelect.addEventListener('change', () => {
  mirrorMode = mirrorSelect.value;
  updateHint();
  chirp(720);
});

tuneSelect.addEventListener('change', () => {
  tune = tuneSelect.value;
  musicStep = 0;
  chirp(760);
});

customColor.addEventListener('input', () => {
  color = customColor.value;
  customColor.style.setProperty('--custom-color', color);
  customColor.classList.add('active');
  selectTool('paint');
  document.querySelectorAll('.color-button, .emoji-button').forEach((item) => item.classList.remove('active'));
});

paintModeButton.addEventListener('click', () => {
  selectTool('paint');
  chirp(560);
});

eraserButton.addEventListener('click', () => {
  selectTool('eraser');
  chirp(390);
});

undoButton.addEventListener('click', () => {
  const previous = history.pop();
  if (!previous) return;
  context.putImageData(previous, 0, 0);
  hasPainted = canvasHasPaint();
  undoButton.disabled = history.length === 0;
  emptyMessage.classList.toggle('hidden', hasPainted);
  chirp(380);
});

clearButton.addEventListener('click', () => {
  if (!hasPainted || !window.confirm('Clear your whole picture?')) return;
  saveHistory();
  context.clearRect(0, 0, canvas.width, canvas.height);
  hasPainted = false;
  emptyMessage.classList.remove('hidden');
  chirp(340);
});

saveButton.addEventListener('click', () => {
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = canvas.width;
  exportCanvas.height = canvas.height;
  const exportContext = exportCanvas.getContext('2d');
  exportContext.fillStyle = canvasBackground;
  exportContext.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  exportContext.drawImage(canvas, 0, 0);
  const picture = exportCanvas.toDataURL('image/png');
  saveCreation(picture);
  const link = document.createElement('a');
  link.download = 'miras-mirror-picture.png';
  link.href = picture;
  link.click();
  launchConfetti();
  chirp(840);
});

galleryButton.addEventListener('click', openGallery);
closeGalleryButton.addEventListener('click', closeGallery);
galleryModal.addEventListener('click', (event) => { if (event.target === galleryModal) closeGallery(); });
window.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeGallery(); });

soundButton.addEventListener('click', toggleMusic);

makePalette();
makeBackgroundPalette();
makeEmojiPalette();
resizeCanvas();
updateHint();
window.addEventListener('resize', resizeCanvas);
