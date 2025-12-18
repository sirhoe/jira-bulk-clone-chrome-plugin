// Simple script to create placeholder PNG icons
// These are minimal valid PNG files with a white "J" on blue background

const fs = require('fs');
const path = require('path');

// Minimal PNG creator
function createPNG(size) {
  // PNG header
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

  // Create IHDR chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0);  // width
  ihdrData.writeUInt32BE(size, 4);  // height
  ihdrData.writeUInt8(8, 8);        // bit depth
  ihdrData.writeUInt8(2, 9);        // color type (RGB)
  ihdrData.writeUInt8(0, 10);       // compression
  ihdrData.writeUInt8(0, 11);       // filter
  ihdrData.writeUInt8(0, 12);       // interlace

  const ihdr = createChunk('IHDR', ihdrData);

  // Create raw image data (RGB pixels)
  const rawData = [];
  for (let y = 0; y < size; y++) {
    rawData.push(0); // filter byte
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      let isJ = false;
      
      // Stem
      if (u >= 0.6 && u <= 0.8 && v >= 0.15 && v <= 0.75) isJ = true;
      // Bottom curve
      if (u >= 0.3 && u <= 0.8 && v >= 0.75 && v <= 0.9) isJ = true;
      // Left tip
      if (u >= 0.3 && u <= 0.5 && v >= 0.6 && v <= 0.75) isJ = true;

      if (isJ) {
        // White (#FFFFFF)
        rawData.push(0xFF); // R
        rawData.push(0xFF); // G
        rawData.push(0xFF); // B
      } else {
        // Blue (#0052CC)
        rawData.push(0x00); // R
        rawData.push(0x52); // G
        rawData.push(0xCC); // B
      }
    }
  }

  // Compress with zlib
  const zlib = require('zlib');
  const compressed = zlib.deflateSync(Buffer.from(rawData));

  const idat = createChunk('IDAT', compressed);

  // IEND chunk
  const iend = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdr, idat, iend]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);

  const typeBuffer = Buffer.from(type);
  const crc = crc32(Buffer.concat([typeBuffer, data]));

  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc >>> 0);

  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

// CRC32 implementation
function crc32(buffer) {
  let crc = 0xFFFFFFFF;
  const table = makeCRCTable();

  for (let i = 0; i < buffer.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ buffer[i]) & 0xFF];
  }

  return crc ^ 0xFFFFFFFF;
}

function makeCRCTable() {
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = ((c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1));
    }
    table[n] = c;
  }
  return table;
}

// Create icons directory
const iconsDir = path.join(__dirname, '..', 'public', 'icons');
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// Generate icons
const sizes = [16, 48, 128];
sizes.forEach(size => {
  const png = createPNG(size);
  const filepath = path.join(iconsDir, `icon${size}.png`);
  // Overwrite existing files
  if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
  }
  fs.writeFileSync(filepath, png);
  console.log(`Created ${filepath}`);
});

console.log('Icons created successfully!');
