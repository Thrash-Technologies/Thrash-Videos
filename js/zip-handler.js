/* Thrash Video Tools — dependency-free ZIP writer (STORED method, no compression) */

const zipHandler = (() => {
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xFF];
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  // DOS date/time from a timestamp (default to 1980-01-01 if invalid)
  function dosDateTime(ts) {
    const d = ts ? new Date(ts) : new Date(1980, 0, 1);
    const year = d.getFullYear();
    if (year < 1980) { return { time: 0, date: 0x2021 }; } // 1980-01-01 00:00
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() / 2);
    const dosDate = ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time: dosTime, date: dosDate };
  }

  function uint8ToString(u8) {
    // Latin-1 safe conversion for file names (ASCII assumed)
    let s = '';
    for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return s;
  }

  function stringToUint8(s) {
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }

  // Build a ZIP archive (STORED entries) from [{name, data: Uint8Array}]
  function createZip(files) {
    const entries = [];
    let offset = 0;
    const now = Date.now();

    for (const file of files) {
      const nameBytes = stringToUint8(file.name);
      const data = file.data || new Uint8Array(0);
      const crc = crc32(data);
      const { time, date } = dosDateTime(now);

      // Local file header
      const lfh = new Uint8Array(30 + nameBytes.length);
      let p = 0;
      writeUint32(lfh, p, 0x04034b50); p += 4;        // signature
      writeUint16(lfh, p, 20); p += 2;                // version needed
      writeUint16(lfh, p, 0); p += 2;                 // flag
      writeUint16(lfh, p, 0); p += 2;                 // method STORED
      writeUint16(lfh, p, time); p += 2;              // mod time
      writeUint16(lfh, p, date); p += 2;              // mod date
      writeUint32(lfh, p, crc); p += 4;               // crc32
      writeUint32(lfh, p, data.byteLength); p += 4;   // compressed size
      writeUint32(lfh, p, data.byteLength); p += 4;   // uncompressed size
      writeUint16(lfh, p, nameBytes.length); p += 2;  // name length
      writeUint16(lfh, p, 0); p += 2;                 // extra length

      entries.push({ lfh, nameBytes, data, offset });
      offset += lfh.length + nameBytes.length + data.byteLength;
    }

    // Central directory
    const cdParts = [];
    let cdOffset = offset;
    for (const e of entries) {
      const nameBytes = e.nameBytes;
      const cd = new Uint8Array(46 + nameBytes.length);
      let p = 0;
      writeUint32(cd, p, 0x02014b50); p += 4;
      writeUint16(cd, p, 20); p += 2;                 // version made by
      writeUint16(cd, p, 20); p += 2;                 // version needed
      writeUint16(cd, p, 0); p += 2;                  // flag
      writeUint16(cd, p, 0); p += 2;                  // method STORED
      const dt = dosDateTime(Date.now());
      writeUint16(cd, p, dt.time); p += 2;
      writeUint16(cd, p, dt.date); p += 2;
      writeUint32(cd, p, crc32(e.data)); p += 4;
      writeUint32(cd, p, e.data.byteLength); p += 4;
      writeUint32(cd, p, e.data.byteLength); p += 4;
      writeUint16(cd, p, nameBytes.length); p += 2;
      writeUint16(cd, p, 0); p += 2;                  // extra
      writeUint16(cd, p, 0); p += 2;                  // comment
      writeUint16(cd, p, 0); p += 2;                  // disk start
      writeUint16(cd, p, 0); p += 2;                  // internal attr
      writeUint32(cd, p, 0x010020); p += 4;           // external attr (regular file)
      writeUint32(cd, p, e.offset); p += 4;           // local header offset
      cd.set(nameBytes, p);
      cdParts.push(cd);
      offset += cd.byteLength;
    }
    const cdSize = offset - cdOffset;

    // End of central directory
    const eocd = new Uint8Array(22);
    let p = 0;
    writeUint32(eocd, p, 0x06054b50); p += 4;
    writeUint16(eocd, p, 0); p += 2;                  // disk
    writeUint16(eocd, p, 0); p += 2;                  // cd disk
    writeUint16(eocd, p, entries.length); p += 2;     // entries this disk
    writeUint16(eocd, p, entries.length); p += 2;     // entries total
    writeUint32(eocd, p, cdSize); p += 4;             // cd size
    writeUint32(eocd, p, cdOffset); p += 4;           // cd offset
    writeUint16(eocd, p, 0); p += 2;                  // comment length

    // Assemble
    const total = offset + eocd.length;
    const out = new Uint8Array(total);
    p = 0;
    for (const e of entries) {
      out.set(e.lfh, p); p += e.lfh.length;
      out.set(e.nameBytes, p); p += e.nameBytes.length;
      out.set(e.data, p); p += e.data.byteLength;
    }
    for (const cd of cdParts) {
      out.set(cd, p); p += cd.byteLength;
    }
    out.set(eocd, p);

    return new Blob([out], { type: 'application/zip' });
  }

  function writeUint16(u8, off, val) {
    u8[off] = val & 0xFF;
    u8[off + 1] = (val >>> 8) & 0xFF;
  }
  function writeUint32(u8, off, val) {
    u8[off] = val & 0xFF;
    u8[off + 1] = (val >>> 8) & 0xFF;
    u8[off + 2] = (val >>> 16) & 0xFF;
    u8[off + 3] = (val >>> 24) & 0xFF;
  }

  return { createZip };
})();
