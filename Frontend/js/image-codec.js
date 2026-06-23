/**
 * image-codec.js
 * Implementasi algoritma kompresi dan steganografi untuk gambar
 * - Kompresi: RLE (Run-Length Encoding), Huffman Coding
 * - Steganografi: LSB (Least Significant Bit)
 */

'use strict';

// ============================================================
// RLE (Run-Length Encoding) untuk Grayscale Channel
// ============================================================

/**
 * Mengambil data piksel dari ImageData sebagai array grayscale
 */
function getGrayscaleData(imageData) {
  const data = imageData.data;
  const gray = new Uint8Array(imageData.width * imageData.height);
  for (let i = 0; i < gray.length; i++) {
    const idx = i * 4;
    // Luminance formula
    gray[i] = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
  }
  return gray;
}

/**
 * RLE Encoding: mengubah array menjadi pasangan [count, value]
 * Returns { encoded: [{count, value}], originalSize, encodedSize, ratio }
 */
export function rleEncode(imageData) {
  const gray = getGrayscaleData(imageData);
  const encoded = [];
  let i = 0;

  while (i < gray.length) {
    let count = 1;
    while (i + count < gray.length && gray[i + count] === gray[i] && count < 255) {
      count++;
    }
    encoded.push({ count, value: gray[i] });
    i += count;
  }

  const originalSize = gray.length; // bytes
  const encodedSize = encoded.length * 2; // each run = 2 bytes
  const ratio = ((1 - encodedSize / originalSize) * 100).toFixed(1);

  return { encoded, originalSize, encodedSize, ratio: parseFloat(ratio) };
}

/**
 * RLE Decoding: mengembalikan array grayscale dari encoded runs
 */
export function rleDecode(encoded, width, height) {
  const result = new Uint8Array(width * height);
  let idx = 0;
  for (const run of encoded) {
    for (let j = 0; j < run.count && idx < result.length; j++) {
      result[idx++] = run.value;
    }
  }
  return result;
}

/**
 * Mengembalikan ImageData dari array grayscale
 */
export function grayscaleToImageData(gray, width, height, ctx) {
  const imageData = ctx.createImageData(width, height);
  for (let i = 0; i < gray.length; i++) {
    const idx = i * 4;
    imageData.data[idx] = gray[i];
    imageData.data[idx + 1] = gray[i];
    imageData.data[idx + 2] = gray[i];
    imageData.data[idx + 3] = 255;
  }
  return imageData;
}

// ============================================================
// HUFFMAN CODING
// ============================================================

class HuffmanNode {
  constructor(symbol, freq, left = null, right = null) {
    this.symbol = symbol;
    this.freq = freq;
    this.left = left;
    this.right = right;
  }
}

/**
 * Membangun frekuensi kemunculan setiap nilai piksel
 */
function buildFrequencyTable(gray) {
  const freq = new Array(256).fill(0);
  for (const val of gray) freq[val]++;
  return freq;
}

/**
 * Membangun Huffman Tree dari frekuensi
 */
function buildHuffmanTree(freq) {
  const nodes = [];
  for (let i = 0; i < 256; i++) {
    if (freq[i] > 0) nodes.push(new HuffmanNode(i, freq[i]));
  }

  if (nodes.length === 0) return null;
  if (nodes.length === 1) {
    return new HuffmanNode(null, nodes[0].freq, nodes[0], null);
  }

  // Simple priority queue via sort
  while (nodes.length > 1) {
    nodes.sort((a, b) => a.freq - b.freq);
    const left = nodes.shift();
    const right = nodes.shift();
    nodes.push(new HuffmanNode(null, left.freq + right.freq, left, right));
  }

  return nodes[0];
}

/**
 * Generate codebook dari Huffman Tree
 */
function generateCodebook(node, prefix = '', codebook = {}) {
  if (!node) return codebook;
  if (node.symbol !== null) {
    codebook[node.symbol] = prefix || '0';
    return codebook;
  }
  generateCodebook(node.left, prefix + '0', codebook);
  generateCodebook(node.right, prefix + '1', codebook);
  return codebook;
}

/**
 * Huffman Encoding lengkap
 * Returns { codebook, encodedBits, originalSize, encodedSize, ratio, tree, freqTable }
 */
export function huffmanEncode(imageData) {
  const gray = getGrayscaleData(imageData);
  const freq = buildFrequencyTable(gray);
  const tree = buildHuffmanTree(freq);
  const codebook = generateCodebook(tree);

  let encodedBits = '';
  for (const val of gray) {
    encodedBits += codebook[val] || '0';
  }

  const originalSize = gray.length * 8; // bits
  const encodedSize = encodedBits.length; // bits
  const ratio = ((1 - encodedSize / originalSize) * 100).toFixed(1);

  // Hitung rata-rata panjang kode
  const totalSymbols = gray.length;
  let avgCodeLen = 0;
  for (let i = 0; i < 256; i++) {
    if (freq[i] > 0 && codebook[i]) {
      avgCodeLen += (freq[i] / totalSymbols) * codebook[i].length;
    }
  }

  return {
    codebook,
    encodedBits: encodedBits.substring(0, 200), // untuk display
    originalSize,
    encodedSize,
    ratio: parseFloat(ratio),
    tree,
    freqTable: freq,
    avgCodeLen: avgCodeLen.toFixed(2),
    uniqueSymbols: Object.keys(codebook).length
  };
}

/**
 * Visualisasi Huffman Tree pada canvas
 */
export function drawHuffmanTree(canvas, tree, codebook) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0a0a15';
  ctx.fillRect(0, 0, W, H);

  if (!tree) return;

  // Hitung kedalaman dan lebar
  function getDepth(node) {
    if (!node) return 0;
    return 1 + Math.max(getDepth(node.left), getDepth(node.right));
  }

  const depth = Math.min(getDepth(tree), 6); // limit ke 6 level
  const nodeRadius = 16;
  const levelH = Math.floor((H - 40) / depth);

  function drawNode(node, x, y, level, spread) {
    if (!node || level > depth) return;

    const childSpread = spread * 0.5;
    const childY = y + levelH;

    // Draw edges first
    ctx.strokeStyle = 'rgba(124, 58, 237, 0.3)';
    ctx.lineWidth = 1;

    if (node.left) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - childSpread, childY);
      ctx.stroke();
      drawNode(node.left, x - childSpread, childY, level + 1, childSpread);
    }

    if (node.right) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + childSpread, childY);
      ctx.stroke();
      drawNode(node.right, x + childSpread, childY, level + 1, childSpread);
    }

    // Draw node
    const isLeaf = node.symbol !== null;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, nodeRadius);

    if (isLeaf) {
      gradient.addColorStop(0, 'rgba(16, 185, 129, 0.8)');
      gradient.addColorStop(1, 'rgba(16, 185, 129, 0.2)');
    } else {
      gradient.addColorStop(0, 'rgba(124, 58, 237, 0.8)');
      gradient.addColorStop(1, 'rgba(124, 58, 237, 0.2)');
    }

    ctx.beginPath();
    ctx.arc(x, y, nodeRadius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = isLeaf ? 'rgba(16, 185, 129, 0.8)' : 'rgba(124, 58, 237, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isLeaf) {
      ctx.font = `bold 9px JetBrains Mono, monospace`;
      ctx.fillText(`${node.symbol}`, x, y - 4);
      ctx.font = `8px JetBrains Mono, monospace`;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      const freq = node.freq > 999 ? `${(node.freq/1000).toFixed(1)}k` : node.freq;
      ctx.fillText(freq, x, y + 5);
    } else {
      ctx.font = `bold 10px Inter, sans-serif`;
      const f = node.freq > 999 ? `${(node.freq/1000).toFixed(1)}k` : node.freq;
      ctx.fillText(f, x, y);
    }
  }

  drawNode(tree, W / 2, 30, 1, W * 0.3);
}

// ============================================================
// LSB STEGANOGRAPHY — IMAGE
// ============================================================

const STEG_DELIMITER = '\x00\x01\x00\x01'; // 4-char end marker

/**
 * LSB Encode: sisipkan pesan ke dalam gambar PNG
 * Modifikasi bit LSB dari channel R, G, B setiap piksel
 * Returns: modified ImageData
 */
export function lsbEncodeImage(imageData, message) {
  const data = new Uint8ClampedArray(imageData.data);
  const fullMsg = message + STEG_DELIMITER;

  // Convert message to binary
  let bits = '';
  for (let i = 0; i < fullMsg.length; i++) {
    const code = fullMsg.charCodeAt(i);
    bits += code.toString(2).padStart(16, '0'); // 16-bit Unicode
  }

  // Check capacity
  const maxBits = (data.length / 4) * 3; // 3 channels per pixel
  if (bits.length > maxBits) {
    throw new Error(`Pesan terlalu panjang! Kapasitas: ${Math.floor(maxBits / 16)} karakter`);
  }

  let bitIdx = 0;
  for (let i = 0; i < data.length && bitIdx < bits.length; i += 4) {
    // R channel
    if (bitIdx < bits.length) {
      data[i] = (data[i] & 0xFE) | parseInt(bits[bitIdx++]);
    }
    // G channel
    if (bitIdx < bits.length) {
      data[i + 1] = (data[i + 1] & 0xFE) | parseInt(bits[bitIdx++]);
    }
    // B channel
    if (bitIdx < bits.length) {
      data[i + 2] = (data[i + 2] & 0xFE) | parseInt(bits[bitIdx++]);
    }
  }

  return new ImageData(data, imageData.width, imageData.height);
}

/**
 * LSB Decode: ekstrak pesan dari gambar yang telah diencode
 * Returns: string pesan yang tersembunyi
 */
export function lsbDecodeImage(imageData) {
  const data = imageData.data;
  let bits = '';

  for (let i = 0; i < data.length; i += 4) {
    bits += (data[i] & 1).toString();
    bits += (data[i + 1] & 1).toString();
    bits += (data[i + 2] & 1).toString();
  }

  let message = '';
  for (let i = 0; i + 15 < bits.length; i += 16) {
    const charCode = parseInt(bits.substr(i, 16), 2);
    const char = String.fromCharCode(charCode);
    message += char;
    // Check for delimiter
    if (message.length >= STEG_DELIMITER.length &&
        message.endsWith(STEG_DELIMITER)) {
      return message.slice(0, -STEG_DELIMITER.length);
    }
    // Safety limit
    if (message.length > 10000) break;
  }

  return message || '[Tidak ada pesan tersembunyi]';
}

/**
 * Hitung kapasitas steganografi gambar
 */
export function getImageCapacity(imageData) {
  const pixels = imageData.width * imageData.height;
  const maxChars = Math.floor((pixels * 3) / 16); // 3 bit/pixel, 16 bit/char
  return maxChars;
}

/**
 * Buat visualisasi perbandingan LSB (amplifikasi perbedaan)
 */
export function createLSBVisualization(imageData) {
  const data = imageData.data;
  const vis = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    vis[i] = (data[i] & 1) * 255;       // R LSB
    vis[i + 1] = (data[i + 1] & 1) * 255; // G LSB
    vis[i + 2] = (data[i + 2] & 1) * 255; // B LSB
    vis[i + 3] = 255;
  }

  return new ImageData(vis, imageData.width, imageData.height);
}
