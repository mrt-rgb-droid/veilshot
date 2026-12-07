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
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const emptyState = document.getElementById('emptyState');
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

  const drawBar = document.getElementById('drawBar');
  const strokeSizeInput = document.getElementById('strokeSizeInput');
  const strokeSizeVal = document.getElementById('strokeSizeVal');
  const drawColors = document.getElementById('drawColors');

  const textBar = document.getElementById('textBar');
  const textInput = document.getElementById('textInput');
  const fontFamilySelect = document.getElementById('fontFamilySelect');
  const boldToggleBtn = document.getElementById('boldToggleBtn');
  const italicToggleBtn = document.getElementById('italicToggleBtn');
  const textAlignSelect = document.getElementById('textAlignSelect');
  const fontSizeInput = document.getElementById('fontSizeInput');
  const textColorInput = document.getElementById('textColorInput');
  const rescanTextBtn = document.getElementById('rescanTextBtn');
  const applyTextBtn = document.getElementById('applyTextBtn');
  const cancelTextBtn = document.getElementById('cancelTextBtn');

  const cropBar = document.getElementById('cropBar');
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

  // Show OCR Auto-Redact button on both Desktop Tauri (Tesseract) and Android (Offline ML Kit)
  if (isTauri || androidBridge()) {
    autoScanBtn.style.display = 'inline-flex';
    amountsBtn.style.display = 'inline-flex';
  }

  let sourceCanvas = null;
  let originalMime = 'image/png';
  let originalBaseName = 'veilshot';
  let tool = 'brush';
  let invertMode = false;
  let hideAmounts = false;
  let textBold = false;
  let textItalic = false;
  let strokeSize = 28;
  let drawColor = '#ef4444';
  let zoomLevel = 1;

  let ops = [];
  let redoStack = [];
  let peekingOriginal = false;
  let drawing = false;
  let pointerStart = null;
  let currentOp = null;

  let activeMovePatch = null;
  let draggingPatch = false;
  let dragOffset = { x: 0, y: 0 };

  let detectedTextRegions = [];
  let textRegionsDirty = true;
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

  function setStatus(msg) {
    statusText.textContent = msg;
  }

  function updateMeta() {
    if (!sourceCanvas) {
      metaText.textContent = 'Çevrimdışı • EXIF Temiz';
      return;
    }
    const fmt = MIME_LABEL[normalizeExportMime(originalMime)] || 'PNG';
    metaText.textContent = `${canvas.width}×${canvas.height} • ${fmt} • EXIF Temiz`;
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
    if (kind === 'serif') return 'Georgia, "Times New Roman", serif';
    if (kind === 'mono') return 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
    return '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif';
  }

  function applyZoom() {
    if (!sourceCanvas) return;
    if (zoomLevel === 1) {
      canvas.style.maxWidth = '100%';
      canvas.style.maxHeight = '100%';
      canvas.style.width = 'auto';
      canvas.style.height = 'auto';
      zoomResetBtn.textContent = '100%';
    } else {
      const rect = dropArea.getBoundingClientRect();
      const fitScale = Math.min((rect.width - 24) / canvas.width, (rect.height - 24) / canvas.height, 1);
      const w = Math.max(80, Math.round(canvas.width * fitScale * zoomLevel));
      const h = Math.max(80, Math.round(canvas.height * fitScale * zoomLevel));
      canvas.style.maxWidth = 'none';
      canvas.style.maxHeight = 'none';
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      zoomResetBtn.textContent = `${Math.round(zoomLevel * 100)}%`;
    }
  }

  zoomInBtn.addEventListener('click', () => {
    if (!sourceCanvas) return;
    zoomLevel = Math.min(4, +(zoomLevel + 0.25).toFixed(2));
    applyZoom();
  });

  zoomOutBtn.addEventListener('click', () => {
    if (!sourceCanvas) return;
    zoomLevel = Math.max(0.5, +(zoomLevel - 0.25).toFixed(2));
    applyZoom();
  });

  zoomResetBtn.addEventListener('click', () => {
    zoomLevel = 1;
    applyZoom();
  });

  strokeSizeInput.addEventListener('input', () => {
    strokeSize = parseInt(strokeSizeInput.value, 10) || 28;
    strokeSizeVal.textContent = String(strokeSize);
  });

  drawColors.querySelectorAll('.swatch-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      drawColor = dot.dataset.color;
      drawColors.querySelectorAll('.swatch-dot').forEach(d => d.classList.toggle('active', d === dot));
    });
  });

  function updateDrawBar() {
    const showDraw = tool === 'brush' || tool === 'arrow' || tool === 'highlight';
    drawBar.style.display = showDraw ? 'flex' : 'none';
    drawColors.style.display = (tool === 'arrow' || tool === 'highlight') ? 'inline-flex' : 'none';
    if (tool === 'highlight' && drawColor === '#ef4444') {
      // Default highlighter to yellow when switching cleanly
      const yellow = drawColors.querySelector('[data-color="#facc15"]');
      if (yellow) yellow.click();
    }
  }

  function setTool(next) {
    commitMovePatch();
    closeTextBar();
    closeCropBar();
    tool = next;
    document.querySelectorAll('.tool').forEach(b => b.classList.toggle('active', b.dataset.tool === next));
    updateDrawBar();

    if (next === 'brush') setStatus('Hızlı Fırça: Gizlemek istediğiniz yerin üstünden geçin');
    else if (next === 'arrow') setStatus('Ok: Başlangıçtan hedefe doğru sürükleyin');
    else if (next === 'highlight') setStatus('Fosforlu Vurgu: Önemli satırların üstünden geçin');
    else if (next === 'move') setStatus('Kes & Taşı: Taşımak istediğiniz alanı seçin');
    else if (next === 'crop') setStatus('Parça Kaydet: Ayrı kaydetmek veya kırpmak istediğiniz alanı çizin');
    else if (next === 'text') {
      if (sourceCanvas) scanTextRegions(false);
      else setStatus('Metin Düzenle: Önce bir görsel açın');
    } else {
      setStatus('Hazır');
    }
    render();
  }

  document.querySelectorAll('.tool').forEach(btn => {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  });

  boldToggleBtn.addEventListener('click', () => {
    textBold = !textBold;
    boldToggleBtn.classList.toggle('active', textBold);
    render();
  });

  italicToggleBtn.addEventListener('click', () => {
    textItalic = !textItalic;
    italicToggleBtn.classList.toggle('active', textItalic);
    render();
  });

  [textInput, fontFamilySelect, textAlignSelect, fontSizeInput, textColorInput].forEach(el => {
    el.addEventListener('input', () => render());
    el.addEventListener('change', () => render());
  });

  rescanTextBtn.addEventListener('click', () => {
    if (!sourceCanvas) return;
    closeTextBar();
    scanTextRegions(true);
  });

  styleSelect.addEventListener('change', () => {
    warnBar.style.display = (styleSelect.value === 'mosaic' || styleSelect.value === 'blur') ? 'block' : 'none';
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
      textRegionsDirty = true;
      render();
    }
  }

  function closeTextBar() {
    pendingTextRect = null;
    textBar.style.display = 'none';
    textInput.value = '';
  }

  function closeCropBar() {
    pendingCropRect = null;
    cropBar.style.display = 'none';
  }

  function closeImage() {
    sourceCanvas = null;
    ops = [];
    redoStack = [];
    activeMovePatch = null;
    detectedTextRegions = [];
    textRegionsDirty = true;
    zoomLevel = 1;
    closeTextBar();
    closeCropBar();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 0;
    canvas.height = 0;
    canvas.style.display = 'none';
    emptyState.style.display = 'block';
    downloadBtn.disabled = true;
    shareBtn.disabled = true;
    autoScanBtn.disabled = true;
    closeBtn.disabled = true;
    updateMeta();
    setStatus('Hazır — Boş sayfa');
  }

  closeBtn.addEventListener('click', closeImage);

  function cloneCanvas(c) {
    const copy = document.createElement('canvas');
    copy.width = c.width;
    copy.height = c.height;
    copy.getContext('2d').drawImage(c, 0, 0);
    return copy;
  }

  function undo() {
    if (activeMovePatch) {
      activeMovePatch = null;
      draggingPatch = false;
    } else if (ops.length > 0) {
      const last = ops.pop();
      if (last.kind === 'cropSnapshot') {
        redoStack.push({ kind: 'cropSnapshot', prevCanvas: cloneCanvas(sourceCanvas), prevOps: ops.slice() });
        sourceCanvas = last.prevCanvas;
        canvas.width = sourceCanvas.width;
        canvas.height = sourceCanvas.height;
        ops = last.prevOps;
        applyZoom();
        updateMeta();
      } else {
        redoStack.push(last);
      }
      textRegionsDirty = true;
    }
    render();
  }

  function redo() {
    if (redoStack.length > 0) {
      const item = redoStack.pop();
      if (item.kind === 'cropSnapshot') {
        const snap = { kind: 'cropSnapshot', prevCanvas: cloneCanvas(sourceCanvas), prevOps: ops.slice() };
        sourceCanvas = item.prevCanvas;
        canvas.width = sourceCanvas.width;
        canvas.height = sourceCanvas.height;
        ops = [snap];
        applyZoom();
        updateMeta();
      } else {
        ops.push(item);
      }
      textRegionsDirty = true;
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
    closeCropBar();
    textRegionsDirty = true;
    render();
  });

  window.addEventListener('keydown', e => {
    if (document.activeElement === textInput || document.activeElement === exportNameInput) {
      if (e.key === 'Enter' && document.activeElement === textInput) {
        e.preventDefault();
        applyTextBtn.click();
      } else if (e.key === 'Escape') {
        closeTextBar();
        closeExportModal();
        closeBatchModal();
        render();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    } else if (!e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') setTool('brush');
      if (k === 'l') setTool('lasso');
      if (k === 'c') setTool('ellipse');
      if (k === 'r') setTool('rect');
      if (k === 'a') setTool('arrow');
      if (k === 'h') setTool('highlight');
      if (k === 'm') setTool('move');
      if (k === 't') setTool('text');
      if (k === 'x') setTool('crop');
      if (k === 'i') { invertMode = !invertMode; invertBtn.classList.toggle('active', invertMode); render(); }
    }
  });

  async function decodeBlobToCanvas(blob, maxWidth = 0) {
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

    let outW = w, outH = h;
    if (maxWidth > 0 && w > maxWidth) {
      outW = maxWidth;
      outH = Math.max(1, Math.round(h * (maxWidth / w)));
    }

    const off = document.createElement('canvas');
    off.width = outW;
    off.height = outH;
    off.getContext('2d').drawImage(drawable, 0, 0, outW, outH);
    if (typeof drawable.close === 'function') drawable.close();
    return off;
  }

  async function loadImageFromDataUrl(dataUrl, label) {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await loadImageFromBlob(blob, label);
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

  async function loadImageFromBlob(blob, label) {
    setStatus('Görsel yükleniyor...');
    try {
      originalMime = normalizeExportMime(blob.type);
      const rawName = (label || 'veilshot').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
      originalBaseName = rawName || 'veilshot';

      const off = await decodeBlobToCanvas(blob, 0);
      sourceCanvas = off;
      canvas.width = off.width;
      canvas.height = off.height;
      ops = [];
      redoStack = [];
      activeMovePatch = null;
      detectedTextRegions = [];
      textRegionsDirty = true;
      zoomLevel = 1;
      closeTextBar();
      closeCropBar();

      emptyState.style.display = 'none';
      canvas.style.display = 'block';
      downloadBtn.disabled = false;
      shareBtn.disabled = false;
      autoScanBtn.disabled = false;
      closeBtn.disabled = false;

      const sameOpt = exportFormatSelect.querySelector('option[value="same"]');
      if (sameOpt) sameOpt.textContent = `Aynı Format (${MIME_LABEL[originalMime] || 'PNG'})`;

      applyZoom();
      updateMeta();
      render();
      setStatus(`${label || 'Görsel'} yüklendi (${off.width}×${off.height})`);

      if (tool === 'text') scanTextRegions(true);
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
        if (blob) { loadImageFromBlob(blob, 'pano_goruntusu'); return; }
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
          await loadImageFromBlob(blob, 'pano_goruntusu');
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
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    if (files.length === 1 && files[0].type.startsWith('image/')) {
      loadImageFromBlob(files[0], files[0].name);
    } else if (files.length > 1) {
      batchFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
      openBatchModal();
      renderBatchList();
    }
  });

  // =========================================================================
  // SENSITIVE DATA VALIDATORS (Mod-97 IBAN, Luhn Card, TCKN, Email, Phone, API)
  // Used on Android Offline ML Kit OCR results
  // =========================================================================
  function isValidIban(raw) {
    const clean = raw.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) return false;
    const rearranged = clean.slice(4) + clean.slice(0, 4);
    let mod = 0;
    for (const ch of rearranged) {
      const code = ch.charCodeAt(0);
      const val = code >= 65 && code <= 90 ? String(code - 55) : ch;
      for (const d of val) {
        mod = (mod * 10 + (d.charCodeAt(0) - 48)) % 97;
      }
    }
    return mod === 1;
  }

  function isValidLuhn(raw) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0;
    let alt = false;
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
          const matchStart = m.index;
          const matchEnd = m.index + m[0].length;
          // Map character span to word boxes if available
          if (Array.isArray(line.words) && line.words.length > 0) {
            let cursor = 0;
            let minX = Infinity, minY = Infinity, maxR = 0, maxB = 0;
            for (const w of line.words) {
              const idx = text.indexOf(w.text, cursor);
              if (idx === -1) continue;
              const wStart = idx;
              const wEnd = idx + w.text.length;
              cursor = wEnd;
              if (wEnd > matchStart && wStart < matchEnd) {
                minX = Math.min(minX, w.x);
                minY = Math.min(minY, w.y);
                maxR = Math.max(maxR, w.x + w.width);
                maxB = Math.max(maxB, w.y + w.height);
              }
            }
            if (minX !== Infinity) {
              boxes.push({
                x: Math.max(0, minX - 6),
                y: Math.max(0, minY - 5),
                width: maxR - minX + 12,
                height: maxB - minY + 10
              });
              continue;
            }
          }
          boxes.push({
            x: Math.max(0, line.x - 6),
            y: Math.max(0, line.y - 5),
            width: line.width + 12,
            height: line.height + 10
          });
        }
      }
    }
    return boxes;
  }

  autoScanBtn.addEventListener('click', async () => {
    if (!sourceCanvas) return;
    setStatus('Çevrimdışı OCR ile hassas veriler taranıyor...');
    const clean = renderCleanCanvasForAnalysis();
    const b64 = clean.toDataURL('image/png').split(',')[1] || '';

    // 1. Android Offline ML Kit OCR
    const bridge = androidBridge();
    if (bridge && typeof bridge.recognizeText === 'function') {
      try {
        const rawJson = bridge.recognizeText(b64);
        const lines = JSON.parse(rawJson || '[]');
        const found = findSensitiveBoxesInOcrLines(lines, hideAmounts);
        found.forEach(b => {
          ops.push({ kind: 'redact', type: 'rect', x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height });
        });
        redoStack = [];
        textRegionsDirty = true;
        render();
        setStatus(found.length
          ? `ML Kit OCR: ${found.length} hassas alan otomatik kapatıldı`
          : `ML Kit OCR: ${lines.length} satır tarandı, hassas veri bulunamadı`);
        return;
      } catch (_) {}
    }

    // 2. Desktop Tauri Tesseract OCR
    if (isTauri) {
      try {
        const found = await window.__TAURI_INTERNALS__.invoke('auto_scan_image', {
          imageBase64: b64,
          profile: 'developer',
          hideAmounts
        });
        found.forEach(b => {
          ops.push({ kind: 'redact', type: 'rect', x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height });
        });
        redoStack = [];
        textRegionsDirty = true;
        render();
        setStatus(`OCR tamamlandı: ${found.length} hassas alan kapatıldı`);
      } catch (_) {
        setStatus('OCR: Bu cihazda Tesseract kurulu değil — manuel araçlarla düzenleyebilirsiniz');
      }
    }
  });

  // =========================================================================
  // HYBRID OCR (Android ML Kit -> Desktop Tesseract -> Offline Contour Fallback)
  // =========================================================================
  function renderCleanCanvasForAnalysis() {
    const clean = document.createElement('canvas');
    clean.width = canvas.width;
    clean.height = canvas.height;
    const prevTool = tool;
    const prevPendingText = pendingTextRect;
    const prevPendingCrop = pendingCropRect;
    const prevCurrent = currentOp;
    const prevActiveMove = activeMovePatch;

    tool = 'lasso';
    pendingTextRect = null;
    pendingCropRect = null;
    currentOp = null;
    activeMovePatch = null;
    render();
    clean.getContext('2d').drawImage(canvas, 0, 0);

    tool = prevTool;
    pendingTextRect = prevPendingText;
    pendingCropRect = prevPendingCrop;
    currentOp = prevCurrent;
    activeMovePatch = prevActiveMove;
    render();
    return clean;
  }

  function detectTextRegionsLocal(srcCanvas) {
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(srcCanvas.width, srcCanvas.height));
    const sw = Math.max(32, Math.round(srcCanvas.width * scale));
    const sh = Math.max(32, Math.round(srcCanvas.height * scale));

    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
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
        const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
        const gy = Math.abs(gray[idx + sw] - gray[idx - sw]);
        const val = Math.min(255, (gx * 3 + gy) >> 1);
        grad[idx] = val;
        sum += val;
        sumSq += val * val;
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

    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    const rawBoxes = [];
    const maxBoxH = Math.round(sh * 0.14);

    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const start = y * sw + x;
        if (!mask[start] || visited[start]) continue;

        let head = 0, tail = 0;
        queue[tail++] = start;
        visited[start] = 1;
        let minX = x, maxX = x, minY = y, maxY = y, edgeCount = 0;

        while (head < tail) {
          const cur = queue[head++];
          const cy = (cur / sw) | 0;
          const cx = cur - cy * sw;
          if (bin[cur]) edgeCount++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx + 1 < sw && mask[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[tail++] = cur + 1; }
          if (cx - 1 >= 0 && mask[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[tail++] = cur - 1; }
          if (cy + 1 < sh && mask[cur + sw] && !visited[cur + sw]) { visited[cur + sw] = 1; queue[tail++] = cur + sw; }
          if (cy - 1 >= 0 && mask[cur - sw] && !visited[cur - sw]) { visited[cur - sw] = 1; queue[tail++] = cur - sw; }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (bh < 7 || bh > maxBoxH || bw < 12) continue;
        if (bw > sw * 0.94 && bh > sh * 0.12) continue;
        const edgeRatio = edgeCount / (bw * bh);
        if (edgeRatio < 0.07 || edgeRatio > 0.78) continue;

        const midY = (minY + maxY) >> 1;
        let transitions = 0, prev = bin[midY * sw + minX];
        for (let px = minX + 1; px <= maxX; px++) {
          const v = bin[midY * sw + px];
          if (v !== prev) { transitions++; prev = v; }
        }
        if (transitions < 3 && bw / bh < 2.2) continue;
        rawBoxes.push({ x: minX, y: minY, w: bw, h: bh });
      }
    }

    rawBoxes.sort((a, b) => a.y - b.y || a.x - b.x);
    const merged = [];
    for (const box of rawBoxes) {
      let didMerge = false;
      for (const m of merged) {
        const yOverlap = Math.min(m.y + m.h, box.y + box.h) - Math.max(m.y, box.y);
        const minH = Math.min(m.h, box.h);
        const maxH = Math.max(m.h, box.h);
        const gap = Math.max(box.x - (m.x + m.w), m.x - (box.x + box.w));
        if (yOverlap > minH * 0.5 && maxH / minH < 1.65 && gap <= Math.max(12, maxH * 0.85)) {
          const nx = Math.min(m.x, box.x);
          const ny = Math.min(m.y, box.y);
          m.w = Math.max(m.x + m.w, box.x + box.w) - nx;
          m.h = Math.max(m.y + m.h, box.y + box.h) - ny;
          m.x = nx; m.y = ny;
          didMerge = true;
          break;
        }
      }
      if (!didMerge) merged.push({ ...box });
    }

    const padX = Math.max(4, Math.round(4 / scale));
    const padY = Math.max(3, Math.round(3 / scale));
    return merged
      .filter(b => b.w >= 14 && b.h >= 7)
      .map(b => {
        const x = Math.max(0, Math.round(b.x / scale) - padX);
        const y = Math.max(0, Math.round(b.y / scale) - padY);
        const w = Math.min(srcCanvas.width - x, Math.round(b.w / scale) + padX * 2);
        const h = Math.min(srcCanvas.height - y, Math.round(b.h / scale) + padY * 2);
        return { x, y, width: w, height: h, text: '' };
      })
      .slice(0, 140);
  }

  async function scanTextRegions(force) {
    if (!sourceCanvas) return;
    if (!force && !textRegionsDirty && detectedTextRegions.length > 0) {
      setStatus(`Metin Düzenle: ${detectedTextRegions.length} yazı vurgulandı — değiştirmek için üstüne dokunun`);
      render();
      return;
    }

    setStatus('Görseldeki yazılar taranıyor...');
    const clean = renderCleanCanvasForAnalysis();

    // 1. Android Offline ML Kit OCR (real text recognition!)
    const bridge = androidBridge();
    if (bridge && typeof bridge.recognizeText === 'function') {
      try {
        const b64 = clean.toDataURL('image/png').split(',')[1] || '';
        const mlRegions = JSON.parse(bridge.recognizeText(b64) || '[]');
        if (Array.isArray(mlRegions) && mlRegions.length > 0) {
          detectedTextRegions = mlRegions.map(r => ({
            x: Math.max(0, r.x - 4),
            y: Math.max(0, r.y - 3),
            width: Math.min(canvas.width - Math.max(0, r.x - 4), r.width + 8),
            height: Math.min(canvas.height - Math.max(0, r.y - 3), r.height + 6),
            text: r.text || ''
          }));
          textRegionsDirty = false;
          setStatus(`ML Kit OCR: ${detectedTextRegions.length} yazı okundu — üstüne dokunup düzenleyin`);
          render();
          return;
        }
      } catch (_) {}
    }

    // 2. Desktop Tauri Tesseract OCR
    if (isTauri && !bridge) {
      try {
        const b64 = clean.toDataURL('image/png').split(',')[1] || '';
        const ocrRegions = await window.__TAURI_INTERNALS__.invoke('detect_text_regions', { imageBase64: b64 });
        if (Array.isArray(ocrRegions) && ocrRegions.length > 0) {
          detectedTextRegions = ocrRegions.map(r => ({
            x: Math.max(0, r.x - 4),
            y: Math.max(0, r.y - 3),
            width: Math.min(canvas.width - Math.max(0, r.x - 4), r.width + 8),
            height: Math.min(canvas.height - Math.max(0, r.y - 3), r.height + 6),
            text: r.text || ''
          }));
          textRegionsDirty = false;
          setStatus(`OCR: ${detectedTextRegions.length} yazı okundu — üstüne tıklayıp düzenleyin`);
          render();
          return;
        }
      } catch (_) {}
    }

    // 3. Offline local contour fallback
    detectedTextRegions = detectTextRegionsLocal(clean);
    textRegionsDirty = false;
    setStatus(detectedTextRegions.length > 0
      ? `${detectedTextRegions.length} yazı alanı vurgulandı — üstüne dokunup değiştirin`
      : 'Metin Düzenle: Değiştirmek istediğiniz yazının üstünü çizin');
    render();
  }

  // =========================================================================
  // COLOR, BACKGROUND & TYPOGRAPHY ANALYZER
  // =========================================================================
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

    const cctx = c.getContext('2d', { willReadFrequently: true });
    const sx = Math.max(0, Math.min(c.width - 1, Math.floor(x)));
    const sy = Math.max(0, Math.min(c.height - 1, Math.floor(y)));
    const sw = Math.max(1, Math.min(c.width - sx, Math.floor(w)));
    const sh = Math.max(1, Math.min(c.height - sy, Math.floor(h)));
    const data = cctx.getImageData(sx, sy, sw, sh).data;

    const dists = new Float32Array(sw * sh);
    let maxDist = 0;
    for (let i = 0; i < sw * sh; i++) {
      const idx = i * 4;
      const d = Math.abs(data[idx] - bgAvg[0]) + Math.abs(data[idx + 1] - bgAvg[1]) + Math.abs(data[idx + 2] - bgAvg[2]);
      dists[i] = d;
      if (d > maxDist) maxDist = d;
    }

    const inkThresh = Math.max(42, maxDist * 0.42);
    let inkR = 0, inkG = 0, inkB = 0, inkCount = 0;
    let minInkY = sh, maxInkY = 0;
    const runLengths = [];

    for (let py = 0; py < sh; py++) {
      let curRun = 0;
      const rowOff = py * sw;
      for (let px = 0; px < sw; px++) {
        const i = rowOff + px;
        if (dists[i] >= inkThresh) {
          const idx = i * 4;
          inkR += data[idx]; inkG += data[idx + 1]; inkB += data[idx + 2];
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

    let fgColor;
    if (inkCount < 6 || maxDist < 40) {
      const luma = 0.299 * bgAvg[0] + 0.587 * bgAvg[1] + 0.114 * bgAvg[2];
      fgColor = luma > 135 ? '#111113' : '#f4f4f5';
    } else {
      fgColor = rgbToHex(inkR / inkCount, inkG / inkCount, inkB / inkCount);
    }

    const glyphH = maxInkY > minInkY ? (maxInkY - minInkY + 1) : Math.round(sh * 0.68);
    const fontSize = Math.max(10, Math.min(180, Math.round(glyphH * 1.18)));

    let isBold = false;
    if (runLengths.length > 4) {
      runLengths.sort((a, b) => a - b);
      const medRun = runLengths[Math.floor(runLengths.length * 0.5)];
      isBold = (medRun / Math.max(8, glyphH)) > 0.15;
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
      if (edgeInk / Math.max(1, inkCount) > 0.36) fontFamily = 'serif';
    }

    return {
      bgTop: `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`,
      bgBot: `rgb(${bg.bottom[0]}, ${bg.bottom[1]}, ${bg.bottom[2]})`,
      fgColor,
      fontSize,
      isBold,
      fontFamily
    };
  }

  function openTextEditorForBox(x, y, w, h, prefillText) {
    const clean = renderCleanCanvasForAnalysis();
    const style = analyzeTextStyle(clean, x, y, w, h);

    pendingTextRect = { x, y, w, h, bgTop: style.bgTop, bgBot: style.bgBot };
    fontSizeInput.value = style.fontSize;
    textColorInput.value = style.fgColor;
    fontFamilySelect.value = style.fontFamily;
    textBold = style.isBold;
    textItalic = false;
    boldToggleBtn.classList.toggle('active', textBold);
    italicToggleBtn.classList.toggle('active', textItalic);
    textAlignSelect.value = 'left';

    textInput.value = prefillText || '';
    textBar.style.display = 'flex';
    textInput.focus();
    if (prefillText) textInput.select();

    setStatus(`Otomatik eşleşti: ${style.fontSize}px • ${style.isBold ? 'Kalın' : 'Normal'} • ${style.fgColor}`);
    render();
  }

  // =========================================================================
  // POINTER INTERACTION
  // =========================================================================
  function getPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (canvas.width / rect.width),
      y: (ev.clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function scaledStrokeSize() {
    const scale = Math.max(1, Math.min(canvas.width, canvas.height) / 900);
    return Math.round(strokeSize * scale);
  }

  function findHitTextRegion(p) {
    let best = null, bestArea = Infinity;
    for (const r of detectedTextRegions) {
      if (p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height) {
        const area = r.width * r.height;
        if (area < bestArea) { best = r; bestArea = area; }
      }
    }
    return best;
  }

  canvas.addEventListener('pointerdown', ev => {
    if (!sourceCanvas) return;
    canvas.setPointerCapture(ev.pointerId);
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
    if (tool === 'brush') currentOp = { kind: 'redact', type: 'brush', size: scaledStrokeSize(), points: [p] };
    else if (tool === 'lasso') currentOp = { kind: 'redact', type: 'lasso', points: [p] };
    else if (tool === 'ellipse') currentOp = { kind: 'redact', type: 'ellipse', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    else if (tool === 'rect') currentOp = { kind: 'redact', type: 'rect', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    else if (tool === 'arrow') currentOp = { kind: 'annotate', type: 'arrow', color: drawColor, size: Math.max(4, Math.round(scaledStrokeSize() * 0.25)), x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    else if (tool === 'highlight') currentOp = { kind: 'annotate', type: 'highlight', color: drawColor, size: scaledStrokeSize(), points: [p] };
    else if (tool === 'move' || tool === 'text' || tool === 'crop') {
      currentOp = { kind: 'select', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    }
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
    if (currentOp.points) currentOp.points.push(p);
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

    if (currentOp.kind === 'redact' || currentOp.kind === 'annotate') {
      if (currentOp.type === 'arrow') {
        const dist = Math.hypot(currentOp.x1 - currentOp.x0, currentOp.y1 - currentOp.y0);
        if (dist < 8) { currentOp = null; render(); return; }
      }
      ops.push(currentOp);
      redoStack = [];
      currentOp = null;
      textRegionsDirty = true;
      render();
    } else if (currentOp.kind === 'select') {
      const x = Math.round(Math.min(currentOp.x0, currentOp.x1));
      const y = Math.round(Math.min(currentOp.y0, currentOp.y1));
      const w = Math.round(Math.abs(currentOp.x1 - currentOp.x0));
      const h = Math.round(Math.abs(currentOp.y1 - currentOp.y0));
      const tapPoint = pointerStart || { x, y };
      currentOp = null;

      if (tool === 'text' && w < 10 && h < 10) {
        const hit = findHitTextRegion(tapPoint);
        if (hit) {
          openTextEditorForBox(hit.x, hit.y, hit.width, hit.height, hit.text);
          return;
        }
        render();
        return;
      }

      if (w < 6 || h < 6) { render(); return; }

      if (tool === 'move') {
        const clean = renderCleanCanvasForAnalysis();
        const patchCanvas = document.createElement('canvas');
        patchCanvas.width = w;
        patchCanvas.height = h;
        patchCanvas.getContext('2d').drawImage(clean, x, y, w, h, 0, 0, w, h);
        const bg = sampleTopBottomBg(clean, x, y, w, h);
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
        openTextEditorForBox(x, y, w, h, '');
      } else if (tool === 'crop') {
        const cx = Math.max(0, x);
        const cy = Math.max(0, y);
        const cw = Math.min(canvas.width - cx, w);
        const ch = Math.min(canvas.height - cy, h);
        if (cw < 6 || ch < 6) { render(); return; }
        pendingCropRect = { x: cx, y: cy, w: cw, h: ch };
        cropInfo.textContent = `${cw} × ${ch} px`;
        cropBar.style.display = 'flex';
        setStatus(`Alan seçildi (${cw}×${ch}) — ayrı kaydedin, paylaşın veya kırpın`);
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
      italic: textItalic,
      align: textAlignSelect.value,
      fgColor: textColorInput.value
    });
    redoStack = [];
    textRegionsDirty = true;
    closeTextBar();
    render();
    setStatus('Metin görsele uygulandı');
  });

  cancelTextBtn.addEventListener('click', () => { closeTextBar(); render(); });
  cancelCropBtn.addEventListener('click', () => { closeCropBar(); render(); });

  function buildCroppedCanvas() {
    if (!pendingCropRect || !sourceCanvas) return null;
    const clean = renderCleanCanvasForAnalysis();
    const { x, y, w, h } = pendingCropRect;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d').drawImage(clean, x, y, w, h, 0, 0, w, h);
    return out;
  }

  saveCropBtn.addEventListener('click', () => { if (pendingCropRect) openExportModal('crop'); });
  shareCropBtn.addEventListener('click', async () => {
    const cropped = buildCroppedCanvas();
    if (cropped) await exportAndDeliver(cropped, originalMime, 0.92, `${originalBaseName}_parca`, 'share');
  });

  applyCropBtn.addEventListener('click', () => {
    const cropped = buildCroppedCanvas();
    if (!cropped) return;
    const snap = { kind: 'cropSnapshot', prevCanvas: cloneCanvas(sourceCanvas), prevOps: ops.slice() };
    sourceCanvas = cropped;
    canvas.width = cropped.width;
    canvas.height = cropped.height;
    ops = [snap];
    redoStack = [];
    textRegionsDirty = true;
    closeCropBar();
    applyZoom();
    updateMeta();
    render();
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
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = s.size ? s.size / 2 : 0;
      return { x: minX - pad, y: minY - pad, w: Math.max(1, maxX - minX + pad * 2), h: Math.max(1, maxY - minY + pad * 2) };
    }
    return {
      x: Math.min(s.x0, s.x1),
      y: Math.min(s.y0, s.y1),
      w: Math.max(1, Math.abs(s.x1 - s.x0)),
      h: Math.max(1, Math.abs(s.y1 - s.y0))
    };
  }

  function applyBrushRedact(s, style) {
    if (!s.points || !s.points.length) return;
    if (style === 'solid' || style === 'smart') {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = s.size;
      if (style === 'solid') {
        ctx.strokeStyle = '#09090b';
        ctx.fillStyle = '#09090b';
      } else {
        const b = shapeBounds(s);
        const bg = sampleTopBottomBg(sourceCanvas, b.x, b.y, b.w, b.h);
        const col = `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`;
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
      }
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x, s.points[0].y, s.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Mosaic or Blur brush via offscreen stroke mask
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = canvas.width;
    maskCanvas.height = canvas.height;
    const mctx = maskCanvas.getContext('2d');
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';
    mctx.lineWidth = s.size;
    mctx.strokeStyle = '#ffffff';
    mctx.fillStyle = '#ffffff';
    if (s.points.length === 1) {
      mctx.beginPath();
      mctx.arc(s.points[0].x, s.points[0].y, s.size / 2, 0, Math.PI * 2);
      mctx.fill();
    } else {
      mctx.beginPath();
      mctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) mctx.lineTo(s.points[i].x, s.points[i].y);
      mctx.stroke();
    }

    const fxCanvas = document.createElement('canvas');
    fxCanvas.width = canvas.width;
    fxCanvas.height = canvas.height;
    const fctx = fxCanvas.getContext('2d');
    if (style === 'mosaic') {
      const scale = 0.055;
      const tmp = document.createElement('canvas');
      tmp.width = Math.max(1, Math.floor(canvas.width * scale));
      tmp.height = Math.max(1, Math.floor(canvas.height * scale));
      tmp.getContext('2d').drawImage(sourceCanvas, 0, 0, tmp.width, tmp.height);
      fctx.imageSmoothingEnabled = false;
      fctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
    } else {
      const blurPx = Math.max(10, Math.round(Math.min(canvas.width, canvas.height) * 0.02));
      fctx.filter = `blur(${blurPx}px)`;
      fctx.drawImage(sourceCanvas, 0, 0);
      fctx.filter = 'none';
    }
    fctx.globalCompositeOperation = 'destination-in';
    fctx.drawImage(maskCanvas, 0, 0);
    ctx.drawImage(fxCanvas, 0, 0);
  }

  function applyRedactFill(s, style) {
    if (s.type === 'brush') {
      applyBrushRedact(s, style);
      return;
    }
    ctx.save();
    traceShape(ctx, s);
    ctx.clip();

    if (style === 'solid') {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (style === 'smart') {
      const b = shapeBounds(s);
      const bg = sampleTopBottomBg(sourceCanvas, b.x, b.y, b.w, b.h);
      fillGradientRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4,
        `rgb(${bg.top[0]}, ${bg.top[1]}, ${bg.top[2]})`,
        `rgb(${bg.bottom[0]}, ${bg.bottom[1]}, ${bg.bottom[2]})`
      );
    } else if (style === 'mosaic') {
      const scale = 0.055;
      const tmp = document.createElement('canvas');
      tmp.width = Math.max(1, Math.floor(canvas.width * scale));
      tmp.height = Math.max(1, Math.floor(canvas.height * scale));
      tmp.getContext('2d').drawImage(sourceCanvas, 0, 0, tmp.width, tmp.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
    } else if (style === 'blur') {
      const blurPx = Math.max(10, Math.round(Math.min(canvas.width, canvas.height) * 0.02));
      ctx.filter = `blur(${blurPx}px)`;
      ctx.drawImage(sourceCanvas, 0, 0);
      ctx.filter = 'none';
    }
    ctx.restore();
  }

  function drawAnnotateOp(op) {
    ctx.save();
    if (op.type === 'arrow') {
      const dx = op.x1 - op.x0;
      const dy = op.y1 - op.y0;
      const angle = Math.atan2(dy, dx);
      const headLen = Math.max(16, op.size * 3.4);

      ctx.strokeStyle = op.color;
      ctx.fillStyle = op.color;
      ctx.lineWidth = op.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Shaft slightly recessed so arrowhead tip is crisp
      const endX = op.x1 - Math.cos(angle) * (headLen * 0.55);
      const endY = op.y1 - Math.sin(angle) * (headLen * 0.55);
      ctx.beginPath();
      ctx.moveTo(op.x0, op.y0);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Solid arrowhead triangle
      ctx.beginPath();
      ctx.moveTo(op.x1, op.y1);
      ctx.lineTo(op.x1 - headLen * Math.cos(angle - Math.PI / 6.5), op.y1 - headLen * Math.sin(angle - Math.PI / 6.5));
      ctx.lineTo(op.x1 - headLen * Math.cos(angle + Math.PI / 6.5), op.y1 - headLen * Math.sin(angle + Math.PI / 6.5));
      ctx.closePath();
      ctx.fill();
    } else if (op.type === 'highlight' && op.points && op.points.length) {
      ctx.globalAlpha = 0.36;
      ctx.strokeStyle = op.color;
      ctx.fillStyle = op.color;
      ctx.lineWidth = op.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (op.points.length === 1) {
        ctx.beginPath();
        ctx.arc(op.points[0].x, op.points[0].y, op.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(op.points[0].x, op.points[0].y);
        for (let i = 1; i < op.points.length; i++) ctx.lineTo(op.points[i].x, op.points[i].y);
        ctx.stroke();
      }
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

  function drawTextOp(op) {
    fillGradientRect(op.x, op.y, op.w, op.h, op.bgTop, op.bgBot);
    ctx.save();
    ctx.fillStyle = op.fgColor;
    const styleStr = op.italic ? 'italic ' : '';
    const weightStr = op.bold ? '700 ' : '400 ';
    ctx.font = `${styleStr}${weightStr}${op.fontSize}px ${fontStack(op.fontFamily)}`;
    ctx.textBaseline = 'middle';
    const align = op.align || 'left';
    ctx.textAlign = align;
    let tx = op.x + 4;
    if (align === 'center') tx = op.x + op.w / 2;
    else if (align === 'right') tx = op.x + op.w - 4;
    ctx.fillText(op.text, tx, op.y + op.h / 2);
    ctx.restore();
  }

  function render() {
    if (!sourceCanvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (peekingOriginal) { ctx.drawImage(sourceCanvas, 0, 0); return; }
    const style = styleSelect.value;

    const redactOps = ops.filter(o => o.kind === 'redact');
    if (currentOp && currentOp.kind === 'redact') redactOps.push(currentOp);

    const shapeRedacts = redactOps.filter(s => s.type !== 'brush');
    if (invertMode && shapeRedacts.length > 0) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.beginPath();
      shapeRedacts.forEach(s => {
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
      redactOps.filter(s => s.type === 'brush').forEach(s => applyRedactFill(s, style));
    } else {
      ctx.drawImage(sourceCanvas, 0, 0);
      redactOps.forEach(s => applyRedactFill(s, style));
    }

    const editOps = ops.filter(o => o.kind === 'move' || o.kind === 'text' || o.kind === 'annotate');
    if (activeMovePatch) editOps.push(activeMovePatch);
    if (currentOp && currentOp.kind === 'annotate') editOps.push(currentOp);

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
        drawTextOp(op);
      } else if (op.kind === 'annotate') {
        drawAnnotateOp(op);
      }
    }

    if (tool === 'text' && detectedTextRegions.length > 0) {
      ctx.save();
      ctx.lineWidth = Math.max(1.5, canvas.width / 600);
      for (const r of detectedTextRegions) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
        ctx.fillRect(r.x, r.y, r.width, r.height);
        ctx.strokeRect(r.x, r.y, r.width, r.height);
      }
      ctx.restore();
    }

    if (pendingTextRect) {
      if (textInput.value.length > 0) {
        drawTextOp({
          x: pendingTextRect.x, y: pendingTextRect.y, w: pendingTextRect.w, h: pendingTextRect.h,
          bgTop: pendingTextRect.bgTop, bgBot: pendingTextRect.bgBot,
          text: textInput.value,
          fontSize: parseInt(fontSizeInput.value, 10) || 24,
          fontFamily: fontFamilySelect.value,
          bold: textBold, italic: textItalic,
          align: textAlignSelect.value,
          fgColor: textColorInput.value
        });
      }
      ctx.save();
      ctx.strokeStyle = '#10b981';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = Math.max(2, canvas.width / 350);
      ctx.strokeRect(pendingTextRect.x, pendingTextRect.y, pendingTextRect.w, pendingTextRect.h);
      ctx.restore();
    }

    if (pendingCropRect) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(0, 0, canvas.width, pendingCropRect.y);
      ctx.fillRect(0, pendingCropRect.y + pendingCropRect.h, canvas.width, canvas.height - (pendingCropRect.y + pendingCropRect.h));
      ctx.fillRect(0, pendingCropRect.y, pendingCropRect.x, pendingCropRect.h);
      ctx.fillRect(pendingCropRect.x + pendingCropRect.w, pendingCropRect.y, canvas.width - (pendingCropRect.x + pendingCropRect.w), pendingCropRect.h);
      ctx.strokeStyle = '#10b981';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = Math.max(2, canvas.width / 350);
      ctx.strokeRect(pendingCropRect.x, pendingCropRect.y, pendingCropRect.w, pendingCropRect.h);
      ctx.restore();
    }

    if (currentOp && currentOp.kind !== 'annotate' && currentOp.type !== 'brush') {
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
  }

  // =========================================================================
  // MULTI-FORMAT & MULTI-PAGE PDF ENCODERS (100% OFFLINE)
  // =========================================================================
  function encodeBmpBlob(srcCanvas) {
    const w = srcCanvas.width, h = srcCanvas.height;
    const pixels = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const rowStride = (w * 3 + 3) & ~3;
    const imgSize = rowStride * h;
    const fileSize = 54 + imgSize;
    const buf = new ArrayBuffer(fileSize);
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);

    u8[0] = 0x42; u8[1] = 0x4d;
    dv.setUint32(2, fileSize, true);
    dv.setUint32(10, 54, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, w, true);
    dv.setInt32(22, h, true);
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 24, true);
    dv.setUint32(34, imgSize, true);

    for (let y = 0; y < h; y++) {
      const dstRow = 54 + (h - 1 - y) * rowStride;
      const srcRow = y * w * 4;
      for (let x = 0; x < w; x++) {
        const s = srcRow + x * 4;
        const d = dstRow + x * 3;
        u8[d] = pixels[s + 2];
        u8[d + 1] = pixels[s + 1];
        u8[d + 2] = pixels[s];
      }
    }
    return new Blob([buf], { type: 'image/bmp' });
  }

  async function encodeIcoBlob(srcCanvas) {
    const size = 256;
    const icoCanvas = document.createElement('canvas');
    icoCanvas.width = size;
    icoCanvas.height = size;
    const ictx = icoCanvas.getContext('2d');
    const scale = Math.min(size / srcCanvas.width, size / srcCanvas.height);
    const dw = Math.round(srcCanvas.width * scale);
    const dh = Math.round(srcCanvas.height * scale);
    ictx.drawImage(srcCanvas, (size - dw) >> 1, (size - dh) >> 1, dw, dh);

    const pngBlob = await new Promise(r => icoCanvas.toBlob(r, 'image/png'));
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

    const buf = new ArrayBuffer(22 + pngBytes.length);
    const dv = new DataView(buf);
    dv.setUint16(2, 1, true);
    dv.setUint16(4, 1, true);
    dv.setUint16(10, 1, true);
    dv.setUint16(12, 32, true);
    dv.setUint32(14, pngBytes.length, true);
    dv.setUint32(18, 22, true);
    new Uint8Array(buf, 22).set(pngBytes);
    return new Blob([buf], { type: 'image/x-icon' });
  }

  async function encodeMultiPagePdfBlob(canvases, quality) {
    const enc = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let len = 0;
    const pushStr = s => { const b = enc.encode(s); parts.push(b); len += b.length; };
    const pushBytes = b => { parts.push(b); len += b.length; };

    // Prepare JPEG streams for each page
    const pages = [];
    for (const src of canvases) {
      const flat = document.createElement('canvas');
      flat.width = src.width;
      flat.height = src.height;
      const fctx = flat.getContext('2d');
      fctx.fillStyle = '#ffffff';
      fctx.fillRect(0, 0, flat.width, flat.height);
      fctx.drawImage(src, 0, 0);
      const jpegBlob = await new Promise(r => flat.toBlob(r, 'image/jpeg', quality));
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const maxPt = 595.28;
      const scale = Math.min(1, maxPt / flat.width);
      pages.push({
        w: flat.width,
        h: flat.height,
        ptW: +(flat.width * scale).toFixed(2),
        ptH: +(flat.height * scale).toFixed(2),
        jpegBytes
      });
    }

    // Object IDs: 1 = Catalog, 2 = Pages, then per page i: pageObj=3+3i, imgObj=4+3i, contentObj=5+3i
    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    offsets.push(len);
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    const kidsRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    offsets.push(len);
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pages.length} >>\nendobj\n`);

    pages.forEach((p, i) => {
      const pageId = 3 + i * 3;
      const imgId = 4 + i * 3;
      const contentId = 5 + i * 3;

      offsets.push(len);
      pushStr(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.ptW} ${p.ptH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`);

      offsets.push(len);
      pushStr(`${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`);
      pushBytes(p.jpegBytes);
      pushStr('\nendstream\nendobj\n');

      const contentStream = `q\n${p.ptW} 0 0 ${p.ptH} 0 0 cm\n/Im0 Do\nQ\n`;
      offsets.push(len);
      pushStr(`${contentId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);
    });

    const xrefStart = len;
    pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (let i = 1; i < offsets.length; i++) {
      pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    }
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
      targetCanvas.width = srcCanvas.width;
      targetCanvas.height = srcCanvas.height;
      const tctx = targetCanvas.getContext('2d');
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      tctx.drawImage(srcCanvas, 0, 0);
    }

    const blob = await new Promise(resolve => targetCanvas.toBlob(resolve, mime, quality));
    if (blob) return blob;
    return new Promise(resolve => srcCanvas.toBlob(resolve, 'image/png'));
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve((fr.result || '').toString().split(',')[1] || '');
      fr.onerror = () => reject(new Error('Veri dönüştürülemedi'));
      fr.readAsDataURL(blob);
    });
  }

  // =========================================================================
  // DELIVER (DIRECT SHARE OR SAVE)
  // =========================================================================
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
      if (!silent) setStatus('Bu ortamda doğrudan paylaşım desteklenmiyor; Kaydet ile indirebilirsiniz');
      return false;
    }

    // SAVE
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
        const savedPath = await window.__TAURI_INTERNALS__.invoke('save_image_bytes', {
          imageBase64: b64,
          filename
        });
        if (!silent) setStatus(`Kaydedildi: ${savedPath}`);
        return true;
      } catch (_) {}
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    if (!silent) setStatus(`İndirildi: ${filename}`);
    return true;
  }

  async function exportAndDeliver(targetCanvas, requestedMime, quality, baseName, action) {
    const resolvedMime = requestedMime === 'same' ? originalMime : requestedMime;
    const ext = MIME_TO_EXT[resolvedMime] || 'png';
    const safeBase = (baseName || 'veilshot_clean').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_') || 'veilshot_clean';
    const filename = `${safeBase}.${ext}`;

    setStatus(action === 'share' ? 'Paylaşım hazırlanıyor...' : 'Dosya hazırlanıyor...');
    const blob = await encodeCanvasToBlob(targetCanvas, resolvedMime, quality);
    if (!blob) { setStatus('Dosya oluşturulamadı'); return; }
    await deliverBlob(blob, resolvedMime, filename, action, false);
  }

  shareBtn.addEventListener('click', async () => {
    if (!sourceCanvas) return;
    commitMovePatch();
    closeTextBar();
    const clean = renderCleanCanvasForAnalysis();
    const chosenFmt = exportFormatSelect.value;
    const q = (parseInt(exportQualityInput.value, 10) || 92) / 100;
    await exportAndDeliver(clean, chosenFmt, q, `${originalBaseName}_clean`, 'share');
  });

  // Export Modal
  function updateExportModalUI() {
    const val = exportFormatSelect.value;
    const resolved = val === 'same' ? originalMime : val;
    const needsQuality = resolved === 'image/jpeg' || resolved === 'image/webp' || resolved === 'application/pdf';
    qualityField.style.display = needsQuality ? 'flex' : 'none';
    qualityVal.textContent = `${exportQualityInput.value}%`;
    exportHint.textContent = resolved === 'application/pdf'
      ? 'Görsel tek sayfalık temiz PDF belgesi olarak kaydedilir.'
      : 'EXIF, GPS ve cihaz meta verileri otomatik olarak temizlenir.';
  }

  function openExportModal(mode) {
    if (!sourceCanvas) return;
    commitMovePatch();
    closeTextBar();
    exportTargetMode = mode;
    exportModalTitle.textContent = mode === 'crop' ? 'Seçili Parçayı Kaydet' : 'Görseli Kaydet';
    exportNameInput.value = mode === 'crop' ? `${originalBaseName}_parca` : `${originalBaseName}_clean`;
    updateExportModalUI();
    exportModal.classList.add('open');
  }

  function closeExportModal() {
    exportModal.classList.remove('open');
  }

  downloadBtn.addEventListener('click', () => openExportModal('full'));
  closeExportModalBtn.addEventListener('click', closeExportModal);
  exportModal.addEventListener('click', e => { if (e.target === exportModal) closeExportModal(); });
  exportFormatSelect.addEventListener('change', updateExportModalUI);
  exportQualityInput.addEventListener('input', updateExportModalUI);

  async function runModalExport(action) {
    const targetCanvas = exportTargetMode === 'crop' ? buildCroppedCanvas() : renderCleanCanvasForAnalysis();
    if (!targetCanvas) { closeExportModal(); return; }
    const fmt = exportFormatSelect.value;
    const q = (parseInt(exportQualityInput.value, 10) || 92) / 100;
    const name = exportNameInput.value.trim() || 'veilshot_clean';
    closeExportModal();
    await exportAndDeliver(targetCanvas, fmt, q, name, action);
  }

  modalSaveBtn.addEventListener('click', () => runModalExport('save'));
  modalShareBtn.addEventListener('click', () => runModalExport('share'));

  // =========================================================================
  // BATCH PROCESSING MODAL (Multi-file EXIF Strip, Convert & Multi-Page PDF)
  // =========================================================================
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
    batchCountText.textContent = batchFiles.length
      ? `${batchFiles.length} görsel seçildi`
      : 'Henüz görsel seçilmedi';
    batchFileList.innerHTML = '';
    batchFileList.classList.toggle('has-items', batchFiles.length > 0);
    batchFiles.forEach(f => {
      const row = document.createElement('div');
      row.className = 'batch-item';
      const kb = Math.max(1, Math.round(f.size / 1024));
      row.innerHTML = `<span>${f.name.replace(/[<>&]/g, '')}</span><span>${kb} KB</span>`;
      batchFileList.appendChild(row);
    });
    updateBatchUI();
  }

  function openBatchModal() {
    updateBatchUI();
    batchModal.classList.add('open');
  }

  function closeBatchModal() {
    batchModal.classList.remove('open');
  }

  batchBtn.addEventListener('click', openBatchModal);
  closeBatchModalBtn.addEventListener('click', closeBatchModal);
  batchModal.addEventListener('click', e => { if (e.target === batchModal) closeBatchModal(); });
  batchFormatSelect.addEventListener('change', updateBatchUI);
  batchQualityInput.addEventListener('input', updateBatchUI);

  batchFileInput.addEventListener('change', e => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length) {
      batchFiles = list;
      renderBatchList();
    }
    batchFileInput.value = '';
  });

  async function runBatch(action) {
    if (!batchFiles.length) return;
    const fmt = batchFormatSelect.value;
    const q = (parseInt(batchQualityInput.value, 10) || 90) / 100;
    const maxW = parseInt(batchResizeSelect.value, 10) || 0;

    batchRunBtn.disabled = true;
    batchSharePdfBtn.disabled = true;

    try {
      if (fmt === 'application/pdf') {
        const canvases = [];
        for (let i = 0; i < batchFiles.length; i++) {
          batchStatusText.textContent = `PDF için hazırlanıyor: ${i + 1} / ${batchFiles.length}...`;
          canvases.push(await decodeBlobToCanvas(batchFiles[i], maxW));
        }
        const pdfBlob = await encodeMultiPagePdfBlob(canvases, q);
        const ts = Math.floor(Date.now() / 1000);
        const filename = `veilshot_toplu_${ts}.pdf`;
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

  // Init drawBar for default brush tool
  updateDrawBar();
})();
