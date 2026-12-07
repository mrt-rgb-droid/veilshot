(() => {
  const isTauri = Boolean(window.__TAURI_INTERNALS__);
  const fileInput = document.getElementById('fileInput');
  const pasteBtn = document.getElementById('pasteBtn');
  const closeBtn = document.getElementById('closeBtn');
  const dropArea = document.getElementById('dropArea');
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const emptyState = document.getElementById('emptyState');
  const downloadBtn = document.getElementById('downloadBtn');
  const autoScanBtn = document.getElementById('autoScanBtn');
  const amountsBtn = document.getElementById('amountsBtn');
  const styleSelect = document.getElementById('styleSelect');
  const warnBar = document.getElementById('warnBar');
  const invertBtn = document.getElementById('invertBtn');
  const statusText = document.getElementById('statusText');

  const textBar = document.getElementById('textBar');
  const textInput = document.getElementById('textInput');
  const fontFamilySelect = document.getElementById('fontFamilySelect');
  const boldToggleBtn = document.getElementById('boldToggleBtn');
  const fontSizeInput = document.getElementById('fontSizeInput');
  const textColorInput = document.getElementById('textColorInput');
  const applyTextBtn = document.getElementById('applyTextBtn');
  const cancelTextBtn = document.getElementById('cancelTextBtn');

  if (isTauri) {
    autoScanBtn.style.display = 'inline-flex';
    amountsBtn.style.display = 'inline-flex';
  }

  let sourceCanvas = null;
  let tool = 'lasso';
  let invertMode = false;
  let hideAmounts = false;
  let textBold = true;
  let ops = [];
  let redoStack = [];
  let peekingOriginal = false;
  let drawing = false;
  let currentOp = null;

  let activeMovePatch = null;
  let draggingPatch = false;
  let dragOffset = { x: 0, y: 0 };
  let pendingTextRect = null;

  function setStatus(msg) {
    statusText.textContent = msg;
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }

  function fontStack(kind) {
    if (kind === 'serif') return 'Georgia, "Times New Roman", serif';
    if (kind === 'mono') return 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
    return '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif';
  }

  function setTool(next) {
    commitMovePatch();
    closeTextBar();
    tool = next;
    document.querySelectorAll('.tool').forEach(b => b.classList.toggle('active', b.dataset.tool === next));
    if (next === 'move') setStatus('Kes & Taşı: Taşımak istediğiniz alanı seçin');
    else if (next === 'text') setStatus('Metin Düzenle: Değiştirmek istediğiniz yazının üstünü çizin');
  }

  document.querySelectorAll('.tool').forEach(btn => {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  });

  boldToggleBtn.addEventListener('click', () => {
    textBold = !textBold;
    boldToggleBtn.classList.toggle('active', textBold);
  });

  styleSelect.addEventListener('change', () => {
    warnBar.style.display = styleSelect.value === 'mosaic' ? 'block' : 'none';
    render();
  });

  invertBtn.addEventListener('click', () => {
    invertMode = !invertMode;
    invertBtn.classList.toggle('active', invertMode);
    render();
  });

  amountsBtn.addEventListener('click', () => {
    hideAmounts = !hideAmounts;
    amountsBtn.classList.toggle('active', hideAmounts);
  });

  function commitMovePatch() {
    if (activeMovePatch) {
      ops.push(activeMovePatch);
      redoStack = [];
      activeMovePatch = null;
      draggingPatch = false;
      render();
    }
  }

  function closeTextBar() {
    pendingTextRect = null;
    textBar.style.display = 'none';
    textInput.value = '';
  }

  function closeImage() {
    sourceCanvas = null;
    ops = [];
    redoStack = [];
    activeMovePatch = null;
    closeTextBar();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 0;
    canvas.height = 0;
    canvas.style.display = 'none';
    emptyState.style.display = 'block';
    downloadBtn.disabled = true;
    autoScanBtn.disabled = true;
    closeBtn.disabled = true;
    setStatus('Hazır — Boş sayfa');
  }

  closeBtn.addEventListener('click', closeImage);

  function undo() {
    if (activeMovePatch) {
      activeMovePatch = null;
      draggingPatch = false;
    } else if (ops.length > 0) {
      redoStack.push(ops.pop());
    }
    render();
  }

  function redo() {
    if (redoStack.length > 0) {
      ops.push(redoStack.pop());
      render();
    }
  }

  document.getElementById('undoBtn').addEventListener('click', undo);
  document.getElementById('redoBtn').addEventListener('click', redo);

  const compareBtn = document.getElementById('compareBtn');
  compareBtn.addEventListener('pointerdown', () => { peekingOriginal = true; compareBtn.classList.add('active'); render(); });
  const stopPeek = () => { if (!peekingOriginal) return; peekingOriginal = false; compareBtn.classList.remove('active'); render(); };
  compareBtn.addEventListener('pointerup', stopPeek);
  compareBtn.addEventListener('pointerleave', stopPeek);
  compareBtn.addEventListener('pointercancel', stopPeek);

  document.getElementById('clearBtn').addEventListener('click', () => {
    activeMovePatch = null;
    ops = [];
    redoStack = [];
    closeTextBar();
    render();
  });

  window.addEventListener('keydown', e => {
    if (document.activeElement === textInput) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    } else if (!e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'l') setTool('lasso');
      if (k === 'c') setTool('ellipse');
      if (k === 'r') setTool('rect');
      if (k === 'm') setTool('move');
      if (k === 't') setTool('text');
      if (k === 'i') { invertMode = !invertMode; invertBtn.classList.toggle('active', invertMode); render(); }
    }
  });

  async function loadImageFromDataUrl(dataUrl, label) {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await loadImageFromBlob(blob, label);
    } catch (err) {
      setStatus(`Paylaşılan görsel açılamadı: ${err.message || err}`);
    }
  }

  // Listen for Android Share / Edit Intent image
  window.addEventListener('veilshot-shared-image', e => {
    if (e.detail) loadImageFromDataUrl(e.detail, 'Paylaşılan ekran görüntüsü');
  });
  if (window.__VEILSHOT_SHARED_IMAGE__) {
    const shared = window.__VEILSHOT_SHARED_IMAGE__;
    window.__VEILSHOT_SHARED_IMAGE__ = null;
    loadImageFromDataUrl(shared, 'Paylaşılan ekran görüntüsü');
  }

  async function loadImageFromBlob(blob, label) {
    setStatus('Görsel yükleniyor...');
    try {
      let drawable = null;
      let w = 0, h = 0;

      if (typeof createImageBitmap === 'function') {
        try {
          const bmp = await createImageBitmap(blob);
          drawable = bmp;
          w = bmp.width;
          h = bmp.height;
        } catch (_) {
          drawable = null;
        }
      }

      if (!drawable) {
        drawable = await new Promise((resolve, reject) => {
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            const fr = new FileReader();
            fr.onload = () => {
              const img2 = new Image();
              img2.onload = () => resolve(img2);
              img2.onerror = () => reject(new Error('Görsel çözülemedi'));
              img2.src = fr.result;
            };
            fr.onerror = () => reject(new Error('Dosya okunamadı'));
            fr.readAsDataURL(blob);
          };
          img.src = url;
        });
        w = drawable.naturalWidth || drawable.width;
        h = drawable.naturalHeight || drawable.height;
      }

      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      off.getContext('2d').drawImage(drawable, 0, 0);
      if (typeof drawable.close === 'function') drawable.close();

      sourceCanvas = off;
      canvas.width = w;
      canvas.height = h;
      ops = [];
      redoStack = [];
      activeMovePatch = null;
      closeTextBar();

      emptyState.style.display = 'none';
      canvas.style.display = 'block';
      downloadBtn.disabled = false;
      autoScanBtn.disabled = false;
      closeBtn.disabled = false;
      render();
      setStatus(`${label || 'Görsel'} yüklendi (${w}×${h})`);
    } catch (err) {
      setStatus(`Yükleme hatası: ${err.message || err}`);
    }
  }

  fileInput.addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    loadImageFromBlob(file, file.name);
    fileInput.value = '';
  });

  window.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) { loadImageFromBlob(blob, 'Pano ekran görüntüsü'); return; }
      }
    }
  });

  pasteBtn.addEventListener('click', async () => {
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        setStatus('Panodan yapıştırmak için Ctrl+V kullanın');
        return;
      }
      const clipItems = await navigator.clipboard.read();
      for (const ci of clipItems) {
        const imgType = ci.types.find(t => t.startsWith('image/'));
        if (imgType) {
          const blob = await ci.getType(imgType);
          await loadImageFromBlob(blob, 'Pano ekran görüntüsü');
          return;
        }
      }
      setStatus('Panoda görsel bulunamadı');
    } catch (_) {
      setStatus('Pano izni yok — Ctrl+V ile yapıştırabilirsiniz');
    }
  });

  dropArea.addEventListener('dragover', e => { e.preventDefault(); dropArea.classList.add('dragover'); });
  dropArea.addEventListener('dragleave', () => dropArea.classList.remove('dragover'));
  dropArea.addEventListener('drop', e => {
    e.preventDefault();
    dropArea.classList.remove('dragover');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) loadImageFromBlob(file, file.name);
  });

  autoScanBtn.addEventListener('click', async () => {
    if (!isTauri || !sourceCanvas) return;
    setStatus('Yerel OCR taranıyor...');
    try {
      const dataUrl = sourceCanvas.toDataURL('image/png');
      const b64 = dataUrl.split(',')[1] || '';
      const found = await window.__TAURI_INTERNALS__.invoke('auto_scan_image', {
        imageBase64: b64,
        profile: 'developer',
        hideAmounts
      });
      found.forEach(b => {
        ops.push({ kind: 'redact', type: 'rect', x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height });
      });
      redoStack = [];
      render();
      setStatus(`OCR tamamlandı: ${found.length} hassas alan kapatıldı`);
    } catch (err) {
      setStatus(`OCR: Bu cihazda Tesseract yok — manuel araçlarla düzenleyebilirsiniz`);
    }
  });

  function getPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (canvas.width / rect.width),
      y: (ev.clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  // Samples top & bottom border colors for smooth gradient background fill
  function sampleTopBottomBg(c, x, y, w, h) {
    const cctx = c.getContext('2d', { willReadFrequently: true });
    const sx = Math.max(0, Math.min(c.width - 1, Math.floor(x)));
    const ex = Math.max(0, Math.min(c.width - 1, Math.floor(x + w)));
    const ty = Math.max(0, Math.min(c.height - 1, Math.floor(y) - 2));
    const by = Math.max(0, Math.min(c.height - 1, Math.floor(y + h) + 2));

    function avgRow(rowY) {
      let r = 0, g = 0, b = 0, n = 0;
      const step = Math.max(1, Math.floor((ex - sx) / 8));
      for (let px = sx; px <= ex; px += step) {
        const d = cctx.getImageData(px, rowY, 1, 1).data;
        r += d[0]; g += d[1]; b += d[2]; n++;
      }
      return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [20, 20, 22];
    }

    return { top: avgRow(ty), bottom: avgRow(by) };
  }

  // Extracts the actual ink color of the original text inside the box!
  function sampleInkColor(c, x, y, w, h, bgAvg) {
    const cctx = c.getContext('2d', { willReadFrequently: true });
    const sx = Math.max(0, Math.min(c.width - 1, Math.floor(x)));
    const sy = Math.max(0, Math.min(c.height - 1, Math.floor(y)));
    const sw = Math.max(1, Math.min(c.width - sx, Math.floor(w)));
    const sh = Math.max(1, Math.min(c.height - sy, Math.floor(h)));
    const data = cctx.getImageData(sx, sy, sw, sh).data;

    const scored = [];
    const stride = Math.max(1, Math.floor((sw * sh) / 600));
    for (let i = 0; i < sw * sh; i += stride) {
      const idx = i * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      const dist = Math.abs(r - bgAvg[0]) + Math.abs(g - bgAvg[1]) + Math.abs(b - bgAvg[2]);
      scored.push({ dist, r, g, b });
    }
    scored.sort((a, b) => b.dist - a.dist);
    const topN = scored.slice(0, Math.max(5, Math.floor(scored.length * 0.12)));
    if (!topN.length || topN[0].dist < 40) {
      const luma = 0.299 * bgAvg[0] + 0.587 * bgAvg[1] + 0.114 * bgAvg[2];
      return luma > 135 ? '#111113' : '#f4f4f5';
    }
    let r = 0, g = 0, b = 0;
    for (const p of topN) { r += p.r; g += p.g; b += p.b; }
    return rgbToHex(r / topN.length, g / topN.length, b / topN.length);
  }

  canvas.addEventListener('pointerdown', ev => {
    if (!sourceCanvas) return;
    canvas.setPointerCapture(ev.pointerId);
    const p = getPos(ev);

    if (tool === 'move' && activeMovePatch) {
      const m = activeMovePatch;
      if (p.x >= m.dx && p.x <= m.dx + m.w && p.y >= m.dy && p.y <= m.dy + m.h) {
        draggingPatch = true;
        dragOffset = { x: p.x - m.dx, y: p.y - m.dy };
        return;
      } else {
        commitMovePatch();
      }
    }

    drawing = true;
    if (tool === 'lasso') currentOp = { kind: 'redact', type: 'lasso', points: [p] };
    else if (tool === 'ellipse') currentOp = { kind: 'redact', type: 'ellipse', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    else if (tool === 'rect') currentOp = { kind: 'redact', type: 'rect', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    else if (tool === 'move' || tool === 'text') currentOp = { kind: 'select', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    render();
  });

  canvas.addEventListener('pointermove', ev => {
    if (!sourceCanvas) return;
    const p = getPos(ev);

    if (draggingPatch && activeMovePatch) {
      activeMovePatch.dx = Math.round(p.x - dragOffset.x);
      activeMovePatch.dy = Math.round(p.y - dragOffset.y);
      render();
      return;
    }

    if (!drawing || !currentOp) return;
    if (currentOp.type === 'lasso') currentOp.points.push(p);
    else { currentOp.x1 = p.x; currentOp.y1 = p.y; }
    render();
  });

  function finishPointer() {
    if (draggingPatch) {
      draggingPatch = false;
      setStatus('Parça taşındı — sabitlemek için dışına dokunun');
      return;
    }
    if (!drawing || !currentOp) return;
    drawing = false;

    if (currentOp.kind === 'redact') {
      ops.push(currentOp);
      redoStack = [];
      currentOp = null;
      render();
    } else if (currentOp.kind === 'select') {
      const x = Math.round(Math.min(currentOp.x0, currentOp.x1));
      const y = Math.round(Math.min(currentOp.y0, currentOp.y1));
      const w = Math.round(Math.abs(currentOp.x1 - currentOp.x0));
      const h = Math.round(Math.abs(currentOp.y1 - currentOp.y0));
      currentOp = null;

      if (w < 6 || h < 6) { render(); return; }

      if (tool === 'move') {
        render();
        const patchCanvas = document.createElement('canvas');
        patchCanvas.width = w;
        patchCanvas.height = h;
        patchCanvas.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h);
        const bg = sampleTopBottomBg(canvas, x, y, w, h);
        activeMovePatch = {
          kind: 'move',
          sx: x, sy: y, w, h,
          dx: x, dy: y,
          bgTop: `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`,
          bgBot: `rgb(${bg.bottom[0]}, ${bg.bottom[1]}, ${bg.bottom[2]})`,
          patchCanvas
        };
        setStatus('Parça kesildi! Üzerinden tutup istediğiniz yere sürükleyin');
        render();
      } else if (tool === 'text') {
        render();
        const bg = sampleTopBottomBg(canvas, x, y, w, h);
        const bgAvg = [
          Math.round((bg.top[0] + bg.bottom[0]) / 2),
          Math.round((bg.top[1] + bg.bottom[1]) / 2),
          Math.round((bg.top[2] + bg.bottom[2]) / 2)
        ];
        const detectedInk = sampleInkColor(canvas, x, y, w, h, bgAvg);
        pendingTextRect = {
          x, y, w, h,
          bgTop: `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`,
          bgBot: `rgb(${bg.bottom[0]}, ${bg.bottom[1]}, ${bg.bottom[2]})`
        };
        fontSizeInput.value = Math.max(12, Math.min(120, Math.round(h * 0.74)));
        textColorInput.value = detectedInk;
        textBar.style.display = 'flex';
        textInput.focus();
        setStatus(`Yazı rengi otomatik algılandı (${detectedInk}) — yeni metni yazın`);
        render();
      }
    }
  }

  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);

  applyTextBtn.addEventListener('click', () => {
    if (!pendingTextRect || !sourceCanvas) return;
    ops.push({
      kind: 'text',
      x: pendingTextRect.x,
      y: pendingTextRect.y,
      w: pendingTextRect.w,
      h: pendingTextRect.h,
      bgTop: pendingTextRect.bgTop,
      bgBot: pendingTextRect.bgBot,
      text: textInput.value,
      fontSize: parseInt(fontSizeInput.value, 10) || 24,
      fontFamily: fontFamilySelect.value,
      bold: textBold,
      fgColor: textColorInput.value
    });
    redoStack = [];
    closeTextBar();
    render();
    setStatus('Metin orijinal rengiyle güncellendi');
  });

  cancelTextBtn.addEventListener('click', () => { closeTextBar(); render(); });

  function traceShape(c, s) {
    c.beginPath();
    if (s.type === 'rect') {
      c.rect(Math.min(s.x0, s.x1), Math.min(s.y0, s.y1), Math.abs(s.x1 - s.x0), Math.abs(s.y1 - s.y0));
    } else if (s.type === 'ellipse') {
      const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
      c.ellipse(cx, cy, Math.max(1, Math.abs(s.x1 - s.x0) / 2), Math.max(1, Math.abs(s.y1 - s.y0) / 2), 0, 0, Math.PI * 2);
    } else if (s.type === 'lasso' && s.points.length > 1) {
      c.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) c.lineTo(s.points[i].x, s.points[i].y);
      c.closePath();
    }
  }

  function applyRedactFill(s, style) {
    ctx.save();
    traceShape(ctx, s);
    ctx.clip();

    if (style === 'solid') {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (style === 'smart') {
      const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(s.type === 'lasso' ? s.points[0].x : s.x0)));
      const py = Math.max(0, Math.min(canvas.height - 1, Math.floor(s.type === 'lasso' ? s.points[0].y : s.y0)));
      const d = ctx.getImageData(px, py, 1, 1).data;
      ctx.fillStyle = `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (style === 'mosaic') {
      const scale = 0.06;
      const tmp = document.createElement('canvas');
      tmp.width = Math.max(1, Math.floor(canvas.width * scale));
      tmp.height = Math.max(1, Math.floor(canvas.height * scale));
      tmp.getContext('2d').drawImage(sourceCanvas, 0, 0, tmp.width, tmp.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
    }
    ctx.restore();
  }

  function fillGradientRect(x, y, w, h, topColor, botColor) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, botColor);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }

  function render() {
    if (!sourceCanvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (peekingOriginal) { ctx.drawImage(sourceCanvas, 0, 0); return; }
    const style = styleSelect.value;

    const redactOps = ops.filter(o => o.kind === 'redact');
    if (currentOp && currentOp.kind === 'redact') redactOps.push(currentOp);

    if (invertMode && redactOps.length > 0) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.beginPath();
      redactOps.forEach(s => {
        if (s.type === 'rect') {
          ctx.rect(Math.min(s.x0, s.x1), Math.min(s.y0, s.y1), Math.abs(s.x1 - s.x0), Math.abs(s.y1 - s.y0));
        } else if (s.type === 'ellipse') {
          const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
          const rx = Math.max(1, Math.abs(s.x1 - s.x0) / 2);
          const ry = Math.max(1, Math.abs(s.y1 - s.y0) / 2);
          ctx.moveTo(cx + rx, cy);
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        } else if (s.type === 'lasso' && s.points.length > 1) {
          ctx.moveTo(s.points[0].x, s.points[0].y);
          for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
          ctx.closePath();
        }
      });
      ctx.clip();
      ctx.drawImage(sourceCanvas, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(sourceCanvas, 0, 0);
      redactOps.forEach(s => applyRedactFill(s, style));
    }

    const editOps = ops.filter(o => o.kind === 'move' || o.kind === 'text');
    if (activeMovePatch) editOps.push(activeMovePatch);

    for (const op of editOps) {
      if (op.kind === 'move') {
        fillGradientRect(op.sx, op.sy, op.w, op.h, op.bgTop, op.bgBot);
        ctx.drawImage(op.patchCanvas, op.dx, op.dy);
        if (op === activeMovePatch) {
          ctx.save();
          ctx.strokeStyle = '#f4f4f5';
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = Math.max(2, canvas.width / 350);
          ctx.strokeRect(op.dx, op.dy, op.w, op.h);
          ctx.restore();
        }
      } else if (op.kind === 'text') {
        fillGradientRect(op.x, op.y, op.w, op.h, op.bgTop, op.bgBot);
        ctx.fillStyle = op.fgColor;
        const weight = op.bold ? '700' : '400';
        ctx.font = `${weight} ${op.fontSize}px ${fontStack(op.fontFamily)}`;
        ctx.textBaseline = 'middle';
        ctx.fillText(op.text, op.x + 4, op.y + op.h / 2);
      }
    }

    if (currentOp) {
      ctx.save();
      ctx.strokeStyle = '#f4f4f5';
      ctx.lineWidth = Math.max(2, canvas.width / 350);
      if (currentOp.kind === 'select') {
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(
          Math.min(currentOp.x0, currentOp.x1),
          Math.min(currentOp.y0, currentOp.y1),
          Math.abs(currentOp.x1 - currentOp.x0),
          Math.abs(currentOp.y1 - currentOp.y0)
        );
      } else {
        traceShape(ctx, currentOp);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (pendingTextRect) {
      ctx.save();
      ctx.strokeStyle = '#f4f4f5';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = Math.max(2, canvas.width / 350);
      ctx.strokeRect(pendingTextRect.x, pendingTextRect.y, pendingTextRect.w, pendingTextRect.h);
      ctx.restore();
    }
  }

  downloadBtn.addEventListener('click', async () => {
    if (!sourceCanvas) return;
    commitMovePatch();
    closeTextBar();
    render();

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) { setStatus('PNG oluşturulamadı'); return; }

    if (typeof window.showSaveFilePicker === 'function') {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: 'veilshot_clean.png',
          types: [{ description: 'PNG Image', accept: { 'image/png': ['.png'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setStatus('Temiz PNG seçilen konuma kaydedildi (EXIF silindi)');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    if (navigator.canShare && navigator.share) {
      try {
        const file = new File([blob], 'veilshot_clean.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'VeilShot' });
          setStatus('Temiz PNG paylaşıldı / kaydedildi');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    if (isTauri) {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const b64 = dataUrl.split(',')[1] || '';
        const savedPath = await window.__TAURI_INTERNALS__.invoke('save_png_bytes', { pngBase64: b64 });
        setStatus(`Kaydedildi: ${savedPath}`);
        return;
      } catch (_) {}
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'veilshot_clean.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus('Temiz PNG indirildi');
  });
})();
