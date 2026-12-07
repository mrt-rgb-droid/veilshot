(() => {
  const isTauri = Boolean(window.__TAURI_INTERNALS__);
  const androidBridge = () => (window.VeilShotAndroid && typeof window.VeilShotAndroid.shareImage === 'function' ? window.VeilShotAndroid : null);

  const fileInput = document.getElementById('fileInput');
  const batchBtn = document.getElementById('batchBtn');
  const pasteBtn = document.getElementById('pasteBtn');
  const closeBtn = document.getElementById('closeBtn');
  const shareBtn = document.getElementById('shareBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const dropArea = document.getElementById('dropArea');
  const emptyState = document.getElementById('emptyState');
  const viewport = document.getElementById('viewport');
  const canvasStage = document.getElementById('canvasStage');
  const autoScanBtn = document.getElementById('autoScanBtn');
  const amountsBtn = document.getElementById('amountsBtn');
  const styleSelect = document.getElementById('styleSelect');
  const warnBar = document.getElementById('warnBar');
  const invertBtn = document.getElementById('invertBtn');
  const statusText = document.getElementById('statusText');
  const metaText = document.getElementById('metaText');

  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const zoomResetBtn = document.getElementById('zoomResetBtn');
  const zoomInBtn = document.getElementById('zoomInBtn');

  // Sub-bars for the 6 modes
  const redactBar = document.getElementById('redactBar');
  const eraseBar = document.getElementById('eraseBar');
  const annotateBar = document.getElementById('annotateBar');
  const layoutBar = document.getElementById('layoutBar');
  const textBar = document.getElementById('textBar');

  const redactSizeWrap = document.getElementById('redactSizeWrap');
  const strokeSizeInput = document.getElementById('strokeSizeInput');
  const strokeSizeVal = document.getElementById('strokeSizeVal');

  const eraseSizeWrap = document.getElementById('eraseSizeWrap');
  const eraseSizeInput = document.getElementById('eraseSizeInput');
  const eraseSizeVal = document.getElementById('eraseSizeVal');

  const annotateSizeInput = document.getElementById('annotateSizeInput');
  const annotateSizeVal = document.getElementById('annotateSizeVal');
  const drawColors = document.getElementById('drawColors');

  const textInput = document.getElementById('textInput');
  const fontFamilySelect = document.getElementById('fontFamilySelect');
  const boldToggleBtn = document.getElementById('boldToggleBtn');
  const italicToggleBtn = document.getElementById('italicToggleBtn');
  const shadowToggleBtn = document.getElementById('shadowToggleBtn');
  const textAlignSelect = document.getElementById('textAlignSelect');
  const fontSizeInput = document.getElementById('fontSizeInput');
  const textColorInput = document.getElementById('textColorInput');
  const rescanTextBtn = document.getElementById('rescanTextBtn');
  const applyTextBtn = document.getElementById('applyTextBtn');
  const cancelTextBtn = document.getElementById('cancelTextBtn');

  const cropActions = document.getElementById('cropActions');
  const cropInfo = document.getElementById('cropInfo');
  const saveCropBtn = document.getElementById('saveCropBtn');
  const shareCropBtn = document.getElementById('shareCropBtn');
  const applyCropBtn = document.getElementById('applyCropBtn');
  const cancelCropBtn = document.getElementById('cancelCropBtn');

  const exportModal = document.getElementById('exportModal');
  const exportModalTitle = document.getElementById('exportModalTitle');
  const closeExportModalBtn = document.getElementById('closeExportModalBtn');
  const exportFormatSelect = document.getElementById('exportFormatSelect');
  const qualityField = document.getElementById('qualityField');
  const exportQualityInput = document.getElementById('exportQualityInput');
  const qualityVal = document.getElementById('qualityVal');
  const exportNameInput = document.getElementById('exportNameInput');
  const exportHint = document.getElementById('exportHint');
  const modalShareBtn = document.getElementById('modalShareBtn');
  const modalSaveBtn = document.getElementById('modalSaveBtn');

  const batchModal = document.getElementById('batchModal');
  const closeBatchModalBtn = document.getElementById('closeBatchModalBtn');
  const batchFileInput = document.getElementById('batchFileInput');
  const batchCountText = document.getElementById('batchCountText');
  const batchFileList = document.getElementById('batchFileList');
  const batchFormatSelect = document.getElementById('batchFormatSelect');
  const batchQualityField = document.getElementById('batchQualityField');
  const batchQualityInput = document.getElementById('batchQualityInput');
  const batchQualityVal = document.getElementById('batchQualityVal');
  const batchResizeSelect = document.getElementById('batchResizeSelect');
  const batchStatusText = document.getElementById('batchStatusText');
  const batchSharePdfBtn = document.getElementById('batchSharePdfBtn');
  const batchRunBtn = document.getElementById('batchRunBtn');

  if (isTauri || androidBridge()) {
    autoScanBtn.style.display = 'inline-flex';
    amountsBtn.style.display = 'inline-flex';
  }

  let docs = [];
  let activeDocId = null;
  let nextDocId = 1;

  // Mode & remembered sub-tools
  let activeMode = 'redact';
  const modeSubTool = {
    pan: 'pan',
    redact: 'brush',
    erase: 'eraseBrush',
    text: 'text',
    annotate: 'arrow',
    layout: 'crop'
  };
  let tool = 'brush';

  let invertMode = false;
  let hideAmounts = false;
  let textBold = false;
  let textItalic = false;
  let textShadow = false;
  let strokeSize = 28;
  let eraseSize = 38;
  let annotateSize = 26;
  let drawColor = '#ef4444';

  // Smooth stage pan & zoom
  let zoomLevel = 1;
  let panX = 0;
  let panY = 0;
  let spacePressed = false;
  let stagePanning = false;
  let panStart = { x: 0, y: 0, ox: 0, oy: 0 };
  const activePointers = new Map();
  let pinchState = null;

  let peekingOriginal = false;
  let drawing = false;
  let drawingDoc = null;
  let pointerStart = null;
  let currentOp = null;

  let activeMovePatch = null;
  let draggingPatch = false;
  let dragOffset = { x: 0, y: 0 };

  let pendingTextRect = null;
  let pendingCropRect = null;
  let exportTargetMode = 'full';
  let batchFiles = [];

  const MIME_TO_EXT = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/x-icon': 'ico',
    'application/pdf': 'pdf'
  };

  const MIME_LABEL = {
    'image/png': 'PNG',
    'image/jpeg': 'JPEG',
    'image/webp': 'WebP',
    'image/bmp': 'BMP',
    'image/x-icon': 'ICO',
    'application/pdf': 'PDF'
  };

  function getActiveDoc() {
    return docs.find(d => d.id === activeDocId) || null;
  }

  function setStatus(msg) {
    statusText.textContent = msg;
  }

  function normalizeExportMime(mime) {
    if (!mime) return 'image/png';
    const m = mime.toLowerCase();
    if (m === 'image/jpg' || m === 'image/jpeg') return 'image/jpeg';
    if (m === 'image/webp') return 'image/webp';
    if (m === 'image/bmp' || m === 'image/x-ms-bmp') return 'image/bmp';
    if (m === 'image/png') return 'image/png';
    return 'image/png';
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }

  function fontStack(kind) {
    if (kind === 'serif') return 'Georgia, "Times New Roman", "Noto Serif", serif';
    if (kind === 'display') return 'Impact, "Arial Black", "Trebuchet MS", sans-serif';
    if (kind === 'condensed') return '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", sans-serif';
    if (kind === 'mono') return 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
    return '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif';
  }

  function updateMeta() {
    const doc = getActiveDoc();
    if (!doc) {
      metaText.textContent = 'Çevrimdışı • EXIF Temiz';
      return;
    }
    const fmt = MIME_LABEL[normalizeExportMime(doc.mime)] || 'PNG';
    const multi = docs.length > 1 ? `${docs.length} görsel • ` : '';
    metaText.textContent = `${multi}${doc.canvas.width}×${doc.canvas.height} • ${fmt} • EXIF Temiz`;
  }

  function updateStageTransform() {
    canvasStage.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
    zoomResetBtn.textContent = `${Math.round(zoomLevel * 100)}%`;
  }

  function resetViewport() {
    zoomLevel = 1;
    panX = 0;
    panY = 0;
    updateStageTransform();
  }

  function layoutDocCards() {
    const rect = dropArea.getBoundingClientRect();
    const maxH = Math.max(180, rect.height - 70);
    const maxW = docs.length > 1
      ? Math.max(200, Math.floor((rect.width - 64) / Math.min(docs.length, 2.2)))
      : Math.max(220, rect.width - 56);

    for (const d of docs) {
      const scale = Math.min(maxW / d.canvas.width, maxH / d.canvas.height, 1);
      d.canvas.style.width = `${Math.max(80, Math.round(d.canvas.width * scale))}px`;
      d.canvas.style.height = `${Math.max(80, Math.round(d.canvas.height * scale))}px`;
      d.cardEl.classList.toggle('active', d.id === activeDocId);
      d.headEl.style.display = docs.length > 1 ? 'flex' : 'none';
    }
  }

  window.addEventListener('resize', () => { if (docs.length) layoutDocCards(); });

  function syncToolbarAvailability() {
    const hasDocs = docs.length > 0;
    emptyState.style.display = hasDocs ? 'none' : 'block';
    viewport.classList.toggle('has-docs', hasDocs);
    downloadBtn.disabled = !hasDocs;
    shareBtn.disabled = !hasDocs;
    autoScanBtn.disabled = !hasDocs;
    closeBtn.disabled = !hasDocs;

    const active = getActiveDoc();
    if (active) {
      const sameOpt = exportFormatSelect.querySelector('option[value="same"]');
      if (sameOpt) sameOpt.textContent = `Aynı Format (${MIME_LABEL[active.mime] || 'PNG'})`;
    }
    updateMeta();
  }

  function setActiveDoc(id) {
    if (activeDocId === id) return;
    commitMovePatch();
    closeTextEditor();
    closeCropSelection();
    activeDocId = id;
    layoutDocCards();
    syncToolbarAvailability();
    const doc = getActiveDoc();
    if (doc) {
      renderDoc(doc);
      if (tool === 'text') scanTextRegions(false);
    }
  }

  // =========================================================================
  // 6-MODE GROUPED TOOLBAR LOGIC
  // =========================================================================
  function syncSubBars() {
    redactBar.style.display = activeMode === 'redact' ? 'flex' : 'none';
    eraseBar.style.display = activeMode === 'erase' ? 'flex' : 'none';
    annotateBar.style.display = activeMode === 'annotate' ? 'flex' : 'none';
    layoutBar.style.display = activeMode === 'layout' ? 'flex' : 'none';
    textBar.style.display = activeMode === 'text' ? 'flex' : 'none';

    redactSizeWrap.style.display = tool === 'brush' ? 'inline-flex' : 'none';
    eraseSizeWrap.style.display = tool === 'eraseBrush' ? 'inline-flex' : 'none';

    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === activeMode));
    document.querySelectorAll('.sub-tool').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
    dropArea.classList.toggle('pan-mode', tool === 'pan');
  }

  function setMode(mode, explicitSubTool) {
    commitMovePatch();
    closeTextEditor();
    closeCropSelection();
    activeMode = mode;
    if (explicitSubTool) modeSubTool[mode] = explicitSubTool;
    tool = modeSubTool[mode] || mode;
    syncSubBars();

    if (tool === 'highlight' && drawColor === '#ef4444') {
      const yellow = drawColors.querySelector('[data-color="#facc15"]');
      if (yellow) yellow.click();
    }

    if (tool === 'pan') setStatus('Gezin: Boyama yapmadan sahneyi sürükleyip gezebilirsiniz');
    else if (tool === 'brush') setStatus('Sansür Fırçası: Gizlemek istediğiniz yerin üstünden geçin');
    else if (tool === 'erase') setStatus('Logo / Nesne Kaldır: Temizlemek istediğiniz nesneyi çember içine alın');
    else if (tool === 'eraseBrush') setStatus('Logo / Nesne Kaldır: Temizlemek istediğiniz nesneyi tek hamlede boyayın');
    else if (tool === 'eraseRect') setStatus('Logo / Nesne Kaldır: Temizlemek istediğiniz alanı kutu içine alın');
    else if (tool === 'arrow') setStatus('Ok: Başlangıçtan hedefe sürükleyin');
    else if (tool === 'highlight') setStatus('Fosforlu Vurgu: Önemli satırların üstünden geçin');
    else if (tool === 'move') setStatus('Kes & Taşı: Taşımak istediğiniz alanı seçin');
    else if (tool === 'crop') setStatus('Parça Kaydet: Ayrı kaydetmek veya kırpmak istediğiniz alanı çizin');
    else if (tool === 'text') {
      if (getActiveDoc()) scanTextRegions(false);
      else setStatus('Metin Düzenle: Önce bir görsel açın');
    } else {
      setStatus('Hazır');
    }
    renderAll();
  }

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  document.querySelectorAll('.sub-tool').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tool;
      modeSubTool[activeMode] = t;
      setMode(activeMode, t);
    });
  });

  strokeSizeInput.addEventListener('input', () => {
    strokeSize = parseInt(strokeSizeInput.value, 10) || 28;
    strokeSizeVal.textContent = String(strokeSize);
  });

  eraseSizeInput.addEventListener('input', () => {
    eraseSize = parseInt(eraseSizeInput.value, 10) || 34;
    eraseSizeVal.textContent = String(eraseSize);
  });

  annotateSizeInput.addEventListener('input', () => {
    annotateSize = parseInt(annotateSizeInput.value, 10) || 26;
    annotateSizeVal.textContent = String(annotateSize);
  });

  drawColors.querySelectorAll('.swatch-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      drawColor = dot.dataset.color;
      drawColors.querySelectorAll('.swatch-dot').forEach(d => d.classList.toggle('active', d === dot));
    });
  });

  // Zoom & Pan controls
  zoomInBtn.addEventListener('click', () => {
    if (!docs.length) return;
    zoomLevel = Math.min(6, +(zoomLevel * 1.25).toFixed(2));
    updateStageTransform();
  });

  zoomOutBtn.addEventListener('click', () => {
    if (!docs.length) return;
    zoomLevel = Math.max(0.25, +(zoomLevel / 1.25).toFixed(2));
    updateStageTransform();
  });

  zoomResetBtn.addEventListener('click', resetViewport);

  dropArea.addEventListener('wheel', e => {
    if (!docs.length) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomLevel = Math.max(0.25, Math.min(6, +(zoomLevel * factor).toFixed(3)));
    updateStageTransform();
  }, { passive: false });

  function isPanActive(ev) {
    return tool === 'pan' || spacePressed || (ev && ev.button === 1);
  }

  dropArea.addEventListener('pointerdown', ev => {
    if (!docs.length) return;
    activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    if (activePointers.size === 2) {
      drawing = false;
      currentOp = null;
      if (drawingDoc) renderDoc(drawingDoc);
      drawingDoc = null;
      stagePanning = false;

      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchState = { dist, midX, midY, startZoom: zoomLevel, startPanX: panX, startPanY: panY };
      return;
    }

    if (activePointers.size === 1 && isPanActive(ev)) {
      stagePanning = true;
      dropArea.classList.add('panning');
      panStart = { x: ev.clientX, y: ev.clientY, ox: panX, oy: panY };
      try { dropArea.setPointerCapture(ev.pointerId); } catch (_) {}
    }
  });

  dropArea.addEventListener('pointermove', ev => {
    if (!activePointers.has(ev.pointerId)) return;
    activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    if (activePointers.size === 2 && pinchState) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      zoomLevel = Math.max(0.25, Math.min(6, +(pinchState.startZoom * (dist / pinchState.dist)).toFixed(3)));
      panX = Math.round(pinchState.startPanX + (midX - pinchState.midX));
      panY = Math.round(pinchState.startPanY + (midY - pinchState.midY));
      updateStageTransform();
      return;
    }

    if (stagePanning && activePointers.size === 1) {
      panX = Math.round(panStart.ox + (ev.clientX - panStart.x));
      panY = Math.round(panStart.oy + (ev.clientY - panStart.y));
      updateStageTransform();
    }
  });

  function endStagePointer(ev) {
    activePointers.delete(ev.pointerId);
    if (activePointers.size < 2) pinchState = null;
    if (activePointers.size === 0) {
      stagePanning = false;
      dropArea.classList.remove('panning');
    }
  }

  dropArea.addEventListener('pointerup', endStagePointer);
  dropArea.addEventListener('pointercancel', endStagePointer);

  // Text bar toggles
  boldToggleBtn.addEventListener('click', () => {
    textBold = !textBold;
    boldToggleBtn.classList.toggle('active', textBold);
    renderActive();
  });

  italicToggleBtn.addEventListener('click', () => {
    textItalic = !textItalic;
    italicToggleBtn.classList.toggle('active', textItalic);
    renderActive();
  });

  shadowToggleBtn.addEventListener('click', () => {
    textShadow = !textShadow;
    shadowToggleBtn.classList.toggle('active', textShadow);
    renderActive();
  });

  [textInput, fontFamilySelect, textAlignSelect, fontSizeInput, textColorInput].forEach(el => {
    el.addEventListener('input', () => renderActive());
    el.addEventListener('change', () => renderActive());
  });

  rescanTextBtn.addEventListener('click', () => {
    if (!getActiveDoc()) return;
    closeTextEditor();
    scanTextRegions(true);
  });

  styleSelect.addEventListener('change', () => {
    warnBar.style.display = (styleSelect.value === 'mosaic' || styleSelect.value === 'blur') ? 'block' : 'none';
    renderAll();
  });

  invertBtn.addEventListener('click', () => {
    invertMode = !invertMode;
    invertBtn.classList.toggle('active', invertMode);
    renderAll();
  });

  amountsBtn.addEventListener('click', () => {
    hideAmounts = !hideAmounts;
    amountsBtn.classList.toggle('active', hideAmounts);
  });

  function commitMovePatch() {
    const doc = getActiveDoc();
    if (activeMovePatch && doc) {
      doc.ops.push(activeMovePatch);
      doc.redoStack = [];
      activeMovePatch = null;
      draggingPatch = false;
      doc.textRegionsDirty = true;
      renderDoc(doc);
    }
  }

  function closeTextEditor() {
    pendingTextRect = null;
    textInput.value = '';
  }

  function closeCropSelection() {
    pendingCropRect = null;
    cropActions.style.display = 'none';
  }

  function removeDoc(id) {
    const idx = docs.findIndex(d => d.id === id);
    if (idx === -1) return;
    const [removed] = docs.splice(idx, 1);
    removed.cardEl.remove();

    if (activeDocId === id) {
      activeMovePatch = null;
      closeTextEditor();
      closeCropSelection();
      activeDocId = docs.length ? docs[Math.min(idx, docs.length - 1)].id : null;
    }

    if (docs.length === 0) {
      resetViewport();
      setStatus('Hazır — Boş sayfa');
    } else {
      layoutDocCards();
      renderAll();
    }
    syncToolbarAvailability();
  }

  closeBtn.addEventListener('click', () => { if (activeDocId != null) removeDoc(activeDocId); });

  function cloneCanvas(c) {
    const copy = document.createElement('canvas');
    copy.width = c.width; copy.height = c.height;
    copy.getContext('2d').drawImage(c, 0, 0);
    return copy;
  }

  function undo() {
    const doc = getActiveDoc();
    if (!doc) return;
    if (activeMovePatch) {
      activeMovePatch = null;
      draggingPatch = false;
    } else if (doc.ops.length > 0) {
      const last = doc.ops.pop();
      if (last.kind === 'cropSnapshot') {
        doc.redoStack.push({ kind: 'cropSnapshot', prevCanvas: cloneCanvas(doc.sourceCanvas), prevOps: doc.ops.slice() });
        doc.sourceCanvas = last.prevCanvas;
        doc.canvas.width = doc.sourceCanvas.width;
        doc.canvas.height = doc.sourceCanvas.height;
        doc.ops = last.prevOps;
        layoutDocCards();
        updateMeta();
      } else {
        doc.redoStack.push(last);
      }
      doc.textRegionsDirty = true;
    }
    renderDoc(doc);
  }

  function redo() {
    const doc = getActiveDoc();
    if (!doc || !doc.redoStack.length) return;
    const item = doc.redoStack.pop();
    if (item.kind === 'cropSnapshot') {
      const snap = { kind: 'cropSnapshot', prevCanvas: cloneCanvas(doc.sourceCanvas), prevOps: doc.ops.slice() };
      doc.sourceCanvas = item.prevCanvas;
      doc.canvas.width = doc.sourceCanvas.width;
      doc.canvas.height = doc.sourceCanvas.height;
      doc.ops = [snap];
      layoutDocCards();
      updateMeta();
    } else {
      doc.ops.push(item);
    }
    doc.textRegionsDirty = true;
    renderDoc(doc);
  }

  document.getElementById('undoBtn').addEventListener('click', undo);
  document.getElementById('redoBtn').addEventListener('click', redo);

  const compareBtn = document.getElementById('compareBtn');
  compareBtn.addEventListener('pointerdown', () => { peekingOriginal = true; compareBtn.classList.add('active'); renderAll(); });
  const stopPeek = () => { if (!peekingOriginal) return; peekingOriginal = false; compareBtn.classList.remove('active'); renderAll(); };
  compareBtn.addEventListener('pointerup', stopPeek);
  compareBtn.addEventListener('pointerleave', stopPeek);
  compareBtn.addEventListener('pointercancel', stopPeek);

  document.getElementById('clearBtn').addEventListener('click', () => {
    const doc = getActiveDoc();
    if (!doc) return;
    activeMovePatch = null;
    doc.ops = [];
    doc.redoStack = [];
    doc.textRegionsDirty = true;
    closeTextEditor();
    closeCropSelection();
    renderDoc(doc);
  });

  window.addEventListener('keydown', e => {
    if (document.activeElement === textInput || document.activeElement === exportNameInput) {
      if (e.key === 'Enter' && document.activeElement === textInput) { e.preventDefault(); applyTextBtn.click(); }
      else if (e.key === 'Escape') { closeTextEditor(); closeExportModal(); closeBatchModal(); renderActive(); }
      return;
    }
    if (e.code === 'Space' && !spacePressed) {
      spacePressed = true;
      dropArea.classList.add('pan-mode');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (!e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'v') setMode('pan');
      if (k === 'b') setMode('redact', 'brush');
      if (k === 'r') setMode('redact', 'rect');
      if (k === 'c') setMode('redact', 'ellipse');
      if (k === 'l') setMode('redact', 'lasso');
      if (k === 'e') setMode('erase');
      if (k === 't') setMode('text');
      if (k === 'a') setMode('annotate', 'arrow');
      if (k === 'h') setMode('annotate', 'highlight');
      if (k === 'x') setMode('layout', 'crop');
      if (k === 'm') setMode('layout', 'move');
      if (k === 'i') { invertMode = !invertMode; invertBtn.classList.toggle('active', invertMode); renderAll(); }
    }
  });

  window.addEventListener('keyup', e => {
    if (e.code === 'Space') {
      spacePressed = false;
      if (tool !== 'pan') dropArea.classList.remove('pan-mode');
    }
  });

  async function decodeBlobToCanvas(blob, maxWidth = 0) {
    let drawable = null, w = 0, h = 0;
    if (typeof createImageBitmap === 'function') {
      try { const bmp = await createImageBitmap(blob); drawable = bmp; w = bmp.width; h = bmp.height; }
      catch (_) { drawable = null; }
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

    let outW = w, outH = h;
    if (maxWidth > 0 && w > maxWidth) {
      outW = maxWidth;
      outH = Math.max(1, Math.round(h * (maxWidth / w)));
    }
    const off = document.createElement('canvas');
    off.width = outW; off.height = outH;
    off.getContext('2d').drawImage(drawable, 0, 0, outW, outH);
    if (typeof drawable.close === 'function') drawable.close();
    return off;
  }

  // =========================================================================
  // TWO-STAGE CLEAN OBJECT REMOVER & SPOTLESS TEXT BACKGROUND ERASER
  // Stage 1: Dilated-mask harmonic baseline (zero leftover fringes)
  // Stage 2: Color-gated local texture transfer (rejects nearby text/borders!)
  // =========================================================================
  function trimmedMedianRgb(samples) {
    if (!samples.length) return [24, 24, 28];
    const rs = samples.map(s => s[0]).sort((a, b) => a - b);
    const gs = samples.map(s => s[1]).sort((a, b) => a - b);
    const bs = samples.map(s => s[2]).sort((a, b) => a - b);
    const lo = Math.floor(samples.length * 0.25);
    const hi = Math.max(lo + 1, Math.ceil(samples.length * 0.75));
    let r = 0, g = 0, b = 0, n = hi - lo;
    for (let i = lo; i < hi; i++) { r += rs[i]; g += gs[i]; b += bs[i]; }
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  }

  // Spotless text background eraser: uses 4-edge trimmed median bilinear fill + feathered edge.
  // NEVER copies neighboring letters or borders into the erased word!
  function buildCleanTextBackground(cleanCanvas, x, y, w, h) {
    const pad = 4;
    const rx = Math.max(0, Math.floor(x) - pad);
    const ry = Math.max(0, Math.floor(y) - pad);
    const rr = Math.min(cleanCanvas.width, Math.ceil(x + w) + pad);
    const rb = Math.min(cleanCanvas.height, Math.ceil(y + h) + pad);
    const rw = rr - rx;
    const rh = rb - ry;
    if (rw < 4 || rh < 4) return null;

    const cctx = cleanCanvas.getContext('2d', { willReadFrequently: true });
    const sampleStrip = (sx, sy, sw, sh) => {
      const cx = Math.max(0, Math.min(cleanCanvas.width - 1, Math.floor(sx)));
      const cy = Math.max(0, Math.min(cleanCanvas.height - 1, Math.floor(sy)));
      const cw = Math.max(1, Math.min(cleanCanvas.width - cx, Math.floor(sw)));
      const ch = Math.max(1, Math.min(cleanCanvas.height - cy, Math.floor(sh)));
      const d = cctx.getImageData(cx, cy, cw, ch).data;
      const out = [];
      const step = Math.max(1, Math.floor((cw * ch) / 48));
      for (let i = 0; i < cw * ch; i += step) {
        const p = i * 4;
        out.push([d[p], d[p + 1], d[p + 2]]);
      }
      return out;
    };

    const topStrip = sampleStrip(x, y - 4, w, 3);
    const botStrip = sampleStrip(x, y + h + 1, w, 3);
    const leftStrip = sampleStrip(x - 4, y, 3, h);
    const rightStrip = sampleStrip(x + w + 1, y, 3, h);

    // Compute 4 corner trimmed medians so horizontal AND vertical gradients match seamlessly
    const halfTop = Math.max(1, Math.floor(topStrip.length / 2));
    const halfBot = Math.max(1, Math.floor(botStrip.length / 2));
    const tl = trimmedMedianRgb(topStrip.slice(0, halfTop).concat(leftStrip.slice(0, Math.max(1, Math.floor(leftStrip.length / 2)))));
    const tr = trimmedMedianRgb(topStrip.slice(halfTop).concat(rightStrip.slice(0, Math.max(1, Math.floor(rightStrip.length / 2)))));
    const bl = trimmedMedianRgb(botStrip.slice(0, halfBot).concat(leftStrip.slice(Math.floor(leftStrip.length / 2))));
    const br = trimmedMedianRgb(botStrip.slice(halfBot).concat(rightStrip.slice(Math.floor(rightStrip.length / 2))));

    // Build full ROI with bilinear surface + 2px feathered border
    const outCanvas = document.createElement('canvas');
    outCanvas.width = rw; outCanvas.height = rh;
    const octx = outCanvas.getContext('2d', { willReadFrequently: true });
    octx.drawImage(cleanCanvas, rx, ry, rw, rh, 0, 0, rw, rh);
    const imgData = octx.getImageData(0, 0, rw, rh);
    const px = imgData.data;

    // Expand inner erase region by 2px to swallow any anti-aliased edge of old letters
    const ex0 = Math.max(1, Math.floor(x - rx) - 2);
    const ey0 = Math.max(1, Math.floor(y - ry) - 2);
    const ex1 = Math.min(rw - 2, Math.ceil(x + w - rx) + 2);
    const ey1 = Math.min(rh - 2, Math.ceil(y + h - ry) + 2);
    const ew = Math.max(1, ex1 - ex0);
    const eh = Math.max(1, ey1 - ey0);

    for (let py = ey0; py <= ey1; py++) {
      const ty = (py - ey0) / eh;
      const dEdgeY = Math.min(py - ey0, ey1 - py);
      for (let pxx = ex0; pxx <= ex1; pxx++) {
        const tx = (pxx - ex0) / ew;
        const dEdgeX = Math.min(pxx - ex0, ex1 - pxx);
        const alpha = Math.min(1, Math.min(dEdgeX, dEdgeY) / 2.2);

        const r = (1 - tx) * (1 - ty) * tl[0] + tx * (1 - ty) * tr[0] + (1 - tx) * ty * bl[0] + tx * ty * br[0];
        const g = (1 - tx) * (1 - ty) * tl[1] + tx * (1 - ty) * tr[1] + (1 - tx) * ty * bl[1] + tx * ty * br[1];
        const b = (1 - tx) * (1 - ty) * tl[2] + tx * (1 - ty) * tr[2] + (1 - tx) * ty * bl[2] + tx * ty * br[2];

        const idx = (py * rw + pxx) * 4;
        px[idx] = Math.round(px[idx] * (1 - alpha) + r * alpha);
        px[idx + 1] = Math.round(px[idx + 1] * (1 - alpha) + g * alpha);
        px[idx + 2] = Math.round(px[idx + 2] * (1 - alpha) + b * alpha);
        px[idx + 3] = 255;
      }
    }

    octx.putImageData(imgData, 0, 0);
    return { x: rx, y: ry, w: rw, h: rh, patchCanvas: outCanvas };
  }

  function contentAwareInpaint(cleanCanvas, maskDrawerFn, bounds) {
    const pad = 34;
    const rx = Math.max(0, Math.floor(bounds.minX) - pad);
    const ry = Math.max(0, Math.floor(bounds.minY) - pad);
    const rr = Math.min(cleanCanvas.width, Math.ceil(bounds.maxX) + pad);
    const rb = Math.min(cleanCanvas.height, Math.ceil(bounds.maxY) + pad);
    const rw = rr - rx;
    const rh = rb - ry;
    if (rw < 12 || rh < 12) return null;

    const maxWork = 360;
    const scale = Math.min(1, maxWork / Math.max(rw, rh));
    const ww = Math.max(16, Math.round(rw * scale));
    const wh = Math.max(16, Math.round(rh * scale));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = ww; workCanvas.height = wh;
    const wctx = workCanvas.getContext('2d', { willReadFrequently: true });
    wctx.drawImage(cleanCanvas, rx, ry, rw, rh, 0, 0, ww, wh);
    const imgData = wctx.getImageData(0, 0, ww, wh);
    const data = imgData.data;

    // Rasterize mask + 4px dilation to completely swallow anti-aliased fringes of logos/text
    const mCanvas = document.createElement('canvas');
    mCanvas.width = ww; mCanvas.height = wh;
    const mctx = mCanvas.getContext('2d', { willReadFrequently: true });
    mctx.save();
    mctx.scale(scale, scale);
    mctx.translate(-rx, -ry);
    maskDrawerFn(mctx);
    mctx.restore();
    const rawMaskBytes = mctx.getImageData(0, 0, ww, wh).data;

    const total = ww * wh;
    const rawM = new Uint8Array(total);
    for (let i = 0; i < total; i++) rawM[i] = rawMaskBytes[i * 4] > 60 ? 1 : 0;

    // 3px morphological dilation in working space
    const dilR = Math.max(2, Math.round(3.5 * scale));
    const target = new Uint8Array(total);
    const origSource = new Uint8Array(total);
    let remaining = 0;

    for (let y = 0; y < wh; y++) {
      for (let x = 0; x < ww; x++) {
        const i = y * ww + x;
        const insideBorder = x >= 2 && x < ww - 2 && y >= 2 && y < wh - 2;
        let hit = false;
        if (insideBorder) {
          for (let dy = -dilR; dy <= dilR && !hit; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= wh) continue;
            const nr = ny * ww;
            for (let dx = -dilR; dx <= dilR; dx++) {
              const nx = x + dx;
              if (nx >= 0 && nx < ww && rawM[nr + nx]) { hit = true; break; }
            }
          }
        }
        if (hit) { target[i] = 1; remaining++; }
        else { origSource[i] = 1; }
      }
    }
    if (remaining === 0) return null;

    // STAGE 1: Clean harmonic background baseline (coarse-to-fine Gauss-Seidel)
    const baseR = new Float32Array(total);
    const baseG = new Float32Array(total);
    const baseB = new Float32Array(total);
    const ringSamples = [];
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      baseR[i] = data[p]; baseG[i] = data[p + 1]; baseB[i] = data[p + 2];
      if (!target[i]) {
        const y = (i / ww) | 0, x = i - y * ww;
        if (x > 1 && x < ww - 2 && y > 1 && y < wh - 2 &&
            (target[i - 1] || target[i + 1] || target[i - ww] || target[i + ww])) {
          ringSamples.push([data[p], data[p + 1], data[p + 2]]);
        }
      }
    }
    const bgMed = trimmedMedianRgb(ringSamples);
    for (let i = 0; i < total; i++) {
      if (target[i]) { baseR[i] = bgMed[0]; baseG[i] = bgMed[1]; baseB[i] = bgMed[2]; }
    }

    // Smooth harmonic solve (65 passes)
    for (let iter = 0; iter < 65; iter++) {
      for (let y = 1; y < wh - 1; y++) {
        const row = y * ww;
        for (let x = 1; x < ww - 1; x++) {
          const i = row + x;
          if (!target[i]) continue;
          baseR[i] = 0.25 * (baseR[i - 1] + baseR[i + 1] + baseR[i - ww] + baseR[i + ww]);
          baseG[i] = 0.25 * (baseG[i - 1] + baseG[i + 1] + baseG[i - ww] + baseG[i + ww]);
          baseB[i] = 0.25 * (baseB[i - 1] + baseB[i + 1] + baseB[i - ww] + baseB[i + ww]);
        }
      }
    }

    // STAGE 2: Color-gated local texture patch transfer (rejects text & contrasting borders!)
    const half = 3; // 7x7 crisp texture patches
    const donors = [];
    for (let y = half; y < wh - half; y += 2) {
      for (let x = half; x < ww - half; x += 2) {
        let valid = true, mR = 0, mG = 0, mB = 0, cnt = 0;
        let minL = 255, maxL = 0;
        for (let dy = -half; dy <= half && valid; dy += 2) {
          const nr = (y + dy) * ww;
          for (let dx = -half; dx <= half; dx += 2) {
            const ni = nr + x + dx;
            if (!origSource[ni]) { valid = false; break; }
            const p = ni * 4;
            mR += data[p]; mG += data[p + 1]; mB += data[p + 2]; cnt++;
            const lum = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
            if (lum < minL) minL = lum;
            if (lum > maxL) maxL = lum;
          }
        }
        // Reject high-contrast donor patches (text letters, sharp frames/icons)
        if (valid && (maxL - minL) < 55) {
          donors.push({ x, y, r: mR / cnt, g: mG / cnt, b: mB / cnt });
        }
      }
    }

    // Smooth overlapping texture synthesis with tent-weighted accumulation (zero block seams)
    const accR = new Float32Array(total);
    const accG = new Float32Array(total);
    const accB = new Float32Array(total);
    const accW = new Float32Array(total);

    if (donors.length >= 6) {
      const step = Math.max(2, half - 1);
      for (let py = half; py < wh - half; py += step) {
        for (let px = half; px < ww - half; px += step) {
          const ci = py * ww + px;
          if (!target[ci]) continue;

          const tr = baseR[ci], tg = baseG[ci], tb = baseB[ci];
          let bestD = null, bestCost = Infinity;
          for (let d = 0; d < donors.length; d++) {
            const dn = donors[d];
            const cDiff = Math.abs(dn.r - tr) + Math.abs(dn.g - tg) + Math.abs(dn.b - tb);
            if (cDiff > 52) continue;
            const dist = Math.hypot(dn.x - px, dn.y - py);
            const cost = cDiff * 2.1 + dist * 0.35;
            if (cost < bestCost) { bestCost = cost; bestD = dn; }
          }

          if (bestD) {
            for (let dy = -half; dy <= half; dy++) {
              const ty = py + dy, sy = bestD.y + dy;
              if (ty < 1 || ty >= wh - 1) continue;
              const wy = (half + 1 - Math.abs(dy));
              for (let dx = -half; dx <= half; dx++) {
                const tx = px + dx, sx = bestD.x + dx;
                if (tx < 1 || tx >= ww - 1) continue;
                const ti = ty * ww + tx;
                if (!target[ti]) continue;
                const w = wy * (half + 1 - Math.abs(dx));
                const si = (sy * ww + sx) * 4;
                accR[ti] += (baseR[ti] + (data[si] - bestD.r) * 0.88) * w;
                accG[ti] += (baseG[ti] + (data[si + 1] - bestD.g) * 0.88) * w;
                accB[ti] += (baseB[ti] + (data[si + 2] - bestD.b) * 0.88) * w;
                accW[ti] += w;
              }
            }
          }
        }
      }
    }

    for (let i = 0; i < total; i++) {
      if (!target[i]) continue;
      const p = i * 4;
      const r = accW[i] > 0 ? accR[i] / accW[i] : baseR[i];
      const g = accW[i] > 0 ? accG[i] / accW[i] : baseG[i];
      const b = accW[i] > 0 ? accB[i] / accW[i] : baseB[i];
      data[p] = Math.max(0, Math.min(255, Math.round(r)));
      data[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[p + 3] = 255;
    }
    wctx.putImageData(imgData, 0, 0);

    // Build feathered alpha mask directly from the DILATED solver target so 0% edge halo remains!
    const maskWork = document.createElement('canvas');
    maskWork.width = ww; maskWork.height = wh;
    const mwCtx = maskWork.getContext('2d');
    const mwImg = mwCtx.createImageData(ww, wh);
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      mwImg.data[p] = 255;
      mwImg.data[p + 1] = 255;
      mwImg.data[p + 2] = 255;
      mwImg.data[p + 3] = target[i] ? 255 : 0;
    }
    mwCtx.putImageData(mwImg, 0, 0);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = rw; outCanvas.height = rh;
    const octx = outCanvas.getContext('2d');
    octx.drawImage(cleanCanvas, rx, ry, rw, rh, 0, 0, rw, rh);

    const featheredPatch = document.createElement('canvas');
    featheredPatch.width = rw; featheredPatch.height = rh;
    const fctx = featheredPatch.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(workCanvas, 0, 0, ww, wh, 0, 0, rw, rh);

    const alphaMask = document.createElement('canvas');
    alphaMask.width = rw; alphaMask.height = rh;
    const actx = alphaMask.getContext('2d');
    actx.filter = 'blur(2.5px)';
    actx.drawImage(maskWork, 0, 0, ww, wh, 0, 0, rw, rh);
    actx.filter = 'none';

    fctx.globalCompositeOperation = 'destination-in';
    fctx.drawImage(alphaMask, 0, 0);
    octx.drawImage(featheredPatch, 0, 0);

    return { x: rx, y: ry, w: rw, h: rh, patchCanvas: outCanvas };
  }

  function inpaintPolygonRegion(cleanCanvas, points) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
    }
    return contentAwareInpaint(cleanCanvas, mctx => {
      mctx.fillStyle = '#ffffff';
      mctx.strokeStyle = '#ffffff';
      mctx.lineWidth = 8;
      mctx.lineJoin = 'round';
      mctx.beginPath();
      mctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) mctx.lineTo(points[i].x, points[i].y);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();
    }, { minX, minY, maxX, maxY });
  }

  function inpaintBrushStroke(cleanCanvas, points, size) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
    }
    const r = size / 2;
    return contentAwareInpaint(cleanCanvas, mctx => {
      mctx.strokeStyle = '#ffffff';
      mctx.fillStyle = '#ffffff';
      mctx.lineWidth = size;
      mctx.lineCap = 'round';
      mctx.lineJoin = 'round';
      if (points.length === 1) {
        mctx.beginPath(); mctx.arc(points[0].x, points[0].y, r, 0, Math.PI * 2); mctx.fill();
      } else {
        mctx.beginPath(); mctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) mctx.lineTo(points[i].x, points[i].y);
        mctx.stroke();
      }
    }, { minX: minX - r, minY: minY - r, maxX: maxX + r, maxY: maxY + r });
  }

  function inpaintRectRegion(cleanCanvas, x, y, w, h) {
    return contentAwareInpaint(cleanCanvas, mctx => {
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    }, { minX: x, minY: y, maxX: x + w, maxY: y + h });
  }

  // =========================================================================
  // CANVAS POINTER HANDLERS (PER DOCUMENT)
  // =========================================================================
  function attachCanvasPointerHandlers(doc) {
    const c = doc.canvas;

    function getPos(ev) {
      const rect = c.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) * (c.width / rect.width),
        y: (ev.clientY - rect.top) * (c.height / rect.height)
      };
    }

    c.addEventListener('pointerdown', ev => {
      if (isPanActive(ev) || activePointers.size >= 1) return;
      if (activeDocId !== doc.id) setActiveDoc(doc.id);

      try { c.setPointerCapture(ev.pointerId); } catch (_) {}
      const p = getPos(ev);
      pointerStart = p;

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
      drawingDoc = doc;
      const scale = Math.max(1, Math.min(c.width, c.height) / 900);
      const rSize = Math.round(strokeSize * scale);
      const eSize = Math.round(eraseSize * scale);
      const aSize = Math.round(annotateSize * scale);

      if (tool === 'brush') currentOp = { kind: 'redact', type: 'brush', size: rSize, points: [p] };
      else if (tool === 'erase') currentOp = { kind: 'eraseSelect', points: [p] };
      else if (tool === 'eraseBrush') currentOp = { kind: 'eraseBrushSelect', size: eSize, points: [p] };
      else if (tool === 'eraseRect') currentOp = { kind: 'eraseRectSelect', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      else if (tool === 'lasso') currentOp = { kind: 'redact', type: 'lasso', points: [p] };
      else if (tool === 'ellipse') currentOp = { kind: 'redact', type: 'ellipse', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      else if (tool === 'rect') currentOp = { kind: 'redact', type: 'rect', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      else if (tool === 'arrow') currentOp = { kind: 'annotate', type: 'arrow', color: drawColor, size: Math.max(4, Math.round(aSize * 0.28)), x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      else if (tool === 'highlight') currentOp = { kind: 'annotate', type: 'highlight', color: drawColor, size: aSize, points: [p] };
      else if (tool === 'move' || tool === 'text' || tool === 'crop') {
        currentOp = { kind: 'select', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      }
      renderDoc(doc);
    });

    c.addEventListener('pointermove', ev => {
      if (pinchState || stagePanning) return;
      const p = getPos(ev);

      if (draggingPatch && activeMovePatch && activeDocId === doc.id) {
        activeMovePatch.dx = Math.round(p.x - dragOffset.x);
        activeMovePatch.dy = Math.round(p.y - dragOffset.y);
        renderDoc(doc);
        return;
      }

      if (!drawing || drawingDoc !== doc || !currentOp) return;
      if (currentOp.points) currentOp.points.push(p);
      else { currentOp.x1 = p.x; currentOp.y1 = p.y; }
      renderDoc(doc);
    });

    function finishDocPointer() {
      if (draggingPatch && activeDocId === doc.id) {
        draggingPatch = false;
        setStatus('Parça taşındı — sabitlemek için dışına dokunun');
        return;
      }
      if (!drawing || drawingDoc !== doc || !currentOp) return;
      drawing = false;
      drawingDoc = null;

      if (currentOp.kind === 'eraseRectSelect') {
        const op = currentOp; currentOp = null;
        const rx = Math.round(Math.min(op.x0, op.x1)), ry = Math.round(Math.min(op.y0, op.y1));
        const rw = Math.round(Math.abs(op.x1 - op.x0)), rh = Math.round(Math.abs(op.y1 - op.y0));
        if (rw >= 6 && rh >= 6) {
          setStatus('Nesne temizleniyor...');
          const clean = renderCleanCanvasForDoc(doc);
          const patch = inpaintRectRegion(clean, rx, ry, rw, rh);
          if (patch) {
            doc.ops.push({ kind: 'inpaint', x: patch.x, y: patch.y, w: patch.w, h: patch.h, patchCanvas: patch.patchCanvas });
            doc.redoStack = []; doc.textRegionsDirty = true;
            setStatus('Seçili alan iz bırakmadan temizlendi');
          }
        }
        renderDoc(doc);
        return;
      }

      if (currentOp.kind === 'eraseSelect' || currentOp.kind === 'eraseBrushSelect') {
        const op = currentOp;
        currentOp = null;
        if (op.points.length >= 2) {
          setStatus('Doku sentezi ile nesne temizleniyor...');
          const clean = renderCleanCanvasForDoc(doc);
          const patch = op.kind === 'eraseSelect'
            ? inpaintPolygonRegion(clean, op.points)
            : inpaintBrushStroke(clean, op.points, op.size);
          if (patch) {
            doc.ops.push({ kind: 'inpaint', x: patch.x, y: patch.y, w: patch.w, h: patch.h, patchCanvas: patch.patchCanvas });
            doc.redoStack = [];
            doc.textRegionsDirty = true;
            setStatus('Logo / nesne doku senteziyle temizlendi');
          }
        }
        renderDoc(doc);
        return;
      }

      if (currentOp.kind === 'redact' || currentOp.kind === 'annotate') {
        if (currentOp.type === 'arrow') {
          if (Math.hypot(currentOp.x1 - currentOp.x0, currentOp.y1 - currentOp.y0) < 8) {
            currentOp = null; renderDoc(doc); return;
          }
        }
        doc.ops.push(currentOp);
        doc.redoStack = [];
        currentOp = null;
        doc.textRegionsDirty = true;
        renderDoc(doc);
      } else if (currentOp.kind === 'eraseRectSelect') {
        c.strokeStyle = '#10b981'; c.fillStyle = 'rgba(16, 185, 129, 0.22)'; c.setLineDash([6, 4]);
        const rx = Math.min(currentOp.x0, currentOp.x1), ry = Math.min(currentOp.y0, currentOp.y1);
        const rw = Math.abs(currentOp.x1 - currentOp.x0), rh = Math.abs(currentOp.y1 - currentOp.y0);
        c.fillRect(rx, ry, rw, rh); c.strokeRect(rx, ry, rw, rh);
      } else if (currentOp.kind === 'select') {
        const x = Math.round(Math.min(currentOp.x0, currentOp.x1));
        const y = Math.round(Math.min(currentOp.y0, currentOp.y1));
        const w = Math.round(Math.abs(currentOp.x1 - currentOp.x0));
        const h = Math.round(Math.abs(currentOp.y1 - currentOp.y0));
        const tapPoint = pointerStart || { x, y };
        currentOp = null;

        if (tool === 'text' && w < 10 && h < 10) {
          const hit = findHitTextRegion(doc, tapPoint);
          if (hit) {
            openTextEditorForBox(doc, hit.x, hit.y, hit.width, hit.height, hit.text);
            return;
          }
          renderDoc(doc);
          return;
        }

        if (w < 6 || h < 6) { renderDoc(doc); return; }

        if (tool === 'move') {
          const clean = renderCleanCanvasForDoc(doc);
          const patchCanvas = document.createElement('canvas');
          patchCanvas.width = w; patchCanvas.height = h;
          patchCanvas.getContext('2d').drawImage(clean, x, y, w, h, 0, 0, w, h);
          const bgPatch = inpaintRectRegion(clean, x, y, w, h);
          const bg = sampleTopBottomBg(clean, x, y, w, h);
          activeMovePatch = {
            kind: 'move',
            sx: x, sy: y, w, h,
            dx: x, dy: y,
            bgPatch,
            bgTop: `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`,
            bgBot: `rgb(${bg.bottom[0]}, ${bg.bottom[1]}, ${bg.bottom[2]})`,
            patchCanvas
          };
          setStatus('Parça kesildi! Üzerinden tutup istediğiniz yere sürükleyin');
          renderDoc(doc);
        } else if (tool === 'text') {
          openTextEditorForBox(doc, x, y, w, h, '');
        } else if (tool === 'crop') {
          const cx = Math.max(0, x), cy = Math.max(0, y);
          const cw = Math.min(doc.canvas.width - cx, w);
          const ch = Math.min(doc.canvas.height - cy, h);
          if (cw < 6 || ch < 6) { renderDoc(doc); return; }
          pendingCropRect = { x: cx, y: cy, w: cw, h: ch };
          cropInfo.textContent = `${cw} × ${ch} px`;
          cropActions.style.display = 'inline-flex';
          setStatus(`Alan seçildi (${cw}×${ch}) — ayrı kaydedin, paylaşın veya kırpın`);
          renderDoc(doc);
        }
      }
    }

    c.addEventListener('pointerup', finishDocPointer);
    c.addEventListener('pointercancel', finishDocPointer);
  }

  async function addImageFromBlob(blob, label) {
    setStatus('Görsel yükleniyor...');
    try {
      const mime = normalizeExportMime(blob.type);
      const rawName = (label || 'veilshot').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
      const baseName = rawName || 'veilshot';
      const off = await decodeBlobToCanvas(blob, 0);

      const id = nextDocId++;
      const cardEl = document.createElement('div');
      cardEl.className = 'doc-card';

      const headEl = document.createElement('div');
      headEl.className = 'doc-card-head';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'doc-card-title';
      titleSpan.textContent = label || `Görsel ${id}`;
      const closeCardBtn = document.createElement('button');
      closeCardBtn.className = 'doc-card-close';
      closeCardBtn.textContent = '✕';
      closeCardBtn.title = 'Bu görseli kapat';
      closeCardBtn.addEventListener('click', e => { e.stopPropagation(); removeDoc(id); });
      headEl.appendChild(titleSpan);
      headEl.appendChild(closeCardBtn);

      const c = document.createElement('canvas');
      c.width = off.width; c.height = off.height;

      cardEl.appendChild(headEl);
      cardEl.appendChild(c);
      canvasStage.appendChild(cardEl);

      const doc = {
        id,
        label: label || `Görsel ${id}`,
        baseName,
        mime,
        sourceCanvas: off,
        canvas: c,
        ctx: c.getContext('2d', { willReadFrequently: true }),
        cardEl,
        headEl,
        ops: [],
        redoStack: [],
        detectedTextRegions: [],
        textRegionsDirty: true
      };

      cardEl.addEventListener('pointerdown', () => {
        if (activeDocId !== doc.id) setActiveDoc(doc.id);
      });

      attachCanvasPointerHandlers(doc);
      docs.push(doc);
      activeDocId = doc.id;

      if (docs.length === 1) resetViewport();
      layoutDocCards();
      syncToolbarAvailability();
      renderAll();

      setStatus(docs.length > 1
        ? `${docs.length} görsel yan yana açık — hangisine dokunursanız onunla çalışabilirsiniz`
        : `${doc.label} yüklendi (${off.width}×${off.height})`);

      if (tool === 'text') scanTextRegions(true);
    } catch (err) {
      setStatus(`Yükleme hatası: ${err.message || err}`);
    }
  }

  async function loadImageFromDataUrl(dataUrl, label) {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await addImageFromBlob(blob, label);
    } catch (err) {
      setStatus(`Paylaşılan görsel açılamadı: ${err.message || err}`);
    }
  }

  window.addEventListener('veilshot-shared-image', e => {
    if (e.detail) loadImageFromDataUrl(e.detail, 'Paylaşılan ekran görüntüsü');
  });
  if (window.__VEILSHOT_SHARED_IMAGE__) {
    const shared = window.__VEILSHOT_SHARED_IMAGE__;
    window.__VEILSHOT_SHARED_IMAGE__ = null;
    loadImageFromDataUrl(shared, 'Paylaşılan ekran görüntüsü');
  }

  fileInput.addEventListener('change', async e => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    for (const f of files) await addImageFromBlob(f, f.name);
    fileInput.value = '';
  });

  window.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) { addImageFromBlob(blob, 'pano_goruntusu'); return; }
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
          await addImageFromBlob(blob, 'pano_goruntusu');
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
  dropArea.addEventListener('drop', async e => {
    e.preventDefault();
    dropArea.classList.remove('dragover');
    const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    for (const f of files) {
      if (f.type.startsWith('image/')) await addImageFromBlob(f, f.name);
    }
  });

  // =========================================================================
  // ANDROID OFFLINE ML KIT OCR & SENSITIVE DATA VALIDATORS
  // =========================================================================
  function runAndroidMlKitOcr(cleanCanvas) {
    const bridge = androidBridge();
    if (!bridge || typeof bridge.recognizeText !== 'function') return null;

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(cleanCanvas.width, cleanCanvas.height));
    let sendCanvas = cleanCanvas;
    if (scale < 1) {
      sendCanvas = document.createElement('canvas');
      sendCanvas.width = Math.max(16, Math.round(cleanCanvas.width * scale));
      sendCanvas.height = Math.max(16, Math.round(cleanCanvas.height * scale));
      sendCanvas.getContext('2d').drawImage(cleanCanvas, 0, 0, sendCanvas.width, sendCanvas.height);
    }

    const b64 = sendCanvas.toDataURL('image/jpeg', 0.88).split(',')[1] || '';
    const raw = bridge.recognizeText(b64);
    const parsed = JSON.parse(raw || '{}');
    const lines = Array.isArray(parsed) ? parsed : (parsed.ok ? (parsed.lines || []) : null);
    if (!lines) return { ok: false, error: parsed.error || 'ML Kit OCR hatası', lines: [] };

    const inv = 1 / scale;
    const scaled = lines.map(l => ({
      x: Math.round(l.x * inv),
      y: Math.round(l.y * inv),
      width: Math.round(l.width * inv),
      height: Math.round(l.height * inv),
      text: l.text || '',
      words: Array.isArray(l.words) ? l.words.map(w => ({
        x: Math.round(w.x * inv),
        y: Math.round(w.y * inv),
        width: Math.round(w.width * inv),
        height: Math.round(w.height * inv),
        text: w.text || ''
      })) : []
    }));
    return { ok: true, lines: scaled };
  }

  function isValidIban(raw) {
    const clean = raw.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) return false;
    const rearranged = clean.slice(4) + clean.slice(0, 4);
    let mod = 0;
    for (const ch of rearranged) {
      const code = ch.charCodeAt(0);
      const val = code >= 65 && code <= 90 ? String(code - 55) : ch;
      for (const d of val) mod = (mod * 10 + (d.charCodeAt(0) - 48)) % 97;
    }
    return mod === 1;
  }

  function isValidLuhn(raw) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0, alt = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let n = digits.charCodeAt(i) - 48;
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
      alt = !alt;
    }
    return sum % 10 === 0;
  }

  function isValidTckn(raw) {
    if (!/^[1-9]\d{10}$/.test(raw)) return false;
    const d = Array.from(raw, c => c.charCodeAt(0) - 48);
    const odd = d[0] + d[2] + d[4] + d[6] + d[8];
    const even = d[1] + d[3] + d[5] + d[7];
    const d10 = ((odd * 7 - even) % 10 + 10) % 10;
    const d11 = (odd + even + d[9]) % 10;
    return d[9] === d10 && d[10] === d11;
  }

  function findSensitiveBoxesInOcrLines(lines, includeAmounts) {
    const boxes = [];
    const patterns = [
      { re: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/gi, check: isValidIban },
      { re: /\b(?:\d[ -]?){13,19}\b/g, check: isValidLuhn },
      { re: /\b[1-9]\d{10}\b/g, check: isValidTckn },
      { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, check: () => true },
      { re: /(?:\+?90|0)?\s?\(?5\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g, check: () => true },
      { re: /\b(?:sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|Bearer\s+[A-Za-z0-9._-]{16,})\b/g, check: () => true }
    ];
    if (includeAmounts) {
      patterns.push({ re: /(?:[₺$€£]\s?\d[\d.,]*|\d[\d.,]*\s?(?:TL|TRY|USD|EUR|GBP|₺|\$|€|£))\b/gi, check: () => true });
    }

    for (const line of lines) {
      const text = line.text || '';
      if (!text) continue;
      for (const { re, check } of patterns) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text)) !== null) {
          if (!check(m[0])) continue;
          const matchStart = m.index, matchEnd = m.index + m[0].length;
          if (Array.isArray(line.words) && line.words.length > 0) {
            let cursor = 0, minX = Infinity, minY = Infinity, maxR = 0, maxB = 0;
            for (const w of line.words) {
              const idx = text.indexOf(w.text, cursor);
              if (idx === -1) continue;
              const wStart = idx, wEnd = idx + w.text.length;
              cursor = wEnd;
              if (wEnd > matchStart && wStart < matchEnd) {
                minX = Math.min(minX, w.x); minY = Math.min(minY, w.y);
                maxR = Math.max(maxR, w.x + w.width); maxB = Math.max(maxB, w.y + w.height);
              }
            }
            if (minX !== Infinity) {
              boxes.push({ x: Math.max(0, minX - 6), y: Math.max(0, minY - 5), width: maxR - minX + 12, height: maxB - minY + 10 });
              continue;
            }
          }
          boxes.push({ x: Math.max(0, line.x - 6), y: Math.max(0, line.y - 5), width: line.width + 12, height: line.height + 10 });
        }
      }
    }
    return boxes;
  }

  autoScanBtn.addEventListener('click', async () => {
    const doc = getActiveDoc();
    if (!doc) return;
    setStatus('Çevrimdışı OCR ile hassas veriler taranıyor...');
    const clean = renderCleanCanvasForDoc(doc);

    if (androidBridge()) {
      const res = runAndroidMlKitOcr(clean);
      if (res && res.ok) {
        const found = findSensitiveBoxesInOcrLines(res.lines, hideAmounts);
        found.forEach(b => {
          doc.ops.push({ kind: 'redact', type: 'rect', x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height });
        });
        doc.redoStack = [];
        doc.textRegionsDirty = true;
        renderDoc(doc);
        setStatus(found.length
          ? `ML Kit OCR: ${found.length} hassas alan otomatik kapatıldı`
          : `ML Kit OCR: ${res.lines.length} satır okundu, hassas veri bulunamadı`);
        return;
      }
      setStatus(`Android OCR uyarısı: ${(res && res.error) || 'Metin okunamadı'}`);
      return;
    }

    if (isTauri) {
      try {
        const b64 = clean.toDataURL('image/png').split(',')[1] || '';
        const found = await window.__TAURI_INTERNALS__.invoke('auto_scan_image', {
          imageBase64: b64, profile: 'developer', hideAmounts
        });
        found.forEach(b => {
          doc.ops.push({ kind: 'redact', type: 'rect', x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height });
        });
        doc.redoStack = [];
        doc.textRegionsDirty = true;
        renderDoc(doc);
        setStatus(`OCR tamamlandı: ${found.length} hassas alan kapatıldı`);
      } catch (_) {
        setStatus('OCR: Masaüstünde Tesseract kurulu değil — manuel araçlarla düzenleyebilirsiniz');
      }
    }
  });

  // =========================================================================
  // TEXT REGION SCANNING & HIGH-PRECISION STYLE MATCHING
  // =========================================================================
  function renderCleanCanvasForDoc(doc) {
    const clean = document.createElement('canvas');
    clean.width = doc.canvas.width; clean.height = doc.canvas.height;
    const prevTool = tool, prevPT = pendingTextRect, prevPC = pendingCropRect, prevCO = currentOp, prevAM = activeMovePatch;
    tool = 'lasso'; pendingTextRect = null; pendingCropRect = null; currentOp = null; activeMovePatch = null;
    renderDoc(doc);
    clean.getContext('2d').drawImage(doc.canvas, 0, 0);
    tool = prevTool; pendingTextRect = prevPT; pendingCropRect = prevPC; currentOp = prevCO; activeMovePatch = prevAM;
    renderDoc(doc);
    return clean;
  }

  function detectTextRegionsLocal(srcCanvas) {
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(srcCanvas.width, srcCanvas.height));
    const sw = Math.max(32, Math.round(srcCanvas.width * scale));
    const sh = Math.max(32, Math.round(srcCanvas.height * scale));
    const tmp = document.createElement('canvas');
    tmp.width = sw; tmp.height = sh;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(srcCanvas, 0, 0, sw, sh);
    const { data } = tctx.getImageData(0, 0, sw, sh);

    const gray = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      const p = i * 4;
      gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
    }

    const grad = new Uint8Array(sw * sh);
    let sum = 0, sumSq = 0;
    for (let y = 1; y < sh - 1; y++) {
      const row = y * sw;
      for (let x = 1; x < sw - 1; x++) {
        const idx = row + x;
        const val = Math.min(255, (Math.abs(gray[idx + 1] - gray[idx - 1]) * 3 + Math.abs(gray[idx + sw] - gray[idx - sw])) >> 1);
        grad[idx] = val; sum += val; sumSq += val * val;
      }
    }

    const total = sw * sh;
    const mean = sum / total;
    const std = Math.sqrt(Math.max(0, sumSq / total - mean * mean));
    const thresh = Math.max(28, Math.min(95, mean + std * 1.35));

    const bin = new Uint8Array(total);
    for (let i = 0; i < total; i++) bin[i] = grad[i] >= thresh ? 1 : 0;

    const dilX = Math.max(4, Math.round(sw * 0.011));
    const dilY = Math.max(1, Math.round(sh * 0.0025));
    const hDil = new Uint8Array(total);
    for (let y = 0; y < sh; y++) {
      const row = y * sw;
      let run = 0;
      for (let x = 0; x < sw; x++) { if (bin[row + x]) run = dilX; if (run > 0) { hDil[row + x] = 1; run--; } }
      run = 0;
      for (let x = sw - 1; x >= 0; x--) { if (bin[row + x]) run = dilX; if (run > 0) { hDil[row + x] = 1; run--; } }
    }
    const mask = new Uint8Array(total);
    for (let x = 0; x < sw; x++) {
      let run = 0;
      for (let y = 0; y < sh; y++) { const idx = y * sw + x; if (hDil[idx]) run = dilY + 1; if (run > 0) { mask[idx] = 1; run--; } }
      run = 0;
      for (let y = sh - 1; y >= 0; y--) { const idx = y * sw + x; if (hDil[idx]) run = dilY + 1; if (run > 0) { mask[idx] = 1; run--; } }
    }

    const visited = new Uint8Array(total), queue = new Int32Array(total), rawBoxes = [];
    const maxBoxH = Math.round(sh * 0.14);
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const start = y * sw + x;
        if (!mask[start] || visited[start]) continue;
        let head = 0, tail = 0;
        queue[tail++] = start; visited[start] = 1;
        let minX = x, maxX = x, minY = y, maxY = y, edgeCount = 0;
        while (head < tail) {
          const cur = queue[head++];
          const cy = (cur / sw) | 0, cx = cur - cy * sw;
          if (bin[cur]) edgeCount++;
          if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
          if (cx + 1 < sw && mask[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[tail++] = cur + 1; }
          if (cx - 1 >= 0 && mask[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[tail++] = cur - 1; }
          if (cy + 1 < sh && mask[cur + sw] && !visited[cur + sw]) { visited[cur + sw] = 1; queue[tail++] = cur + sw; }
          if (cy - 1 >= 0 && mask[cur - sw] && !visited[cur - sw]) { visited[cur - sw] = 1; queue[tail++] = cur - sw; }
        }
        const bw = maxX - minX + 1, bh = maxY - minY + 1;
        if (bh < 7 || bh > maxBoxH || bw < 12) continue;
        if (bw > sw * 0.94 && bh > sh * 0.12) continue;
        const edgeRatio = edgeCount / (bw * bh);
        if (edgeRatio < 0.07 || edgeRatio > 0.78) continue;
        rawBoxes.push({ x: minX, y: minY, w: bw, h: bh });
      }
    }

    const padX = Math.max(4, Math.round(4 / scale)), padY = Math.max(3, Math.round(3 / scale));
    return rawBoxes.slice(0, 120).map(b => {
      const x = Math.max(0, Math.round(b.x / scale) - padX);
      const y = Math.max(0, Math.round(b.y / scale) - padY);
      return {
        x, y,
        width: Math.min(srcCanvas.width - x, Math.round(b.w / scale) + padX * 2),
        height: Math.min(srcCanvas.height - y, Math.round(b.h / scale) + padY * 2),
        text: ''
      };
    });
  }

  async function scanTextRegions(force) {
    const doc = getActiveDoc();
    if (!doc) return;
    if (!force && !doc.textRegionsDirty && doc.detectedTextRegions.length > 0) {
      setStatus(`Metin Düzenle: ${doc.detectedTextRegions.length} yazı vurgulandı — dokunup değiştirin`);
      renderDoc(doc);
      return;
    }

    setStatus('Görseldeki yazılar taranıyor...');
    const clean = renderCleanCanvasForDoc(doc);

    if (androidBridge()) {
      const res = runAndroidMlKitOcr(clean);
      if (res && res.ok && res.lines.length > 0) {
        doc.detectedTextRegions = res.lines.map(r => ({
          x: Math.max(0, r.x - 4),
          y: Math.max(0, r.y - 3),
          width: Math.min(doc.canvas.width - Math.max(0, r.x - 4), r.width + 8),
          height: Math.min(doc.canvas.height - Math.max(0, r.y - 3), r.height + 6),
          text: r.text || ''
        }));
        doc.textRegionsDirty = false;
        setStatus(`ML Kit OCR: ${doc.detectedTextRegions.length} yazı okundu — üstüne dokunup düzenleyin`);
        renderDoc(doc);
        return;
      }
    }

    if (isTauri && !androidBridge()) {
      try {
        const b64 = clean.toDataURL('image/png').split(',')[1] || '';
        const ocrRegions = await window.__TAURI_INTERNALS__.invoke('detect_text_regions', { imageBase64: b64 });
        if (Array.isArray(ocrRegions) && ocrRegions.length > 0) {
          doc.detectedTextRegions = ocrRegions.map(r => ({
            x: Math.max(0, r.x - 4), y: Math.max(0, r.y - 3),
            width: Math.min(doc.canvas.width - Math.max(0, r.x - 4), r.width + 8),
            height: Math.min(doc.canvas.height - Math.max(0, r.y - 3), r.height + 6),
            text: r.text || ''
          }));
          doc.textRegionsDirty = false;
          setStatus(`OCR: ${doc.detectedTextRegions.length} yazı okundu — üstüne tıklayıp düzenleyin`);
          renderDoc(doc);
          return;
        }
      } catch (_) {}
    }

    doc.detectedTextRegions = detectTextRegionsLocal(clean);
    doc.textRegionsDirty = false;
    setStatus(doc.detectedTextRegions.length > 0
      ? `${doc.detectedTextRegions.length} yazı alanı vurgulandı — üstüne dokunup değiştirin`
      : 'Metin Düzenle: Değiştirmek istediğiniz yazının üstünü çizin');
    renderDoc(doc);
  }

  function findHitTextRegion(doc, p) {
    let best = null, bestArea = Infinity;
    for (const r of doc.detectedTextRegions) {
      if (p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height) {
        const area = r.width * r.height;
        if (area < bestArea) { best = r; bestArea = area; }
      }
    }
    return best;
  }

  function sampleTopBottomBg(c, x, y, w, h) {
    const cctx = c.getContext('2d', { willReadFrequently: true });
    const sx = Math.max(0, Math.min(c.width - 1, Math.floor(x)));
    const ex = Math.max(0, Math.min(c.width - 1, Math.floor(x + w)));
    const ty = Math.max(0, Math.min(c.height - 1, Math.floor(y) - 2));
    const by = Math.max(0, Math.min(c.height - 1, Math.floor(y + h) + 2));

    function avgRow(rowY) {
      let r = 0, g = 0, b = 0, n = 0;
      const step = Math.max(1, Math.floor((ex - sx) / 10));
      for (let px = sx; px <= ex; px += step) {
        const d = cctx.getImageData(px, rowY, 1, 1).data;
        r += d[0]; g += d[1]; b += d[2]; n++;
      }
      return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [20, 20, 22];
    }
    return { top: avgRow(ty), bottom: avgRow(by) };
  }

  function analyzeTextStyle(c, x, y, w, h) {
    const bg = sampleTopBottomBg(c, x, y, w, h);
    const bgAvg = [
      Math.round((bg.top[0] + bg.bottom[0]) / 2),
      Math.round((bg.top[1] + bg.bottom[1]) / 2),
      Math.round((bg.top[2] + bg.bottom[2]) / 2)
    ];
    const bgLuma = 0.299 * bgAvg[0] + 0.587 * bgAvg[1] + 0.114 * bgAvg[2];

    const cctx = c.getContext('2d', { willReadFrequently: true });
    const sx = Math.max(0, Math.min(c.width - 1, Math.floor(x)));
    const sy = Math.max(0, Math.min(c.height - 1, Math.floor(y)));
    const sw = Math.max(1, Math.min(c.width - sx, Math.floor(w)));
    const sh = Math.max(1, Math.min(c.height - sy, Math.floor(h)));
    const data = cctx.getImageData(sx, sy, sw, sh).data;

    // Separate pixels by distance from background; detect core ink vs drop shadow
    const candidates = [];
    const dists = new Float32Array(sw * sh);
    let maxDist = 0;
    let darkFringeCount = 0;
    let brightCoreCount = 0;

    for (let i = 0; i < sw * sh; i++) {
      const idx = i * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      const d = Math.abs(r - bgAvg[0]) + Math.abs(g - bgAvg[1]) + Math.abs(b - bgAvg[2]);
      dists[i] = d;
      if (d > maxDist) maxDist = d;
      if (d > 48) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        candidates.push({ d, r, g, b, luma });
        if (luma < bgLuma - 45) darkFringeCount++;
        if (luma > bgLuma + 45) brightCoreCount++;
      }
    }

    // If bright text has a dark drop-shadow around it, pick the BRIGHT cluster as core ink and enable shadow!
    let hasShadow = false;
    let fgColor;
    if (candidates.length < 6 || maxDist < 42) {
      fgColor = bgLuma > 135 ? '#111113' : '#f4f4f5';
    } else {
      let corePool = candidates;
      if (brightCoreCount > 12 && darkFringeCount > 12) {
        hasShadow = true;
        // Pick bright core pixels (e.g. white or gold poster text with dark drop shadow)
        corePool = candidates.filter(p => p.luma > bgLuma + 35);
        if (corePool.length < 6) corePool = candidates;
      }
      corePool.sort((a, b) => b.d - a.d);
      const top = corePool.slice(0, Math.max(6, Math.floor(corePool.length * 0.28)));
      let r = 0, g = 0, b = 0;
      for (const p of top) { r += p.r; g += p.g; b += p.b; }
      fgColor = rgbToHex(r / top.length, g / top.length, b / top.length);
    }

    const inkThresh = Math.max(45, maxDist * 0.44);
    let minInkY = sh, maxInkY = 0;
    const runLengths = [];
    let inkCount = 0;

    for (let py = 0; py < sh; py++) {
      let curRun = 0;
      const rowOff = py * sw;
      for (let px = 0; px < sw; px++) {
        if (dists[rowOff + px] >= inkThresh) {
          inkCount++;
          if (py < minInkY) minInkY = py;
          if (py > maxInkY) maxInkY = py;
          curRun++;
        } else if (curRun > 0) {
          runLengths.push(curRun);
          curRun = 0;
        }
      }
      if (curRun > 0) runLengths.push(curRun);
    }

    const glyphH = maxInkY > minInkY ? (maxInkY - minInkY + 1) : Math.round(sh * 0.68);
    const fontSize = Math.max(10, Math.min(200, Math.round(glyphH * 1.15)));

    let isBold = false;
    if (runLengths.length > 4) {
      runLengths.sort((a, b) => a - b);
      const medRun = runLengths[Math.floor(runLengths.length * 0.55)];
      isBold = (medRun / Math.max(8, glyphH)) > 0.135;
    }

    let fontFamily = 'sans';
    if (glyphH >= 12 && inkCount > 20) {
      const topBandEnd = minInkY + Math.max(1, Math.floor(glyphH * 0.16));
      const botBandStart = maxInkY - Math.max(1, Math.floor(glyphH * 0.16));
      let edgeInk = 0;
      for (let py = minInkY; py <= maxInkY; py++) {
        const rowOff = py * sw;
        for (let px = 0; px < sw; px++) {
          if (dists[rowOff + px] >= inkThresh && (py <= topBandEnd || py >= botBandStart)) edgeInk++;
        }
      }
      if (edgeInk / Math.max(1, inkCount) > 0.35) fontFamily = 'serif';
    }

    // Auto-detect center alignment if box is horizontally centered on the image
    const boxCenter = x + w / 2;
    const align = Math.abs(boxCenter - c.width / 2) < c.width * 0.08 ? 'center' : 'left';

    return { fgColor, fontSize, isBold, hasShadow, fontFamily, align };
  }

  function openTextEditorForBox(doc, x, y, w, h, prefillText) {
    const clean = renderCleanCanvasForDoc(doc);
    const style = analyzeTextStyle(clean, x, y, w, h);

    // Use spotless 4-edge trimmed-median background fill (never copies nearby letters/borders!)
    const bgPatch = buildCleanTextBackground(clean, x, y, w, h);
    const bg = sampleTopBottomBg(clean, x, y, w, h);

    pendingTextRect = {
      x, y, w, h,
      bgPatch,
      bgTop: `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`,
      bgBot: `rgb(${bg.bottom[0]}, ${bg.bottom[1]}, ${bg.bottom[2]})`
    };

    fontSizeInput.value = style.fontSize;
    textColorInput.value = style.fgColor;
    fontFamilySelect.value = style.fontFamily;
    textBold = style.isBold;
    textItalic = false;
    textShadow = style.hasShadow;
    boldToggleBtn.classList.toggle('active', textBold);
    italicToggleBtn.classList.toggle('active', textItalic);
    shadowToggleBtn.classList.toggle('active', textShadow);
    textAlignSelect.value = style.align;

    textInput.value = prefillText || '';
    textInput.focus();
    if (prefillText) textInput.select();

    setStatus(`Eşleşti: ${style.fontSize}px • ${style.isBold ? 'Kalın' : 'Normal'}${style.hasShadow ? ' • Gölge' : ''} • ${style.fgColor}`);
    renderDoc(doc);
  }

  applyTextBtn.addEventListener('click', () => {
    const doc = getActiveDoc();
    if (!pendingTextRect || !doc) return;
    doc.ops.push({
      kind: 'text',
      x: pendingTextRect.x,
      y: pendingTextRect.y,
      w: pendingTextRect.w,
      h: pendingTextRect.h,
      bgPatch: pendingTextRect.bgPatch,
      bgTop: pendingTextRect.bgTop,
      bgBot: pendingTextRect.bgBot,
      text: textInput.value,
      fontSize: parseInt(fontSizeInput.value, 10) || 24,
      fontFamily: fontFamilySelect.value,
      bold: textBold,
      italic: textItalic,
      shadow: textShadow,
      align: textAlignSelect.value,
      fgColor: textColorInput.value
    });
    doc.redoStack = [];
    doc.textRegionsDirty = true;
    closeTextEditor();
    renderDoc(doc);
    setStatus('Metin arka plan korunarak güncellendi');
  });

  cancelTextBtn.addEventListener('click', () => { closeTextEditor(); renderActive(); });
  cancelCropBtn.addEventListener('click', () => { closeCropSelection(); renderActive(); });

  function buildCroppedCanvas() {
    const doc = getActiveDoc();
    if (!pendingCropRect || !doc) return null;
    const clean = renderCleanCanvasForDoc(doc);
    const { x, y, w, h } = pendingCropRect;
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(clean, x, y, w, h, 0, 0, w, h);
    return out;
  }

  saveCropBtn.addEventListener('click', () => { if (pendingCropRect) openExportModal('crop'); });
  shareCropBtn.addEventListener('click', async () => {
    const doc = getActiveDoc();
    const cropped = buildCroppedCanvas();
    if (cropped && doc) await exportAndDeliver(cropped, doc.mime, 0.92, `${doc.baseName}_parca`, 'share');
  });

  applyCropBtn.addEventListener('click', () => {
    const doc = getActiveDoc();
    const cropped = buildCroppedCanvas();
    if (!cropped || !doc) return;
    const snap = { kind: 'cropSnapshot', prevCanvas: cloneCanvas(doc.sourceCanvas), prevOps: doc.ops.slice() };
    doc.sourceCanvas = cropped;
    doc.canvas.width = cropped.width;
    doc.canvas.height = cropped.height;
    doc.ops = [snap];
    doc.redoStack = [];
    doc.textRegionsDirty = true;
    closeCropSelection();
    layoutDocCards();
    updateMeta();
    renderDoc(doc);
    setStatus(`Görsel kırpıldı (${cropped.width}×${cropped.height})`);
  });

  // =========================================================================
  // RENDERING
  // =========================================================================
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

  function shapeBounds(s) {
    if (s.points && s.points.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of s.points) {
        if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
      }
      const pad = s.size ? s.size / 2 : 0;
      return { x: minX - pad, y: minY - pad, w: Math.max(1, maxX - minX + pad * 2), h: Math.max(1, maxY - minY + pad * 2) };
    }
    return { x: Math.min(s.x0, s.x1), y: Math.min(s.y0, s.y1), w: Math.max(1, Math.abs(s.x1 - s.x0)), h: Math.max(1, Math.abs(s.y1 - s.y0)) };
  }

  function fillGradientRectOn(c, x, y, w, h, topColor, botColor) {
    const grad = c.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, botColor);
    c.fillStyle = grad;
    c.fillRect(x, y, w, h);
  }

  function applyBrushRedactOn(doc, s, style) {
    const c = doc.ctx, w = doc.canvas.width, h = doc.canvas.height;
    if (!s.points || !s.points.length) return;
    if (style === 'solid' || style === 'smart') {
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = s.size;
      if (style === 'solid') { c.strokeStyle = '#09090b'; c.fillStyle = '#09090b'; }
      else {
        const b = shapeBounds(s);
        const bg = sampleTopBottomBg(doc.sourceCanvas, b.x, b.y, b.w, b.h);
        const col = `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`;
        c.strokeStyle = col; c.fillStyle = col;
      }
      if (s.points.length === 1) { c.beginPath(); c.arc(s.points[0].x, s.points[0].y, s.size / 2, 0, Math.PI * 2); c.fill(); }
      else { c.beginPath(); c.moveTo(s.points[0].x, s.points[0].y); for (let i = 1; i < s.points.length; i++) c.lineTo(s.points[i].x, s.points[i].y); c.stroke(); }
      c.restore();
      return;
    }

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = w; maskCanvas.height = h;
    const mctx = maskCanvas.getContext('2d');
    mctx.lineCap = 'round'; mctx.lineJoin = 'round'; mctx.lineWidth = s.size;
    mctx.strokeStyle = '#ffffff'; mctx.fillStyle = '#ffffff';
    if (s.points.length === 1) { mctx.beginPath(); mctx.arc(s.points[0].x, s.points[0].y, s.size / 2, 0, Math.PI * 2); mctx.fill(); }
    else { mctx.beginPath(); mctx.moveTo(s.points[0].x, s.points[0].y); for (let i = 1; i < s.points.length; i++) mctx.lineTo(s.points[i].x, s.points[i].y); mctx.stroke(); }

    const fxCanvas = document.createElement('canvas');
    fxCanvas.width = w; fxCanvas.height = h;
    const fctx = fxCanvas.getContext('2d');
    if (style === 'mosaic') {
      const scale = 0.055;
      const tmp = document.createElement('canvas');
      tmp.width = Math.max(1, Math.floor(w * scale)); tmp.height = Math.max(1, Math.floor(h * scale));
      tmp.getContext('2d').drawImage(doc.sourceCanvas, 0, 0, tmp.width, tmp.height);
      fctx.imageSmoothingEnabled = false;
      fctx.drawImage(tmp, 0, 0, w, h);
    } else {
      const blurPx = Math.max(10, Math.round(Math.min(w, h) * 0.02));
      fctx.filter = `blur(${blurPx}px)`; fctx.drawImage(doc.sourceCanvas, 0, 0); fctx.filter = 'none';
    }
    fctx.globalCompositeOperation = 'destination-in';
    fctx.drawImage(maskCanvas, 0, 0);
    c.drawImage(fxCanvas, 0, 0);
  }

  function applyRedactFillOn(doc, s, style) {
    if (s.type === 'brush') { applyBrushRedactOn(doc, s, style); return; }
    const c = doc.ctx, w = doc.canvas.width, h = doc.canvas.height;
    c.save(); traceShape(c, s); c.clip();
    if (style === 'solid') { c.fillStyle = '#09090b'; c.fillRect(0, 0, w, h); }
    else if (style === 'smart') {
      const b = shapeBounds(s);
      const bg = sampleTopBottomBg(doc.sourceCanvas, b.x, b.y, b.w, b.h);
      fillGradientRectOn(c, b.x - 2, b.y - 2, b.w + 4, b.h + 4, `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`, `rgb(${bg.bottom[0]}, ${bg.bottom[1]}, ${bg.bottom[2]})`);
    } else if (style === 'mosaic') {
      const scale = 0.055;
      const tmp = document.createElement('canvas');
      tmp.width = Math.max(1, Math.floor(w * scale)); tmp.height = Math.max(1, Math.floor(h * scale));
      tmp.getContext('2d').drawImage(doc.sourceCanvas, 0, 0, tmp.width, tmp.height);
      c.imageSmoothingEnabled = false; c.drawImage(tmp, 0, 0, w, h); c.imageSmoothingEnabled = true;
    } else if (style === 'blur') {
      const blurPx = Math.max(10, Math.round(Math.min(w, h) * 0.02));
      c.filter = `blur(${blurPx}px)`; c.drawImage(doc.sourceCanvas, 0, 0); c.filter = 'none';
    }
    c.restore();
  }

  function drawAnnotateOpOn(c, op) {
    c.save();
    if (op.type === 'arrow') {
      const dx = op.x1 - op.x0, dy = op.y1 - op.y0;
      const angle = Math.atan2(dy, dx);
      const headLen = Math.max(16, op.size * 3.4);
      c.strokeStyle = op.color; c.fillStyle = op.color;
      c.lineWidth = op.size; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(op.x0, op.y0);
      c.lineTo(op.x1 - Math.cos(angle) * (headLen * 0.55), op.y1 - Math.sin(angle) * (headLen * 0.55));
      c.stroke();
      c.beginPath(); c.moveTo(op.x1, op.y1);
      c.lineTo(op.x1 - headLen * Math.cos(angle - Math.PI / 6.5), op.y1 - headLen * Math.sin(angle - Math.PI / 6.5));
      c.lineTo(op.x1 - headLen * Math.cos(angle + Math.PI / 6.5), op.y1 - headLen * Math.sin(angle + Math.PI / 6.5));
      c.closePath(); c.fill();
    } else if (op.type === 'highlight' && op.points && op.points.length) {
      c.globalAlpha = 0.36; c.strokeStyle = op.color; c.fillStyle = op.color;
      c.lineWidth = op.size; c.lineCap = 'round'; c.lineJoin = 'round';
      if (op.points.length === 1) { c.beginPath(); c.arc(op.points[0].x, op.points[0].y, op.size / 2, 0, Math.PI * 2); c.fill(); }
      else { c.beginPath(); c.moveTo(op.points[0].x, op.points[0].y); for (let i = 1; i < op.points.length; i++) c.lineTo(op.points[i].x, op.points[i].y); c.stroke(); }
    }
    c.restore();
  }

  function drawTextOpOn(c, op) {
    // 1. Seamless inpainted background (fallback to gradient only if unavailable)
    if (op.bgPatch && op.bgPatch.patchCanvas) {
      c.drawImage(op.bgPatch.patchCanvas, op.bgPatch.x, op.bgPatch.y);
    } else {
      fillGradientRectOn(c, op.x, op.y, op.w, op.h, op.bgTop, op.bgBot);
    }

    if (!op.text) return;

    c.save();
    const styleStr = op.italic ? 'italic ' : '';
    const weightStr = op.bold ? '700 ' : '400 ';
    let fitSize = op.fontSize;
    c.font = `${styleStr}${weightStr}${fitSize}px ${fontStack(op.fontFamily)}`;

    // Auto-fit horizontally so replacement text never clips outside the original box
    const maxAllowedW = Math.max(20, op.w * 1.06);
    const measured = c.measureText(op.text).width;
    if (measured > maxAllowedW && measured > 0) {
      fitSize = Math.max(8, Math.floor(fitSize * (maxAllowedW / measured)));
      c.font = `${styleStr}${weightStr}${fitSize}px ${fontStack(op.fontFamily)}`;
    }

    if (op.shadow) {
      c.shadowColor = 'rgba(0, 0, 0, 0.58)';
      c.shadowBlur = Math.max(3, Math.round(fitSize * 0.14));
      c.shadowOffsetX = 0;
      c.shadowOffsetY = Math.max(1, Math.round(fitSize * 0.05));
    }

    c.fillStyle = op.fgColor;
    c.textBaseline = 'middle';
    const align = op.align || 'left';
    c.textAlign = align;
    let tx = op.x + 2;
    if (align === 'center') tx = op.x + op.w / 2;
    else if (align === 'right') tx = op.x + op.w - 2;

    c.fillText(op.text, tx, op.y + op.h / 2 + 1);
    c.restore();
  }

  function renderDoc(doc) {
    if (!doc || !doc.sourceCanvas) return;
    const c = doc.ctx, w = doc.canvas.width, h = doc.canvas.height;
    const isActive = doc.id === activeDocId;

    c.clearRect(0, 0, w, h);
    if (peekingOriginal) { c.drawImage(doc.sourceCanvas, 0, 0); return; }
    const style = styleSelect.value;

    const redactOps = doc.ops.filter(o => o.kind === 'redact');
    if (isActive && currentOp && currentOp.kind === 'redact') redactOps.push(currentOp);

    const shapeRedacts = redactOps.filter(s => s.type !== 'brush');
    if (invertMode && shapeRedacts.length > 0) {
      c.fillStyle = '#09090b'; c.fillRect(0, 0, w, h);
      c.save(); c.beginPath();
      shapeRedacts.forEach(s => {
        if (s.type === 'rect') c.rect(Math.min(s.x0, s.x1), Math.min(s.y0, s.y1), Math.abs(s.x1 - s.x0), Math.abs(s.y1 - s.y0));
        else if (s.type === 'ellipse') {
          const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
          const rx = Math.max(1, Math.abs(s.x1 - s.x0) / 2), ry = Math.max(1, Math.abs(s.y1 - s.y0) / 2);
          c.moveTo(cx + rx, cy); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        } else if (s.type === 'lasso' && s.points.length > 1) {
          c.moveTo(s.points[0].x, s.points[0].y);
          for (let i = 1; i < s.points.length; i++) c.lineTo(s.points[i].x, s.points[i].y);
          c.closePath();
        }
      });
      c.clip(); c.drawImage(doc.sourceCanvas, 0, 0); c.restore();
      redactOps.filter(s => s.type === 'brush').forEach(s => applyRedactFillOn(doc, s, style));
    } else {
      c.drawImage(doc.sourceCanvas, 0, 0);
      redactOps.forEach(s => applyRedactFillOn(doc, s, style));
    }

    const editOps = doc.ops.filter(o => o.kind === 'inpaint' || o.kind === 'move' || o.kind === 'text' || o.kind === 'annotate');
    if (isActive && activeMovePatch) editOps.push(activeMovePatch);
    if (isActive && currentOp && currentOp.kind === 'annotate') editOps.push(currentOp);

    for (const op of editOps) {
      if (op.kind === 'inpaint') {
        c.drawImage(op.patchCanvas, op.x, op.y);
      } else if (op.kind === 'move') {
        if (op.bgPatch && op.bgPatch.patchCanvas) c.drawImage(op.bgPatch.patchCanvas, op.bgPatch.x, op.bgPatch.y);
        else fillGradientRectOn(c, op.sx, op.sy, op.w, op.h, op.bgTop, op.bgBot);
        c.drawImage(op.patchCanvas, op.dx, op.dy);
        if (op === activeMovePatch) {
          c.save(); c.strokeStyle = '#f4f4f5'; c.setLineDash([6, 4]);
          c.lineWidth = Math.max(2, w / 350); c.strokeRect(op.dx, op.dy, op.w, op.h); c.restore();
        }
      } else if (op.kind === 'text') {
        drawTextOpOn(c, op);
      } else if (op.kind === 'annotate') {
        drawAnnotateOpOn(c, op);
      }
    }

    if (isActive && tool === 'text' && doc.detectedTextRegions.length > 0) {
      c.save();
      c.lineWidth = Math.max(1.5, w / 600);
      for (const r of doc.detectedTextRegions) {
        c.fillStyle = 'rgba(16, 185, 129, 0.13)';
        c.strokeStyle = 'rgba(16, 185, 129, 0.85)';
        c.fillRect(r.x, r.y, r.width, r.height);
        c.strokeRect(r.x, r.y, r.width, r.height);
      }
      c.restore();
    }

    if (isActive && pendingTextRect) {
      drawTextOpOn(c, {
        x: pendingTextRect.x, y: pendingTextRect.y, w: pendingTextRect.w, h: pendingTextRect.h,
        bgPatch: pendingTextRect.bgPatch, bgTop: pendingTextRect.bgTop, bgBot: pendingTextRect.bgBot,
        text: textInput.value,
        fontSize: parseInt(fontSizeInput.value, 10) || 24,
        fontFamily: fontFamilySelect.value,
        bold: textBold, italic: textItalic, shadow: textShadow,
        align: textAlignSelect.value,
        fgColor: textColorInput.value
      });
      c.save();
      c.strokeStyle = '#10b981'; c.setLineDash([5, 4]);
      c.lineWidth = Math.max(2, w / 350);
      c.strokeRect(pendingTextRect.x, pendingTextRect.y, pendingTextRect.w, pendingTextRect.h);
      c.restore();
    }

    if (isActive && pendingCropRect) {
      c.save();
      c.fillStyle = 'rgba(0, 0, 0, 0.45)';
      c.fillRect(0, 0, w, pendingCropRect.y);
      c.fillRect(0, pendingCropRect.y + pendingCropRect.h, w, h - (pendingCropRect.y + pendingCropRect.h));
      c.fillRect(0, pendingCropRect.y, pendingCropRect.x, pendingCropRect.h);
      c.fillRect(pendingCropRect.x + pendingCropRect.w, pendingCropRect.y, w - (pendingCropRect.x + pendingCropRect.w), pendingCropRect.h);
      c.strokeStyle = '#10b981'; c.setLineDash([6, 4]);
      c.lineWidth = Math.max(2, w / 350);
      c.strokeRect(pendingCropRect.x, pendingCropRect.y, pendingCropRect.w, pendingCropRect.h);
      c.restore();
    }

    if (isActive && currentOp && currentOp.kind !== 'annotate' && currentOp.type !== 'brush') {
      c.save();
      c.lineWidth = Math.max(2, w / 350);
      if (currentOp.kind === 'eraseSelect' && currentOp.points.length > 1) {
        c.strokeStyle = '#10b981'; c.fillStyle = 'rgba(16, 185, 129, 0.22)'; c.setLineDash([6, 4]);
        c.beginPath(); c.moveTo(currentOp.points[0].x, currentOp.points[0].y);
        for (let i = 1; i < currentOp.points.length; i++) c.lineTo(currentOp.points[i].x, currentOp.points[i].y);
        c.closePath(); c.fill(); c.stroke();
      } else if (currentOp.kind === 'eraseBrushSelect' && currentOp.points.length >= 1) {
        c.strokeStyle = 'rgba(16, 185, 129, 0.55)'; c.fillStyle = 'rgba(16, 185, 129, 0.55)';
        c.lineWidth = currentOp.size; c.lineCap = 'round'; c.lineJoin = 'round';
        if (currentOp.points.length === 1) { c.beginPath(); c.arc(currentOp.points[0].x, currentOp.points[0].y, currentOp.size / 2, 0, Math.PI * 2); c.fill(); }
        else { c.beginPath(); c.moveTo(currentOp.points[0].x, currentOp.points[0].y); for (let i = 1; i < currentOp.points.length; i++) c.lineTo(currentOp.points[i].x, currentOp.points[i].y); c.stroke(); }
      } else if (currentOp.kind === 'select') {
        c.strokeStyle = '#f4f4f5'; c.setLineDash([6, 4]);
        c.strokeRect(Math.min(currentOp.x0, currentOp.x1), Math.min(currentOp.y0, currentOp.y1), Math.abs(currentOp.x1 - currentOp.x0), Math.abs(currentOp.y1 - currentOp.y0));
      } else {
        c.strokeStyle = '#f4f4f5'; traceShape(c, currentOp); c.stroke();
      }
      c.restore();
    }
  }

  function renderActive() { const doc = getActiveDoc(); if (doc) renderDoc(doc); }
  function renderAll() { for (const d of docs) renderDoc(d); }

  // =========================================================================
  // ENCODERS & DELIVERY (DIRECT SHARE + MULTI-FORMAT SAVE)
  // =========================================================================
  function encodeBmpBlob(srcCanvas) {
    const w = srcCanvas.width, h = srcCanvas.height;
    const pixels = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const rowStride = (w * 3 + 3) & ~3;
    const imgSize = rowStride * h, fileSize = 54 + imgSize;
    const buf = new ArrayBuffer(fileSize), dv = new DataView(buf), u8 = new Uint8Array(buf);
    u8[0] = 0x42; u8[1] = 0x4d;
    dv.setUint32(2, fileSize, true); dv.setUint32(10, 54, true); dv.setUint32(14, 40, true);
    dv.setInt32(18, w, true); dv.setInt32(22, h, true);
    dv.setUint16(26, 1, true); dv.setUint16(28, 24, true); dv.setUint32(34, imgSize, true);
    for (let y = 0; y < h; y++) {
      const dstRow = 54 + (h - 1 - y) * rowStride, srcRow = y * w * 4;
      for (let x = 0; x < w; x++) {
        const s = srcRow + x * 4, d = dstRow + x * 3;
        u8[d] = pixels[s + 2]; u8[d + 1] = pixels[s + 1]; u8[d + 2] = pixels[s];
      }
    }
    return new Blob([buf], { type: 'image/bmp' });
  }

  async function encodeIcoBlob(srcCanvas) {
    const size = 256, icoCanvas = document.createElement('canvas');
    icoCanvas.width = size; icoCanvas.height = size;
    const scale = Math.min(size / srcCanvas.width, size / srcCanvas.height);
    const dw = Math.round(srcCanvas.width * scale), dh = Math.round(srcCanvas.height * scale);
    icoCanvas.getContext('2d').drawImage(srcCanvas, (size - dw) >> 1, (size - dh) >> 1, dw, dh);
    const pngBlob = await new Promise(r => icoCanvas.toBlob(r, 'image/png'));
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const buf = new ArrayBuffer(22 + pngBytes.length), dv = new DataView(buf);
    dv.setUint16(2, 1, true); dv.setUint16(4, 1, true); dv.setUint16(10, 1, true); dv.setUint16(12, 32, true);
    dv.setUint32(14, pngBytes.length, true); dv.setUint32(18, 22, true);
    new Uint8Array(buf, 22).set(pngBytes);
    return new Blob([buf], { type: 'image/x-icon' });
  }

  async function encodeMultiPagePdfBlob(canvases, quality) {
    const enc = new TextEncoder(), parts = [], offsets = [0];
    let len = 0;
    const pushStr = s => { const b = enc.encode(s); parts.push(b); len += b.length; };
    const pushBytes = b => { parts.push(b); len += b.length; };
    const pages = [];
    for (const src of canvases) {
      const flat = document.createElement('canvas');
      flat.width = src.width; flat.height = src.height;
      const fctx = flat.getContext('2d');
      fctx.fillStyle = '#ffffff'; fctx.fillRect(0, 0, flat.width, flat.height); fctx.drawImage(src, 0, 0);
      const jpegBlob = await new Promise(r => flat.toBlob(r, 'image/jpeg', quality));
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const scale = Math.min(1, 595.28 / flat.width);
      pages.push({ w: flat.width, h: flat.height, ptW: +(flat.width * scale).toFixed(2), ptH: +(flat.height * scale).toFixed(2), jpegBytes });
    }
    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
    offsets.push(len); pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets.push(len); pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);
    pages.forEach((p, i) => {
      const pageId = 3 + i * 3, imgId = 4 + i * 3, contentId = 5 + i * 3;
      offsets.push(len); pushStr(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.ptW} ${p.ptH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`);
      offsets.push(len); pushStr(`${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`);
      pushBytes(p.jpegBytes); pushStr('\nendstream\nendobj\n');
      const cs = `q\n${p.ptW} 0 0 ${p.ptH} 0 0 cm\n/Im0 Do\nQ\n`;
      offsets.push(len); pushStr(`${contentId} 0 obj\n<< /Length ${cs.length} >>\nstream\n${cs}endstream\nendobj\n`);
    });
    const xrefStart = len;
    pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (let i = 1; i < offsets.length; i++) pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function encodeCanvasToBlob(srcCanvas, mime, quality) {
    if (mime === 'image/bmp') return encodeBmpBlob(srcCanvas);
    if (mime === 'image/x-icon') return encodeIcoBlob(srcCanvas);
    if (mime === 'application/pdf') return encodeMultiPagePdfBlob([srcCanvas], quality);
    let targetCanvas = srcCanvas;
    if (mime === 'image/jpeg') {
      targetCanvas = document.createElement('canvas');
      targetCanvas.width = srcCanvas.width; targetCanvas.height = srcCanvas.height;
      const tctx = targetCanvas.getContext('2d');
      tctx.fillStyle = '#ffffff'; tctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height); tctx.drawImage(srcCanvas, 0, 0);
    }
    const blob = await new Promise(resolve => targetCanvas.toBlob(resolve, mime, quality));
    return blob || new Promise(resolve => srcCanvas.toBlob(resolve, 'image/png'));
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve((fr.result || '').toString().split(',')[1] || '');
      fr.onerror = () => reject(new Error('Veri dönüştürülemedi'));
      fr.readAsDataURL(blob);
    });
  }

  async function deliverBlob(blob, resolvedMime, filename, action, silent = false) {
    const bridge = androidBridge();

    if (action === 'share') {
      if (bridge) {
        const b64 = await blobToBase64(blob);
        const res = bridge.shareImage(b64, resolvedMime, filename);
        if (res === 'OK') {
          if (!silent) setStatus(`Doğrudan paylaşıldı (${filename})`);
          return true;
        }
        if (!silent) setStatus(`Paylaşım hatası: ${res}`);
        return false;
      }
      if (navigator.canShare && navigator.share) {
        try {
          const file = new File([blob], filename, { type: resolvedMime });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: 'VeilShot' });
            if (!silent) setStatus(`Paylaşıldı (${filename})`);
            return true;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') { if (!silent) setStatus('Paylaşım iptal edildi'); return false; }
        }
      }
      if (resolvedMime.startsWith('image/') && navigator.clipboard && window.ClipboardItem) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          if (!silent) setStatus('Görsel panoya kopyalandı — doğrudan yapıştırıp paylaşabilirsiniz');
          return true;
        } catch (_) {}
      }
      if (!silent) setStatus('Doğrudan paylaşım bu tarayıcıda desteklenmiyor');
      return false;
    }

    if (bridge && typeof bridge.saveImage === 'function') {
      const b64 = await blobToBase64(blob);
      const res = bridge.saveImage(b64, resolvedMime, filename);
      if (res && res.startsWith('OK:')) {
        if (!silent) setStatus(`Kaydedildi: ${res.slice(3)}`);
        return true;
      }
    }

    if (!silent && typeof window.showSaveFilePicker === 'function') {
      try {
        const ext = MIME_TO_EXT[resolvedMime] || 'png';
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: `${MIME_LABEL[resolvedMime] || 'Dosya'}`, accept: { [resolvedMime]: [`.${ext}`] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setStatus(`Kaydedildi: ${filename} (EXIF temiz)`);
        return true;
      } catch (err) {
        if (err && err.name === 'AbortError') { setStatus('Kaydetme iptal edildi'); return false; }
      }
    }

    if (isTauri) {
      try {
        const b64 = await blobToBase64(blob);
        const savedPath = await window.__TAURI_INTERNALS__.invoke('save_image_bytes', { imageBase64: b64, filename });
        if (!silent) setStatus(`Kaydedildi: ${savedPath}`);
        return true;
      } catch (_) {}
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    if (!silent) setStatus(`İndirildi: ${filename}`);
    return true;
  }

  async function exportAndDeliver(targetCanvas, requestedMime, quality, baseName, action) {
    const doc = getActiveDoc();
    const resolvedMime = requestedMime === 'same' ? (doc ? doc.mime : 'image/png') : requestedMime;
    const ext = MIME_TO_EXT[resolvedMime] || 'png';
    const safeBase = (baseName || 'veilshot_clean').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_') || 'veilshot_clean';
    const filename = `${safeBase}.${ext}`;

    setStatus(action === 'share' ? 'Paylaşım hazırlanıyor...' : 'Dosya hazırlanıyor...');
    const blob = await encodeCanvasToBlob(targetCanvas, resolvedMime, quality);
    if (!blob) { setStatus('Dosya oluşturulamadı'); return; }
    await deliverBlob(blob, resolvedMime, filename, action, false);
  }

  shareBtn.addEventListener('click', async () => {
    const doc = getActiveDoc();
    if (!doc) return;
    commitMovePatch();
    closeTextEditor();
    const clean = renderCleanCanvasForDoc(doc);
    const chosenFmt = exportFormatSelect.value;
    const q = (parseInt(exportQualityInput.value, 10) || 92) / 100;
    await exportAndDeliver(clean, chosenFmt, q, `${doc.baseName}_clean`, 'share');
  });

  function updateExportModalUI() {
    const doc = getActiveDoc();
    const val = exportFormatSelect.value;
    const resolved = val === 'same' ? (doc ? doc.mime : 'image/png') : val;
    const needsQuality = resolved === 'image/jpeg' || resolved === 'image/webp' || resolved === 'application/pdf';
    qualityField.style.display = needsQuality ? 'flex' : 'none';
    qualityVal.textContent = `${exportQualityInput.value}%`;
    exportHint.textContent = resolved === 'application/pdf'
      ? 'Görsel tek sayfalık temiz PDF belgesi olarak kaydedilir.'
      : 'EXIF, GPS ve cihaz meta verileri otomatik olarak temizlenir.';
  }

  function openExportModal(mode) {
    const doc = getActiveDoc();
    if (!doc) return;
    commitMovePatch();
    closeTextEditor();
    exportTargetMode = mode;
    exportModalTitle.textContent = mode === 'crop' ? 'Seçili Parçayı Kaydet' : 'Görseli Kaydet';
    exportNameInput.value = mode === 'crop' ? `${doc.baseName}_parca` : `${doc.baseName}_clean`;
    updateExportModalUI();
    exportModal.classList.add('open');
  }

  function closeExportModal() { exportModal.classList.remove('open'); }

  downloadBtn.addEventListener('click', () => openExportModal('full'));
  closeExportModalBtn.addEventListener('click', closeExportModal);
  exportModal.addEventListener('click', e => { if (e.target === exportModal) closeExportModal(); });
  exportFormatSelect.addEventListener('change', updateExportModalUI);
  exportQualityInput.addEventListener('input', updateExportModalUI);

  async function runModalExport(action) {
    const doc = getActiveDoc();
    if (!doc) { closeExportModal(); return; }
    const targetCanvas = exportTargetMode === 'crop' ? buildCroppedCanvas() : renderCleanCanvasForDoc(doc);
    if (!targetCanvas) { closeExportModal(); return; }
    const fmt = exportFormatSelect.value;
    const q = (parseInt(exportQualityInput.value, 10) || 92) / 100;
    const name = exportNameInput.value.trim() || 'veilshot_clean';
    closeExportModal();
    await exportAndDeliver(targetCanvas, fmt, q, name, action);
  }

  modalSaveBtn.addEventListener('click', () => runModalExport('save'));
  modalShareBtn.addEventListener('click', () => runModalExport('share'));

  // Batch Modal
  function updateBatchUI() {
    const fmt = batchFormatSelect.value;
    const needsQ = fmt === 'image/jpeg' || fmt === 'image/webp' || fmt === 'application/pdf';
    batchQualityField.style.display = needsQ ? 'flex' : 'none';
    batchQualityVal.textContent = `${batchQualityInput.value}%`;
    const isPdf = fmt === 'application/pdf';
    batchSharePdfBtn.style.display = isPdf ? 'inline-flex' : 'none';
    batchSharePdfBtn.disabled = batchFiles.length === 0;
    batchRunBtn.disabled = batchFiles.length === 0;
    batchRunBtn.textContent = isPdf ? 'PDF Oluştur & Kaydet' : 'Tümünü İşle & Kaydet';
  }

  function renderBatchList() {
    batchCountText.textContent = batchFiles.length ? `${batchFiles.length} görsel seçildi` : 'Henüz görsel seçilmedi';
    batchFileList.innerHTML = '';
    batchFileList.classList.toggle('has-items', batchFiles.length > 0);
    batchFiles.forEach(f => {
      const row = document.createElement('div');
      row.className = 'batch-item';
      row.innerHTML = `<span>${f.name.replace(/[<>&]/g, '')}</span><span>${Math.max(1, Math.round(f.size / 1024))} KB</span>`;
      batchFileList.appendChild(row);
    });
    updateBatchUI();
  }

  function openBatchModal() { updateBatchUI(); batchModal.classList.add('open'); }
  function closeBatchModal() { batchModal.classList.remove('open'); }

  batchBtn.addEventListener('click', openBatchModal);
  closeBatchModalBtn.addEventListener('click', closeBatchModal);
  batchModal.addEventListener('click', e => { if (e.target === batchModal) closeBatchModal(); });
  batchFormatSelect.addEventListener('change', updateBatchUI);
  batchQualityInput.addEventListener('input', updateBatchUI);

  batchFileInput.addEventListener('change', e => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length) { batchFiles = list; renderBatchList(); }
    batchFileInput.value = '';
  });

  async function runBatch(action) {
    if (!batchFiles.length) return;
    const fmt = batchFormatSelect.value;
    const q = (parseInt(batchQualityInput.value, 10) || 90) / 100;
    const maxW = parseInt(batchResizeSelect.value, 10) || 0;
    batchRunBtn.disabled = true; batchSharePdfBtn.disabled = true;

    try {
      if (fmt === 'application/pdf') {
        const canvases = [];
        for (let i = 0; i < batchFiles.length; i++) {
          batchStatusText.textContent = `PDF için hazırlanıyor: ${i + 1} / ${batchFiles.length}...`;
          canvases.push(await decodeBlobToCanvas(batchFiles[i], maxW));
        }
        const pdfBlob = await encodeMultiPagePdfBlob(canvases, q);
        const filename = `veilshot_toplu_${Math.floor(Date.now() / 1000)}.pdf`;
        await deliverBlob(pdfBlob, 'application/pdf', filename, action, false);
        batchStatusText.textContent = `${batchFiles.length} sayfalık temiz PDF hazır (${filename})`;
      } else {
        let done = 0;
        for (let i = 0; i < batchFiles.length; i++) {
          const f = batchFiles[i];
          batchStatusText.textContent = `İşleniyor: ${i + 1} / ${batchFiles.length} (${f.name})...`;
          const c = await decodeBlobToCanvas(f, maxW);
          const targetMime = fmt === 'same' ? normalizeExportMime(f.type) : fmt;
          const ext = MIME_TO_EXT[targetMime] || 'png';
          const base = f.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_') || `veilshot_${i + 1}`;
          const blob = await encodeCanvasToBlob(c, targetMime, q);
          await deliverBlob(blob, targetMime, `${base}_clean.${ext}`, 'save', true);
          done++;
        }
        batchStatusText.textContent = `Tamamlandı: ${done} görsel EXIF temizlenerek kaydedildi.`;
        setStatus(`Toplu işlem tamamlandı: ${done} görsel kaydedildi`);
      }
    } catch (err) {
      batchStatusText.textContent = `Hata: ${err.message || err}`;
    } finally {
      updateBatchUI();
    }
  }

  batchRunBtn.addEventListener('click', () => runBatch('save'));
  batchSharePdfBtn.addEventListener('click', () => runBatch('share'));

  syncSubBars();
  syncToolbarAvailability();
})();
