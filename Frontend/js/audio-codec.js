/**
 * audio-codec.js
 * Implementasi algoritma kompresi dan steganografi untuk audio
 * - Kompresi: μ-law Companding, Delta Encoding
 * - Steganografi: LSB pada sampel audio WAV
 * - Visualisasi: Web Audio API Waveform
 */

'use strict';

// ============================================================
// WAV FILE PARSER
// ============================================================

/**
 * Parse file WAV dan return { sampleRate, channels, bitsPerSample, samples }
 */
export function parseWAV(arrayBuffer) {
  const view = new DataView(arrayBuffer);

  // Validasi header WAV
  const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));

  if (riff !== 'RIFF' || wave !== 'WAVE') {
    throw new Error('File bukan format WAV yang valid');
  }

  const audioFormat = view.getUint16(20, true);
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bitsPerSample = view.getUint16(34, true);

  // Cari 'data' chunk
  let dataOffset = 36;
  while (dataOffset < view.byteLength - 4) {
    const chunkId = String.fromCharCode(
      view.getUint8(dataOffset),
      view.getUint8(dataOffset + 1),
      view.getUint8(dataOffset + 2),
      view.getUint8(dataOffset + 3)
    );
    const chunkSize = view.getUint32(dataOffset + 4, true);
    if (chunkId === 'data') {
      dataOffset += 8;
      break;
    }
    dataOffset += 8 + chunkSize;
  }

  // Extract samples
  const samples = [];
  if (bitsPerSample === 16) {
    for (let i = dataOffset; i < view.byteLength - 1; i += 2) {
      samples.push(view.getInt16(i, true));
    }
  } else if (bitsPerSample === 8) {
    for (let i = dataOffset; i < view.byteLength; i++) {
      samples.push((view.getUint8(i) - 128) * 256);
    }
  }

  return { sampleRate, channels, bitsPerSample, samples, audioFormat };
}

/**
 * Build WAV ArrayBuffer dari array sampel
 */
export function buildWAV(samples, sampleRate = 44100, channels = 1, bitsPerSample = 16) {
  const dataLength = samples.length * (bitsPerSample / 8);
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  // RIFF header
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // subchunk size
  view.setUint16(20, 1, true);  // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * (bitsPerSample / 8), true); // byte rate
  view.setUint16(32, channels * (bitsPerSample / 8), true); // block align
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  // Write samples
  let offset = 44;
  if (bitsPerSample === 16) {
    for (const s of samples) {
      const clamped = Math.max(-32768, Math.min(32767, Math.round(s)));
      view.setInt16(offset, clamped, true);
      offset += 2;
    }
  } else {
    for (const s of samples) {
      view.setUint8(offset, Math.max(0, Math.min(255, Math.round(s / 256 + 128))));
      offset++;
    }
  }

  return buffer;
}

// ============================================================
// μ-LAW COMPANDING
// ============================================================

const MU = 255;

/**
 * μ-law encoding: kuantisasi non-linear
 * Input: sample dalam range [-32768, 32767]
 * Output: nilai terkompresi [-128, 127]
 */
export function muLawEncode(sample) {
  const normalized = sample / 32768.0;
  const sign = normalized < 0 ? -1 : 1;
  const magnitude = Math.abs(normalized);
  const compressed = sign * (Math.log(1 + MU * magnitude) / Math.log(1 + MU));
  return Math.round(compressed * 127);
}

/**
 * μ-law decoding: kembalikan sinyal asli
 */
export function muLawDecode(compressed) {
  const normalized = compressed / 127.0;
  const sign = normalized < 0 ? -1 : 1;
  const magnitude = Math.abs(normalized);
  const expanded = sign * (1 / MU) * (Math.pow(1 + MU, magnitude) - 1);
  return Math.round(expanded * 32768);
}

/**
 * Proses μ-law pada semua sampel
 * Returns { encodedSamples, decodedSamples, originalSize, encodedSize, ratio, snr }
 */
export function processMusLaw(samples) {
  const encoded = samples.map(s => muLawEncode(s));
  const decoded = encoded.map(s => muLawDecode(s));

  const originalSize = samples.length * 2; // 16-bit
  const encodedSize = samples.length * 1;  // 8-bit μ-law
  const ratio = 50.0; // Always 2:1 compression (16 → 8 bit)

  // Calculate SNR
  let signalPower = 0, noisePower = 0;
  const subset = Math.min(samples.length, 10000);
  for (let i = 0; i < subset; i++) {
    signalPower += samples[i] * samples[i];
    const noise = samples[i] - decoded[i];
    noisePower += noise * noise;
  }
  const snr = noisePower > 0 ? 10 * Math.log10(signalPower / noisePower) : 99;

  return { encodedSamples: encoded, decodedSamples: decoded, originalSize, encodedSize, ratio, snr: snr.toFixed(1) };
}

// ============================================================
// DELTA ENCODING
// ============================================================

/**
 * Delta encoding: simpan selisih antar sampel berurutan
 * Sangat efektif untuk sinyal audio yang berubah lambat
 */
export function deltaEncode(samples) {
  if (samples.length === 0) return { deltas: [], originalSize: 0, encodedSize: 0, ratio: 0 };

  const deltas = new Array(samples.length);
  deltas[0] = samples[0];

  for (let i = 1; i < samples.length; i++) {
    deltas[i] = samples[i] - samples[i - 1];
  }

  // Hitung ukuran efektif (berapa bit yang dibutuhkan)
  const maxDelta = Math.max(...deltas.map(Math.abs));
  const bitsNeeded = maxDelta > 0 ? Math.ceil(Math.log2(maxDelta + 1)) + 1 : 1;

  const originalSize = samples.length * 2;       // bytes (16-bit)
  const encodedSize = Math.ceil(samples.length * bitsNeeded / 8);
  const ratio = Math.max(0, ((1 - encodedSize / originalSize) * 100)).toFixed(1);

  return {
    deltas,
    bitsNeeded,
    maxDelta,
    originalSize,
    encodedSize,
    ratio: parseFloat(ratio)
  };
}

/**
 * Delta decoding: rekonstruksi sampel dari selisih
 */
export function deltaDecode(deltas) {
  const samples = new Array(deltas.length);
  samples[0] = deltas[0];
  for (let i = 1; i < deltas.length; i++) {
    samples[i] = samples[i - 1] + deltas[i];
  }
  return samples;
}

// ============================================================
// LSB STEGANOGRAPHY — AUDIO
// ============================================================

const AUDIO_STEG_DELIMITER = [0x00, 0x01, 0x00, 0x01]; // 4 marker values

/**
 * LSB Encode: sisipkan teks ke bit LSB sampel audio WAV
 * Returns: array sampel yang sudah dimodifikasi
 */
export function lsbEncodeAudio(samples, message) {
  const modifiedSamples = [...samples];

  // Convert message + delimiter ke bits
  let bits = '';
  const fullMsg = message;
  for (let i = 0; i < fullMsg.length; i++) {
    bits += fullMsg.charCodeAt(i).toString(2).padStart(16, '0');
  }
  // Tambahkan delimiter
  for (const d of AUDIO_STEG_DELIMITER) {
    bits += d.toString(2).padStart(16, '0');
  }

  const maxBits = samples.length; // 1 bit per sample
  if (bits.length > maxBits) {
    throw new Error(`Pesan terlalu panjang! Kapasitas: ${Math.floor(maxBits / 16)} karakter`);
  }

  for (let i = 0; i < bits.length; i++) {
    const sample = modifiedSamples[i];
    // Modifikasi bit LSB: clear bit 0, set sesuai pesan
    if (bits[i] === '1') {
      modifiedSamples[i] = (sample & ~1) | 1;
    } else {
      modifiedSamples[i] = sample & ~1;
    }
  }

  return modifiedSamples;
}

/**
 * LSB Decode: ekstrak pesan dari sampel audio
 */
export function lsbDecodeAudio(samples) {
  let bits = '';
  for (const s of samples) {
    bits += (s & 1).toString();
  }

  let message = '';
  for (let i = 0; i + 15 < bits.length; i += 16) {
    const code = parseInt(bits.substr(i, 16), 2);

    // Cek delimiter
    if (message.length >= 4) {
      const lastFour = [];
      for (let j = message.length - 4; j < message.length; j++) {
        lastFour.push(message.charCodeAt(j));
      }
      if (lastFour.every((v, idx) => v === AUDIO_STEG_DELIMITER[idx])) {
        return message.slice(0, -4);
      }
    }

    message += String.fromCharCode(code);
    if (message.length > 5000) break;
  }

  return '[Tidak ditemukan pesan tersembunyi]';
}

/**
 * Hitung kapasitas steganografi audio
 */
export function getAudioCapacity(samples) {
  return Math.floor(samples.length / 16); // karakter per 16 sampel
}

// ============================================================
// WAVEFORM VISUALIZATION
// ============================================================

/**
 * Gambar waveform pada canvas
 */
export function drawWaveform(canvas, samples, color = '#7c3aed', label = 'Original') {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#050510';
  ctx.fillRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, H * i / 4);
    ctx.lineTo(W, H * i / 4);
    ctx.stroke();
  }

  // Center line
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  ctx.lineTo(W, H / 2);
  ctx.stroke();

  if (!samples || samples.length === 0) return;

  // Subsample untuk tampilan
  const step = Math.ceil(samples.length / W);
  const points = [];

  for (let x = 0; x < W; x++) {
    const idx = Math.floor(x * step);
    let min = Infinity, max = -Infinity;
    for (let j = 0; j < step && idx + j < samples.length; j++) {
      const s = samples[idx + j] / 32768;
      if (s < min) min = s;
      if (s > max) max = s;
    }
    points.push({ x, min, max });
  }

  // Draw waveform gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, color + 'CC');
  gradient.addColorStop(0.5, color);
  gradient.addColorStop(1, color + 'CC');

  ctx.strokeStyle = gradient;
  ctx.lineWidth = 1;

  for (const p of points) {
    const yMin = ((1 - p.max) / 2) * H;
    const yMax = ((1 - p.min) / 2) * H;
    ctx.beginPath();
    ctx.moveTo(p.x, yMin);
    ctx.lineTo(p.x, yMax);
    ctx.stroke();
  }

  // Label
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '10px Inter, sans-serif';
  ctx.fillText(label, 8, 16);
}

/**
 * Visualisasi spectrum frequency (menggunakan DFT sederhana)
 */
export function drawSpectrum(canvas, samples, color = '#06b6d4') {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#050510';
  ctx.fillRect(0, 0, W, H);

  if (!samples || samples.length === 0) return;

  // Simple magnitude spectrum (FFT approximation via DFT on subset)
  const N = Math.min(512, samples.length);
  const subset = samples.slice(0, N);
  const magnitudes = new Array(N / 2).fill(0);

  for (let k = 0; k < N / 2; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const angle = (2 * Math.PI * k * n) / N;
      re += subset[n] * Math.cos(angle);
      im -= subset[n] * Math.sin(angle);
    }
    magnitudes[k] = Math.sqrt(re * re + im * im) / N;
  }

  const maxMag = Math.max(...magnitudes) || 1;
  const barW = W / (N / 2);

  const gradient = ctx.createLinearGradient(0, H, 0, 0);
  gradient.addColorStop(0, color + '88');
  gradient.addColorStop(1, color);

  for (let i = 0; i < magnitudes.length; i++) {
    const barH = (magnitudes[i] / maxMag) * H * 0.9;
    ctx.fillStyle = gradient;
    ctx.fillRect(i * barW, H - barH, Math.max(barW - 1, 1), barH);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '10px Inter, sans-serif';
  ctx.fillText('Frequency Spectrum', 8, 16);
}
