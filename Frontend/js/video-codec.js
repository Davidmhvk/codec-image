/**
 * video-codec.js
 * Implementasi algoritma kompresi dan steganografi untuk video
 * - Kompresi: DCT-based intra-frame (I-frame), Motion Compensation (P-frame)
 * - Steganografi: LSB pada piksel frame I video
 * - Ekstraksi frame dari video HTML5
 */

'use strict';

// ============================================================
// FRAME EXTRACTION
// ============================================================

/**
 * Ekstrak frame dari elemen <video> menggunakan canvas
 * Returns: array of { canvas, imageData, time, type }
 */
export function extractFrames(videoElement, targetCount = 8) {
  return new Promise((resolve) => {
    const duration = videoElement.duration;
    if (!duration || isNaN(duration)) {
      resolve([]);
      return;
    }

    const frames = [];
    let captured = 0;
    const times = [];

    for (let i = 0; i < targetCount; i++) {
      times.push((i / (targetCount - 1)) * duration * 0.95);
    }
    times[0] = 0.1;

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');

    function captureNext() {
      if (captured >= times.length) {
        resolve(frames);
        return;
      }

      videoElement.currentTime = times[captured];
    }

    videoElement.addEventListener('seeked', function onSeeked() {
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = 320;
      frameCanvas.height = 180;
      const fCtx = frameCanvas.getContext('2d');
      fCtx.drawImage(videoElement, 0, 0, 320, 180);

      const imageData = fCtx.getImageData(0, 0, 320, 180);
      const frameType = captured === 0 ? 'I' : (captured % 3 === 0 ? 'I' : (captured % 3 === 1 ? 'P' : 'B'));

      frames.push({
        canvas: frameCanvas,
        imageData,
        time: times[captured],
        type: frameType,
        index: captured
      });

      captured++;
      if (captured < times.length) {
        captureNext();
      } else {
        videoElement.removeEventListener('seeked', onSeeked);
        resolve(frames);
      }
    });

    captureNext();
  });
}

// ============================================================
// DCT SIMULATION (Simplified 8x8 Block DCT)
// ============================================================

/**
 * 2D DCT pada blok 8x8
 */
function dct8x8(block) {
  const N = 8;
  const result = Array.from({ length: N }, () => new Array(N).fill(0));

  for (let u = 0; u < N; u++) {
    for (let v = 0; v < N; v++) {
      const cu = u === 0 ? 1 / Math.sqrt(2) : 1;
      const cv = v === 0 ? 1 / Math.sqrt(2) : 1;
      let sum = 0;
      for (let x = 0; x < N; x++) {
        for (let y = 0; y < N; y++) {
          sum += block[x][y] *
            Math.cos((2 * x + 1) * u * Math.PI / 16) *
            Math.cos((2 * y + 1) * v * Math.PI / 16);
        }
      }
      result[u][v] = (2 / N) * cu * cv * sum;
    }
  }
  return result;
}

/**
 * 2D IDCT pada blok 8x8
 */
function idct8x8(block) {
  const N = 8;
  const result = Array.from({ length: N }, () => new Array(N).fill(0));

  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      let sum = 0;
      for (let u = 0; u < N; u++) {
        for (let v = 0; v < N; v++) {
          const cu = u === 0 ? 1 / Math.sqrt(2) : 1;
          const cv = v === 0 ? 1 / Math.sqrt(2) : 1;
          sum += cu * cv * block[u][v] *
            Math.cos((2 * x + 1) * u * Math.PI / 16) *
            Math.cos((2 * y + 1) * v * Math.PI / 16);
        }
      }
      result[x][y] = Math.round((2 / N) * sum);
    }
  }
  return result;
}

/**
 * Quantization matrix (JPEG-like, quality=50)
 */
const QUANT_MATRIX_50 = [
  [16,11,10,16,24,40,51,61],
  [12,12,14,19,26,58,60,55],
  [14,13,16,24,40,57,69,56],
  [14,17,22,29,51,87,80,62],
  [18,22,37,56,68,109,103,77],
  [24,35,55,64,81,104,113,92],
  [49,64,78,87,103,121,120,101],
  [72,92,95,98,112,100,103,99]
];

/**
 * Quantize DCT coefficients
 */
function quantize(dctBlock, qualityFactor = 1) {
  const N = 8;
  const result = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      result[i][j] = Math.round(dctBlock[i][j] / (QUANT_MATRIX_50[i][j] * qualityFactor));
    }
  }
  return result;
}

/**
 * Dequantize
 */
function dequantize(qBlock, qualityFactor = 1) {
  const N = 8;
  const result = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      result[i][j] = qBlock[i][j] * QUANT_MATRIX_50[i][j] * qualityFactor;
    }
  }
  return result;
}

/**
 * Kompresi frame menggunakan DCT per blok 8x8
 * Returns { compressedData, reconstructedImageData, originalSize, compressedSize, ratio, psnr }
 */
export function compressFrameDCT(imageData, qualityFactor = 1) {
  const { width, height, data } = imageData;
  const out = new Uint8ClampedArray(data.length);

  let nonZeroCoeffs = 0;
  let totalCoeffs = 0;

  // Process each 8x8 block per channel
  for (let c = 0; c < 3; c++) { // R, G, B
    for (let by = 0; by + 8 <= height; by += 8) {
      for (let bx = 0; bx + 8 <= width; bx += 8) {
        // Extract block
        const block = Array.from({ length: 8 }, () => new Array(8).fill(0));
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const idx = ((by + y) * width + (bx + x)) * 4 + c;
            block[y][x] = data[idx] - 128; // Level shift
          }
        }

        // DCT
        const dctBlock = dct8x8(block);

        // Quantize
        const qBlock = quantize(dctBlock, qualityFactor);

        // Count non-zero coefficients
        for (let i = 0; i < 8; i++) {
          for (let j = 0; j < 8; j++) {
            totalCoeffs++;
            if (qBlock[i][j] !== 0) nonZeroCoeffs++;
          }
        }

        // Dequantize + IDCT (reconstruction)
        const dqBlock = dequantize(qBlock, qualityFactor);
        const reconstructed = idct8x8(dqBlock);

        // Put back
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const idx = ((by + y) * width + (bx + x)) * 4 + c;
            out[idx] = Math.max(0, Math.min(255, reconstructed[y][x] + 128));
          }
        }
      }
    }
  }

  // Fill alpha
  for (let i = 3; i < out.length; i += 4) out[i] = 255;

  const reconstructedImageData = new ImageData(out, width, height);

  // Calculate PSNR
  let mse = 0;
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = data[i + c] - out[i + c];
      mse += diff * diff;
    }
  }
  mse /= (width * height * 3);
  const psnr = mse > 0 ? 10 * Math.log10((255 * 255) / mse) : 99;

  const originalSize = width * height * 3; // 3 bytes per pixel
  const compressedRatio = nonZeroCoeffs / totalCoeffs;
  const compressedSize = Math.round(originalSize * compressedRatio);
  const ratio = ((1 - compressedRatio) * 100).toFixed(1);

  return {
    reconstructedImageData,
    originalSize,
    compressedSize,
    ratio: parseFloat(ratio),
    psnr: psnr.toFixed(1),
    nonZeroCoeffs,
    totalCoeffs,
    qualityFactor
  };
}

// ============================================================
// MOTION COMPENSATION SIMULATION
// ============================================================

/**
 * Hitung frame difference (Motion Compensation sederhana)
 * Returns { diffImageData, motionVectors, mbDiffs }
 */
export function computeFrameDiff(prevImageData, currImageData, mbSize = 16) {
  const { width, height, data: prevData } = prevImageData;
  const { data: currData } = currImageData;

  const diffData = new Uint8ClampedArray(width * height * 4);
  const motionVectors = [];
  const mbDiffs = [];

  let totalDiff = 0;

  for (let by = 0; by + mbSize <= height; by += mbSize) {
    for (let bx = 0; bx + mbSize <= width; bx += mbSize) {
      let blockDiff = 0;
      let count = 0;

      for (let y = 0; y < mbSize && by + y < height; y++) {
        for (let x = 0; x < mbSize && bx + x < width; x++) {
          const idx = ((by + y) * width + (bx + x)) * 4;
          for (let c = 0; c < 3; c++) {
            const diff = Math.abs(currData[idx + c] - prevData[idx + c]);
            diffData[idx + c] = Math.min(255, diff * 3); // amplify
            blockDiff += diff;
            count++;
          }
          diffData[idx + 3] = 255;
        }
      }

      const avgDiff = blockDiff / count;
      mbDiffs.push({ x: bx, y: by, diff: avgDiff });
      totalDiff += avgDiff;

      // Simulate motion vector (dx, dy based on diff magnitude)
      if (avgDiff > 15) {
        motionVectors.push({
          x: bx + mbSize / 2,
          y: by + mbSize / 2,
          dx: (Math.random() - 0.5) * avgDiff * 0.2,
          dy: (Math.random() - 0.5) * avgDiff * 0.2,
          magnitude: avgDiff
        });
      }
    }
  }

  const avgFrameDiff = totalDiff / mbDiffs.length;
  const isKeyFrame = avgFrameDiff < 10;
  const compressionRatio = isKeyFrame ? 0 : Math.max(10, Math.min(80, 100 - avgFrameDiff));

  return {
    diffImageData: new ImageData(diffData, width, height),
    motionVectors,
    mbDiffs,
    avgFrameDiff: avgFrameDiff.toFixed(2),
    isKeyFrame,
    compressionRatio: compressionRatio.toFixed(1)
  };
}

/**
 * Gambar motion vectors pada canvas
 */
export function drawMotionVectors(canvas, frame, motionVectors) {
  const ctx = canvas.getContext('2d');
  ctx.drawImage(frame.canvas, 0, 0, canvas.width, canvas.height);

  const scaleX = canvas.width / 320;
  const scaleY = canvas.height / 180;

  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#06b6d4';

  for (const mv of motionVectors) {
    if (mv.magnitude < 15) continue;
    const sx = mv.x * scaleX;
    const sy = mv.y * scaleY;
    const ex = (mv.x + mv.dx * 3) * scaleX;
    const ey = (mv.y + mv.dy * 3) * scaleY;

    ctx.globalAlpha = Math.min(1, mv.magnitude / 50);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Arrowhead
    const angle = Math.atan2(ey - sy, ex - sx);
    ctx.beginPath();
    ctx.arc(ex, ey, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
}

// ============================================================
// LSB STEGANOGRAPHY — VIDEO (pada I-frame)
// ============================================================

const VIDEO_STEG_DELIMITER = '\x00\xFF\x00\xFF';

/**
 * LSB Encode pada ImageData frame
 */
export function lsbEncodeFrame(imageData, message) {
  const data = new Uint8ClampedArray(imageData.data);
  const fullMsg = message + VIDEO_STEG_DELIMITER;

  let bits = '';
  for (let i = 0; i < fullMsg.length; i++) {
    bits += fullMsg.charCodeAt(i).toString(2).padStart(16, '0');
  }

  const maxBits = Math.floor((data.length / 4) * 3);
  if (bits.length > maxBits) {
    throw new Error(`Pesan terlalu panjang! Maks ${Math.floor(maxBits / 16)} karakter`);
  }

  let bitIdx = 0;
  for (let i = 0; i < data.length && bitIdx < bits.length; i += 4) {
    if (bitIdx < bits.length) data[i] = (data[i] & 0xFE) | parseInt(bits[bitIdx++]);
    if (bitIdx < bits.length) data[i + 1] = (data[i + 1] & 0xFE) | parseInt(bits[bitIdx++]);
    if (bitIdx < bits.length) data[i + 2] = (data[i + 2] & 0xFE) | parseInt(bits[bitIdx++]);
  }

  return new ImageData(data, imageData.width, imageData.height);
}

/**
 * LSB Decode dari ImageData frame
 */
export function lsbDecodeFrame(imageData) {
  const data = imageData.data;
  let bits = '';

  for (let i = 0; i < data.length; i += 4) {
    bits += (data[i] & 1).toString();
    bits += (data[i + 1] & 1).toString();
    bits += (data[i + 2] & 1).toString();
  }

  let message = '';
  for (let i = 0; i + 15 < bits.length; i += 16) {
    const code = parseInt(bits.substr(i, 16), 2);
    const char = String.fromCharCode(code);
    message += char;
    if (message.endsWith(VIDEO_STEG_DELIMITER)) {
      return message.slice(0, -VIDEO_STEG_DELIMITER.length);
    }
    if (message.length > 5000) break;
  }

  return '[Tidak ada pesan tersembunyi di frame ini]';
}

/**
 * Hitung frame capacity
 */
export function getFrameCapacity(imageData) {
  return Math.floor((imageData.width * imageData.height * 3) / 16);
}

// ============================================================
// VISUALIZATIONS
// ============================================================

/**
 * Gambar histogram distribusi nilai piksel
 */
export function drawHistogram(canvas, imageData, colors = ['#7c3aed', '#06b6d4', '#f59e0b']) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#050510';
  ctx.fillRect(0, 0, W, H);

  const data = imageData.data;
  const histR = new Array(256).fill(0);
  const histG = new Array(256).fill(0);
  const histB = new Array(256).fill(0);

  for (let i = 0; i < data.length; i += 4) {
    histR[data[i]]++;
    histG[data[i + 1]]++;
    histB[data[i + 2]]++;
  }

  const maxVal = Math.max(...histR, ...histG, ...histB);
  if (maxVal === 0) return;

  const barW = W / 256;

  [histR, histG, histB].forEach((hist, ci) => {
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = colors[ci];
    for (let i = 0; i < 256; i++) {
      const h = (hist[i] / maxVal) * (H - 4);
      ctx.fillRect(i * barW, H - h, Math.max(barW, 1), h);
    }
  });

  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '10px Inter, sans-serif';
  ctx.fillText('RGB Histogram', 8, 16);
}

/**
 * Gambar macroblock analysis overlay
 */
export function drawMacroblockAnalysis(canvas, imageData, mbDiffs, mbSize = 16) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);

  // Draw frame first
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = imageData.width;
  tempCanvas.height = imageData.height;
  tempCanvas.getContext('2d').putImageData(imageData, 0, 0);
  ctx.drawImage(tempCanvas, 0, 0, W, H);

  const scaleX = W / imageData.width;
  const scaleY = H / imageData.height;
  const scaledMbW = mbSize * scaleX;
  const scaledMbH = mbSize * scaleY;

  for (const mb of mbDiffs) {
    const x = mb.x * scaleX;
    const y = mb.y * scaleY;

    let color;
    if (mb.diff < 5) color = 'rgba(16, 185, 129, 0.3)';       // low motion - green
    else if (mb.diff < 20) color = 'rgba(245, 158, 11, 0.4)'; // medium - amber
    else color = 'rgba(239, 68, 68, 0.5)';                     // high motion - red

    ctx.fillStyle = color;
    ctx.fillRect(x, y, scaledMbW, scaledMbH);
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(x, y, scaledMbW, scaledMbH);
  }
}
