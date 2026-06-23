/**
 * main.js
 * Controller utama aplikasi STEGACODEC
 * Mengelola UI, tab navigation, dan integrasi dengan algoritma codec
 */

import {
  rleEncode, rleDecode, grayscaleToImageData,
  huffmanEncode, drawHuffmanTree,
  lsbEncodeImage, lsbDecodeImage, getImageCapacity, createLSBVisualization
} from './image-codec.js';

import {
  parseWAV, buildWAV,
  processMusLaw, deltaEncode, deltaDecode,
  lsbEncodeAudio, lsbDecodeAudio, getAudioCapacity,
  drawWaveform, drawSpectrum
} from './audio-codec.js';

import {
  extractFrames, compressFrameDCT, computeFrameDiff,
  drawMotionVectors, lsbEncodeFrame, lsbDecodeFrame,
  getFrameCapacity, drawHistogram, drawMacroblockAnalysis
} from './video-codec.js';

// ============================================================
// APP STATE
// ============================================================

const state = {
  activeTab: 'image',
  image: {
    file: null, imageData: null, originalImageData: null,
    compressAlgo: 'rle', stegAction: 'encode',
    rleResult: null, huffmanResult: null,
    processedImageData: null
  },
  audio: {
    file: null, samples: null, sampleRate: 44100,
    bitsPerSample: 16, channels: 1,
    compressAlgo: 'mulaw', stegAction: 'encode',
    processedSamples: null
  },
  video: {
    file: null, videoEl: null, frames: [],
    selectedFrame: 0, stegAction: 'encode',
    compressResult: null, diffResult: null
  }
};

// ============================================================
// TOAST SYSTEM
// ============================================================

function showToast(message, type = 'info', duration = 4000) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };

  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || 'ℹ️'}</span>
    <span class="toast-text">${message}</span>
  `;

  container.appendChild(toast);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => toast.classList.add('show'));
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 400);
  }, duration);
}

// ============================================================
// TAB NAVIGATION
// ============================================================

function switchTab(tab) {
  state.activeTab = tab;

  document.querySelectorAll('.media-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tab);
  });

  document.querySelectorAll('.tab-content').forEach(c => {
    c.classList.toggle('active', c.id === `tab-${tab}`);
    c.style.display = c.id === `tab-${tab}` ? 'block' : 'none';
  });
}

// ============================================================
// FILE UPLOAD HANDLER
// ============================================================

function setupDropZone(dropZoneId, fileInputId, accept, onFile) {
  const dropZone = document.getElementById(dropZoneId);
  const fileInput = document.getElementById(fileInputId);

  if (!dropZone || !fileInput) return;

  fileInput.accept = accept;
  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('dragover', e => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
  });

  fileInput.addEventListener('change', e => {
    if (e.target.files[0]) onFile(e.target.files[0]);
  });
}

function updateDropZoneUI(dropZoneId, file) {
  const dz = document.getElementById(dropZoneId);
  if (!dz) return;
  dz.classList.toggle('has-file', !!file);
  const title = dz.querySelector('.drop-zone-title');
  const hint = dz.querySelector('.drop-zone-hint');
  if (title) title.textContent = file ? `📂 ${file.name}` : 'Klik atau drag file ke sini';
  if (hint) hint.textContent = file
    ? `${(file.size / 1024).toFixed(1)} KB`
    : 'Mendukung format yang diperlukan';
}

// ============================================================
// IMAGE TAB
// ============================================================

function initImageTab() {
  // Algorithm selector
  document.querySelectorAll('#tab-image .algo-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#tab-image .algo-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.image.compressAlgo = btn.dataset.algo;
      updateAlgoInfo('image', btn.dataset.algo);
      if (state.image.imageData) runImageCompress();
    });
  });

  // Action toggle
  document.querySelectorAll('#tab-image .action-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#tab-image .action-toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.image.stegAction = btn.dataset.action;
      updateImageStegUI();
    });
  });

  // Drop zone
  setupDropZone('img-dropzone', 'img-file-input', 'image/png,image/jpeg,image/webp', handleImageFile);

  // Char counter
  const msgInput = document.getElementById('img-steg-message');
  if (msgInput) {
    msgInput.addEventListener('input', () => {
      const cap = state.image.imageData ? getImageCapacity(state.image.imageData) : 0;
      document.getElementById('img-char-count').textContent =
        `${msgInput.value.length} / ${cap} karakter`;
    });
  }

  // Compress button
  document.getElementById('btn-img-compress')?.addEventListener('click', runImageCompress);

  // Steg encode button
  document.getElementById('btn-img-steg-encode')?.addEventListener('click', runImageStegEncode);

  // Steg decode button
  document.getElementById('btn-img-steg-decode')?.addEventListener('click', runImageStegDecode);

  // Download buttons
  document.getElementById('btn-img-download')?.addEventListener('click', () => downloadCanvas('img-result-canvas', 'compressed_image.png'));
  document.getElementById('btn-img-steg-download')?.addEventListener('click', () => downloadCanvas('img-steg-canvas', 'steg_image.png'));
}

function handleImageFile(file) {
  state.image.file = file;
  updateDropZoneUI('img-dropzone', file);

  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      state.image.imageData = ctx.getImageData(0, 0, img.width, img.height);
      state.image.originalImageData = state.image.imageData;

      // Show preview
      const previewCanvas = document.getElementById('img-preview-canvas');
      if (previewCanvas) {
        previewCanvas.width = img.width;
        previewCanvas.height = img.height;
        previewCanvas.getContext('2d').drawImage(img, 0, 0);
        previewCanvas.style.display = 'block';
        document.getElementById('img-preview-placeholder')?.style.setProperty('display', 'none');
      }

      // Update file info
      document.getElementById('img-file-info')?.setAttribute('style', 'display:flex');
      document.getElementById('img-file-size').textContent = `${(file.size / 1024).toFixed(1)} KB`;
      document.getElementById('img-dimensions').textContent = `${img.width} × ${img.height} px`;

      // Update capacity
      const cap = getImageCapacity(state.image.imageData);
      document.getElementById('img-capacity').textContent = `${cap} karakter`;
      const msgInput = document.getElementById('img-steg-message');
      if (msgInput) {
        document.getElementById('img-char-count').textContent = `${msgInput.value.length} / ${cap} karakter`;
      }

      showToast(`Gambar dimuat: ${img.width}×${img.height}px`, 'success');
      runImageCompress(); // auto compress
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function runImageCompress() {
  if (!state.image.imageData) return;

  const algo = state.image.compressAlgo;
  const resultCanvas = document.getElementById('img-result-canvas');
  if (!resultCanvas) return;

  resultCanvas.style.display = 'block';
  document.getElementById('img-result-placeholder')?.style.setProperty('display', 'none');

  try {
    if (algo === 'rle') {
      const result = rleEncode(state.image.imageData);
      state.image.rleResult = result;

      const ctx = resultCanvas.getContext('2d');
      resultCanvas.width = state.image.imageData.width;
      resultCanvas.height = state.image.imageData.height;

      const gray = rleDecode(result.encoded, state.image.imageData.width, state.image.imageData.height);
      const imgData = grayscaleToImageData(gray, state.image.imageData.width, state.image.imageData.height, ctx);
      ctx.putImageData(imgData, 0, 0);

      updateImageStats({
        'img-stat-original': formatBytes(result.originalSize),
        'img-stat-compressed': formatBytes(result.encodedSize),
        'img-stat-ratio': `${result.ratio}%`,
        'img-stat-algo': 'RLE'
      });
      updateProgressBar('img-compression-bar', Math.max(0, result.ratio));
      hideHuffmanTree();

    } else if (algo === 'huffman') {
      const result = huffmanEncode(state.image.imageData);
      state.image.huffmanResult = result;

      // Display original as result (Huffman is lossless, visualization shows stats)
      const ctx = resultCanvas.getContext('2d');
      resultCanvas.width = state.image.imageData.width;
      resultCanvas.height = state.image.imageData.height;
      ctx.putImageData(state.image.imageData, 0, 0);

      updateImageStats({
        'img-stat-original': `${result.originalSize} bits`,
        'img-stat-compressed': `${result.encodedSize} bits`,
        'img-stat-ratio': `${result.ratio}%`,
        'img-stat-algo': 'Huffman'
      });
      updateProgressBar('img-compression-bar', Math.max(0, result.ratio));

      // Show Huffman tree
      showHuffmanTree(result);

    } else if (algo === 'dct') {
      // Simple DCT simulation for image
      const { reconstructedImageData, ratio, psnr, originalSize, compressedSize } = compressFrameDCT(state.image.imageData, 2);

      const ctx = resultCanvas.getContext('2d');
      resultCanvas.width = state.image.imageData.width;
      resultCanvas.height = state.image.imageData.height;
      ctx.putImageData(reconstructedImageData, 0, 0);

      updateImageStats({
        'img-stat-original': formatBytes(originalSize),
        'img-stat-compressed': formatBytes(compressedSize),
        'img-stat-ratio': `${ratio}%`,
        'img-stat-algo': `DCT (PSNR: ${psnr} dB)`
      });
      updateProgressBar('img-compression-bar', Math.max(0, parseFloat(ratio)));
      hideHuffmanTree();
    }

    showToast('Kompresi berhasil!', 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

function updateImageStats(stats) {
  for (const [id, val] of Object.entries(stats)) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }
}

function updateProgressBar(id, value) {
  const bar = document.getElementById(id);
  if (bar) bar.style.width = `${Math.min(100, Math.max(0, value))}%`;
}

function showHuffmanTree(result) {
  const wrapper = document.getElementById('huffman-tree-wrapper');
  if (!wrapper) return;
  wrapper.style.display = 'block';

  const canvas = document.getElementById('huffman-canvas');
  canvas.width = canvas.parentElement.clientWidth || 600;
  canvas.height = 220;

  drawHuffmanTree(canvas, result.tree, result.codebook);

  document.getElementById('huffman-avg-len').textContent = result.avgCodeLen;
  document.getElementById('huffman-symbols').textContent = result.uniqueSymbols;
  document.getElementById('huffman-bits-preview').innerHTML = formatBitString(result.encodedBits);
}

function hideHuffmanTree() {
  const wrapper = document.getElementById('huffman-tree-wrapper');
  if (wrapper) wrapper.style.display = 'none';
}

function formatBitString(bits) {
  return bits.split('').map(b =>
    `<span class="bit-${b}">${b}</span>`
  ).join('');
}

function updateImageStegUI() {
  const encodePanel = document.getElementById('img-steg-encode-panel');
  const decodePanel = document.getElementById('img-steg-decode-panel');
  if (encodePanel) encodePanel.style.display = state.image.stegAction === 'encode' ? 'block' : 'none';
  if (decodePanel) decodePanel.style.display = state.image.stegAction === 'decode' ? 'block' : 'none';
}

function runImageStegEncode() {
  if (!state.image.imageData) {
    showToast('Harap upload gambar terlebih dahulu!', 'warning');
    return;
  }
  const msg = document.getElementById('img-steg-message')?.value?.trim();
  if (!msg) {
    showToast('Harap masukkan pesan rahasia!', 'warning');
    return;
  }

  try {
    const stegData = lsbEncodeImage(state.image.imageData, msg);
    state.image.processedImageData = stegData;

    const canvas = document.getElementById('img-steg-canvas');
    canvas.width = stegData.width;
    canvas.height = stegData.height;
    canvas.getContext('2d').putImageData(stegData, 0, 0);
    canvas.style.display = 'block';
    document.getElementById('img-steg-placeholder')?.style.setProperty('display', 'none');

    // Show LSB visualization
    const visData = createLSBVisualization(stegData);
    const visCanvas = document.getElementById('img-lsb-vis-canvas');
    if (visCanvas) {
      visCanvas.width = stegData.width;
      visCanvas.height = stegData.height;
      visCanvas.getContext('2d').putImageData(visData, 0, 0);
      document.getElementById('img-lsb-vis-wrapper')?.style.setProperty('display', 'block');
    }

    document.getElementById('img-steg-bits-used').textContent =
      `${msg.length * 16} bit (${msg.length} karakter)`;
    document.getElementById('img-steg-pixels-used').textContent =
      `${Math.ceil(msg.length * 16 / 3)} piksel`;

    showToast('Pesan berhasil disisipkan ke gambar! 🔐', 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

function runImageStegDecode() {
  if (!state.image.imageData) {
    showToast('Harap upload gambar (yang sudah memiliki pesan tersembunyi)!', 'warning');
    return;
  }

  try {
    const msg = lsbDecodeImage(state.image.imageData);
    document.getElementById('img-decoded-message').textContent = msg;
    document.getElementById('img-decode-result-panel').style.display = 'block';
    showToast('Pesan berhasil diekstrak! 🔓', 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

function downloadCanvas(canvasId, filename) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('File berhasil diunduh!', 'success');
}

// ============================================================
// AUDIO TAB
// ============================================================

function initAudioTab() {
  document.querySelectorAll('#tab-audio .algo-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#tab-audio .algo-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.audio.compressAlgo = btn.dataset.algo;
      updateAlgoInfo('audio', btn.dataset.algo);
    });
  });

  document.querySelectorAll('#tab-audio .action-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#tab-audio .action-toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.audio.stegAction = btn.dataset.action;
      updateAudioStegUI();
    });
  });

  setupDropZone('audio-dropzone', 'audio-file-input', 'audio/wav', handleAudioFile);

  const msgInput = document.getElementById('audio-steg-message');
  if (msgInput) {
    msgInput.addEventListener('input', () => {
      const cap = state.audio.samples ? getAudioCapacity(state.audio.samples) : 0;
      document.getElementById('audio-char-count').textContent =
        `${msgInput.value.length} / ${cap} karakter`;
    });
  }

  document.getElementById('btn-audio-compress')?.addEventListener('click', runAudioCompress);
  document.getElementById('btn-audio-steg-encode')?.addEventListener('click', runAudioStegEncode);
  document.getElementById('btn-audio-steg-decode')?.addEventListener('click', runAudioStegDecode);
  document.getElementById('btn-audio-download')?.addEventListener('click', downloadAudioResult);
}

function handleAudioFile(file) {
  if (!file.name.endsWith('.wav')) {
    showToast('Harap upload file WAV untuk steganografi audio!', 'warning');
  }

  state.audio.file = file;
  updateDropZoneUI('audio-dropzone', file);

  const reader = new FileReader();
  reader.onload = e => {
    try {
      const parsed = parseWAV(e.target.result);
      state.audio.samples = parsed.samples;
      state.audio.sampleRate = parsed.sampleRate;
      state.audio.bitsPerSample = parsed.bitsPerSample;
      state.audio.channels = parsed.channels;

      // Draw original waveform
      const canvas = document.getElementById('waveform-canvas-before');
      if (canvas) drawWaveform(canvas, parsed.samples, '#7c3aed', 'Original');

      const specCanvas = document.getElementById('spectrum-canvas');
      if (specCanvas) drawSpectrum(specCanvas, parsed.samples, '#06b6d4');

      // Update info
      document.getElementById('audio-info-panel').style.display = 'flex';
      document.getElementById('audio-stat-sr').textContent = `${parsed.sampleRate} Hz`;
      document.getElementById('audio-stat-bits').textContent = `${parsed.bitsPerSample} bit`;
      document.getElementById('audio-stat-channels').textContent = parsed.channels === 1 ? 'Mono' : 'Stereo';
      document.getElementById('audio-stat-samples').textContent = parsed.samples.length.toLocaleString();
      const dur = parsed.samples.length / (parsed.sampleRate * parsed.channels);
      document.getElementById('audio-stat-duration').textContent = `${dur.toFixed(2)} detik`;

      const cap = getAudioCapacity(parsed.samples);
      document.getElementById('audio-capacity').textContent = `${cap} karakter`;

      // Play audio
      const audioPlayer = document.getElementById('audio-player');
      if (audioPlayer) {
        audioPlayer.src = URL.createObjectURL(file);
        audioPlayer.style.display = 'block';
      }

      showToast(`Audio WAV dimuat: ${dur.toFixed(2)}s, ${parsed.sampleRate}Hz`, 'success');
    } catch (err) {
      showToast(`Error parsing WAV: ${err.message}`, 'error');
    }
  };
  reader.readAsArrayBuffer(file);
}

function runAudioCompress() {
  if (!state.audio.samples) {
    showToast('Harap upload file audio terlebih dahulu!', 'warning');
    return;
  }

  const algo = state.audio.compressAlgo;

  try {
    if (algo === 'mulaw') {
      const result = processMusLaw(state.audio.samples);
      state.audio.processedSamples = result.decodedSamples;

      // Draw after waveform
      const canvas = document.getElementById('waveform-canvas-after');
      if (canvas) drawWaveform(canvas, result.decodedSamples, '#06b6d4', 'μ-law Decompressed');

      document.getElementById('audio-compress-result').style.display = 'block';
      document.getElementById('audio-stat-original').textContent = formatBytes(result.originalSize);
      document.getElementById('audio-stat-compressed2').textContent = formatBytes(result.encodedSize);
      document.getElementById('audio-stat-ratio').textContent = `${result.ratio}%`;
      document.getElementById('audio-stat-snr').textContent = `${result.snr} dB`;
      updateProgressBar('audio-compression-bar', result.ratio);
      showToast(`μ-law kompresi: ${result.ratio}% - SNR: ${result.snr} dB`, 'success');

    } else if (algo === 'delta') {
      const result = deltaEncode(state.audio.samples);
      const decoded = deltaDecode(result.deltas);
      state.audio.processedSamples = decoded;

      const canvas = document.getElementById('waveform-canvas-after');
      if (canvas) drawWaveform(canvas, decoded, '#f59e0b', 'Delta Decoded');

      document.getElementById('audio-compress-result').style.display = 'block';
      document.getElementById('audio-stat-original').textContent = formatBytes(result.originalSize);
      document.getElementById('audio-stat-compressed2').textContent = formatBytes(result.encodedSize);
      document.getElementById('audio-stat-ratio').textContent = `${result.ratio}%`;
      document.getElementById('audio-stat-snr').textContent = `${result.bitsNeeded} bit/sample`;
      updateProgressBar('audio-compression-bar', result.ratio);
      showToast(`Delta encoding: ${result.ratio}% kompresi`, 'success');
    }
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

function updateAudioStegUI() {
  const encodePanel = document.getElementById('audio-steg-encode-panel');
  const decodePanel = document.getElementById('audio-steg-decode-panel');
  if (encodePanel) encodePanel.style.display = state.audio.stegAction === 'encode' ? 'block' : 'none';
  if (decodePanel) decodePanel.style.display = state.audio.stegAction === 'decode' ? 'block' : 'none';
}

function runAudioStegEncode() {
  if (!state.audio.samples) {
    showToast('Harap upload file WAV terlebih dahulu!', 'warning');
    return;
  }
  const msg = document.getElementById('audio-steg-message')?.value?.trim();
  if (!msg) {
    showToast('Harap masukkan pesan rahasia!', 'warning');
    return;
  }

  try {
    const modified = lsbEncodeAudio(state.audio.samples, msg);
    state.audio.processedSamples = modified;

    const canvas = document.getElementById('waveform-canvas-after');
    if (canvas) drawWaveform(canvas, modified, '#10b981', 'Steg Encoded');

    document.getElementById('audio-steg-result').style.display = 'block';
    document.getElementById('audio-steg-bits-used').textContent = `${msg.length * 16} bit`;
    document.getElementById('audio-steg-samples-used').textContent = `${msg.length * 16} sampel`;

    showToast('Pesan berhasil disisipkan ke audio! 🔐', 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

function runAudioStegDecode() {
  if (!state.audio.samples) {
    showToast('Harap upload file WAV terlebih dahulu!', 'warning');
    return;
  }

  try {
    const msg = lsbDecodeAudio(state.audio.samples);
    document.getElementById('audio-decoded-message').textContent = msg;
    document.getElementById('audio-decode-result-panel').style.display = 'block';
    showToast('Pesan berhasil diekstrak dari audio! 🔓', 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

function downloadAudioResult() {
  const samples = state.audio.processedSamples || state.audio.samples;
  if (!samples) {
    showToast('Tidak ada audio untuk diunduh!', 'warning');
    return;
  }

  const buffer = buildWAV(samples, state.audio.sampleRate, state.audio.channels, state.audio.bitsPerSample);
  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'processed_audio.wav';
  link.click();
  URL.revokeObjectURL(url);
  showToast('File WAV berhasil diunduh!', 'success');
}

// ============================================================
// VIDEO TAB
// ============================================================

function initVideoTab() {
  document.querySelectorAll('#tab-video .action-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#tab-video .action-toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.video.stegAction = btn.dataset.action;
      updateVideoStegUI();
    });
  });

  setupDropZone('video-dropzone', 'video-file-input', 'video/mp4,video/webm,video/ogg', handleVideoFile);

  document.getElementById('btn-video-analyze')?.addEventListener('click', runVideoAnalysis);
  document.getElementById('btn-video-steg-encode')?.addEventListener('click', runVideoStegEncode);
  document.getElementById('btn-video-steg-decode')?.addEventListener('click', runVideoStegDecode);

  const qualitySlider = document.getElementById('video-quality-slider');
  if (qualitySlider) {
    qualitySlider.addEventListener('input', () => {
      document.getElementById('video-quality-value').textContent = qualitySlider.value;
      if (state.video.frames.length > 0) runFrameDCT();
    });
  }
}

function handleVideoFile(file) {
  state.video.file = file;
  updateDropZoneUI('video-dropzone', file);

  const url = URL.createObjectURL(file);
  const videoEl = document.getElementById('video-player');
  if (videoEl) {
    videoEl.src = url;
    videoEl.style.display = 'block';
    videoEl.addEventListener('loadedmetadata', () => {
      state.video.videoEl = videoEl;
      document.getElementById('video-info-panel').style.display = 'flex';
      document.getElementById('video-stat-duration').textContent = `${videoEl.duration.toFixed(2)}s`;
      document.getElementById('video-stat-resolution').textContent =
        `${videoEl.videoWidth}×${videoEl.videoHeight}`;
      document.getElementById('video-file-size').textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
      showToast(`Video dimuat: ${videoEl.duration.toFixed(1)}s`, 'success');
    });
  }
}

async function runVideoAnalysis() {
  if (!state.video.videoEl) {
    showToast('Harap upload video terlebih dahulu!', 'warning');
    return;
  }

  showToast('Mengekstrak frame video...', 'info');
  const btn = document.getElementById('btn-video-analyze');
  if (btn) { btn.disabled = true; btn.classList.add('btn-loading'); btn.textContent = ' Menganalisis...'; }

  try {
    const frames = await extractFrames(state.video.videoEl, 8);
    state.video.frames = frames;
    state.video.selectedFrame = 0;

    renderFrameGrid(frames);
    showFrameDetails(0);
    runFrameDCT();

    document.getElementById('video-analysis-panel').style.display = 'block';
    showToast(`${frames.length} frame berhasil diekstrak!`, 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove('btn-loading'); btn.textContent = '🔍 Analisis Frame'; }
  }
}

function renderFrameGrid(frames) {
  const grid = document.getElementById('frame-grid');
  if (!grid) return;
  grid.innerHTML = '';

  frames.forEach((frame, idx) => {
    const item = document.createElement('div');
    item.className = `frame-item ${idx === 0 ? 'selected' : ''}`;
    item.innerHTML = `
      <span class="frame-type-badge frame-type-${frame.type}">${frame.type}-frame</span>
      <canvas width="80" height="45"></canvas>
      <div style="font-size:10px;color:#64748b;text-align:center;padding:2px 0">
        ${frame.time.toFixed(2)}s
      </div>
    `;

    const canvas = item.querySelector('canvas');
    canvas.getContext('2d').drawImage(frame.canvas, 0, 0, 80, 45);

    item.addEventListener('click', () => {
      document.querySelectorAll('.frame-item').forEach(f => f.classList.remove('selected'));
      item.classList.add('selected');
      state.video.selectedFrame = idx;
      showFrameDetails(idx);
    });

    grid.appendChild(item);
  });
}

function showFrameDetails(idx) {
  const frame = state.video.frames[idx];
  if (!frame) return;

  document.getElementById('video-selected-frame').textContent = `Frame ${idx + 1} (${frame.type}-frame) @ ${frame.time.toFixed(2)}s`;

  const frameCanvas = document.getElementById('video-frame-canvas');
  if (frameCanvas) {
    frameCanvas.width = 320;
    frameCanvas.height = 180;
    frameCanvas.getContext('2d').drawImage(frame.canvas, 0, 0, 320, 180);
    frameCanvas.style.display = 'block';
  }

  // Draw histogram for selected frame
  const histCanvas = document.getElementById('video-histogram-canvas');
  if (histCanvas) drawHistogram(histCanvas, frame.imageData);

  // Motion diff with previous frame
  if (idx > 0) {
    const prevFrame = state.video.frames[idx - 1];
    const diff = computeFrameDiff(prevFrame.imageData, frame.imageData);
    state.video.diffResult = diff;

    document.getElementById('video-motion-panel').style.display = 'block';
    document.getElementById('video-avg-diff').textContent = diff.avgFrameDiff;
    document.getElementById('video-frame-type-badge').textContent = diff.isKeyFrame ? 'I-frame' : 'P-frame';
    document.getElementById('video-est-compression').textContent = `${diff.compressionRatio}%`;

    const diffCanvas = document.getElementById('video-diff-canvas');
    if (diffCanvas) {
      diffCanvas.width = 320;
      diffCanvas.height = 180;
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = 320; tempCanvas.height = 180;
      tempCanvas.getContext('2d').putImageData(diff.diffImageData, 0, 0);

      const ctx = diffCanvas.getContext('2d');
      ctx.drawImage(tempCanvas, 0, 0, 320, 180);

      // Overlay motion vectors
      drawMotionVectors(diffCanvas, frame, diff.motionVectors);
    }

    const mbCanvas = document.getElementById('video-mb-canvas');
    if (mbCanvas) {
      mbCanvas.width = 320;
      mbCanvas.height = 180;
      drawMacroblockAnalysis(mbCanvas, frame.imageData, diff.mbDiffs);
    }
  }

  // Update capacity
  const cap = getFrameCapacity(frame.imageData);
  document.getElementById('video-frame-capacity').textContent = `${cap} karakter`;
}

function runFrameDCT() {
  const frame = state.video.frames[state.video.selectedFrame];
  if (!frame) return;

  const quality = parseInt(document.getElementById('video-quality-slider')?.value || '2');
  const result = compressFrameDCT(frame.imageData, quality);
  state.video.compressResult = result;

  const dctCanvas = document.getElementById('video-dct-canvas');
  if (dctCanvas) {
    dctCanvas.width = frame.imageData.width;
    dctCanvas.height = frame.imageData.height;
    dctCanvas.getContext('2d').putImageData(result.reconstructedImageData, 0, 0);
    dctCanvas.style.display = 'block';
  }

  document.getElementById('video-dct-ratio').textContent = `${result.ratio}%`;
  document.getElementById('video-dct-psnr').textContent = `${result.psnr} dB`;
  document.getElementById('video-dct-nonzero').textContent =
    `${result.nonZeroCoeffs} / ${result.totalCoeffs}`;
}

function updateVideoStegUI() {
  const encodePanel = document.getElementById('video-steg-encode-panel');
  const decodePanel = document.getElementById('video-steg-decode-panel');
  if (encodePanel) encodePanel.style.display = state.video.stegAction === 'encode' ? 'block' : 'none';
  if (decodePanel) decodePanel.style.display = state.video.stegAction === 'decode' ? 'block' : 'none';
}

function runVideoStegEncode() {
  const frame = state.video.frames[state.video.selectedFrame];
  if (!frame) {
    showToast('Harap analisis video dan pilih frame terlebih dahulu!', 'warning');
    return;
  }

  const msg = document.getElementById('video-steg-message')?.value?.trim();
  if (!msg) {
    showToast('Harap masukkan pesan rahasia!', 'warning');
    return;
  }

  try {
    const stegData = lsbEncodeFrame(frame.imageData, msg);
    frame.imageData = stegData;

    const canvas = document.getElementById('video-steg-result-canvas');
    if (canvas) {
      canvas.width = stegData.width;
      canvas.height = stegData.height;
      canvas.getContext('2d').putImageData(stegData, 0, 0);
      canvas.style.display = 'block';
    }

    document.getElementById('video-steg-result-panel').style.display = 'block';
    document.getElementById('video-steg-msg-len').textContent = `${msg.length} karakter (${msg.length * 16} bit)`;
    document.getElementById('video-steg-frame-idx').textContent = `Frame ${state.video.selectedFrame + 1} (${frame.type}-frame)`;

    showToast('Pesan berhasil disisipkan ke frame video! 🔐', 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

function runVideoStegDecode() {
  const frame = state.video.frames[state.video.selectedFrame];
  if (!frame) {
    showToast('Harap analisis video dan pilih frame terlebih dahulu!', 'warning');
    return;
  }

  try {
    const msg = lsbDecodeFrame(frame.imageData);
    document.getElementById('video-decoded-message').textContent = msg;
    document.getElementById('video-decode-result-panel').style.display = 'block';
    showToast('Ekstraksi pesan dari frame berhasil! 🔓', 'success');
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
  }
}

// ============================================================
// ALGO INFO DESCRIPTIONS
// ============================================================

const ALGO_DESCRIPTIONS = {
  image: {
    rle: {
      name: 'Run-Length Encoding (RLE)',
      desc: 'Algoritma lossless yang mengkompres data berulang menjadi pasangan (jumlah, nilai). Sangat efektif untuk gambar dengan banyak area warna seragam seperti grafis dan ikon.'
    },
    huffman: {
      name: 'Huffman Coding',
      desc: 'Algoritma kompresi lossless optimal berbasis pohon biner. Simbol dengan frekuensi tinggi mendapat kode bit pendek, menghasilkan representasi data yang efisien secara teoritis.'
    },
    dct: {
      name: 'Discrete Cosine Transform (DCT)',
      desc: 'Algoritma lossy berbasis transformasi frekuensi seperti JPEG. Memecah gambar ke blok 8×8, mentransformasi ke domain frekuensi, dan mengkuantisasi koefisien untuk kompresi agresif.'
    }
  },
  audio: {
    mulaw: {
      name: 'μ-law Companding',
      desc: 'Standar kompresi audio telepon (ITU-T G.711). Menggunakan kuantisasi non-linear untuk mempertahankan kualitas persepsi manusia sambil mereduksi 16-bit ke 8-bit (rasio 2:1).'
    },
    delta: {
      name: 'Delta Encoding',
      desc: 'Menyimpan perbedaan (delta) antar sampel audio berurutan alih-alih nilai absolut. Efektif untuk sinyal berubah lambat karena nilai delta umumnya kecil dan butuh bit lebih sedikit.'
    }
  }
};

function updateAlgoInfo(tab, algo) {
  const info = ALGO_DESCRIPTIONS[tab]?.[algo];
  if (!info) return;

  const titleEl = document.getElementById(`${tab}-algo-title`);
  const descEl = document.getElementById(`${tab}-algo-desc`);
  if (titleEl) titleEl.textContent = info.name;
  if (descEl) descEl.textContent = info.desc;
}

// ============================================================
// UTILS
// ============================================================

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// ============================================================
// COUNTER ANIMATION
// ============================================================

function animateCounters() {
  document.querySelectorAll('[data-count]').forEach(el => {
    const target = parseInt(el.dataset.count);
    let current = 0;
    const step = target / 60;
    const timer = setInterval(() => {
      current = Math.min(target, current + step);
      el.textContent = Math.round(current);
      if (current >= target) clearInterval(timer);
    }, 16);
  });
}

// ============================================================
// INIT
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  // Tab switching
  document.querySelectorAll('.media-tab').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  // Initialize tabs
  initImageTab();
  initAudioTab();
  initVideoTab();

  // Set initial active tab
  switchTab('image');

  // Init algo info
  updateAlgoInfo('image', 'rle');
  updateAlgoInfo('audio', 'mulaw');

  // Animate counters
  setTimeout(animateCounters, 500);

  // Init first algo-btn selections
  document.querySelector('#tab-image .algo-btn[data-algo="rle"]')?.classList.add('active');
  document.querySelector('#tab-audio .algo-btn[data-algo="mulaw"]')?.classList.add('active');

  // Init action toggles
  updateImageStegUI();
  updateAudioStegUI();
  updateVideoStegUI();
});
