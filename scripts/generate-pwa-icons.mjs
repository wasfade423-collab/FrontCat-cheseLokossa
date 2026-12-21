/**
 * Generates minimal valid PNG icons (blue field + gold cross) for PWA install.
 * Usage: node scripts/generate-pwa-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const staticDir = join(__dirname, '..', 'static');

const PRIMARY = [0x1f, 0x3a, 0x5f, 0xff];
const ACCENT = [0xc9, 0xa2, 0x27, 0xff];

function crc32(buf) {
	let c = ~0;
	for (let i = 0; i < buf.length; i++) {
		c ^= buf[i];
		for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
	}
	return ~c >>> 0;
}

function chunk(type, data) {
	const typeBuf = Buffer.from(type, 'ascii');
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length);
	const crcBuf = Buffer.alloc(4);
	crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
	return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makePng(size, { maskable = false } = {}) {
	const raw = Buffer.alloc((size * 4 + 1) * size);
	const scale = maskable ? 0.72 : 1;
	const arm = Math.max(2, Math.round(size * 0.06 * scale));
	const cx = Math.floor(size / 2);
	const cy = Math.floor(size / 2);
	const halfV = Math.round(size * 0.32 * scale);
	const halfH = Math.round(size * 0.28 * scale);

	for (let y = 0; y < size; y++) {
		const row = y * (size * 4 + 1);
		raw[row] = 0;
		for (let x = 0; x < size; x++) {
			const inVert = Math.abs(x - cx) < arm && Math.abs(y - cy) < halfV;
			const inHoriz = Math.abs(y - cy) < arm && Math.abs(x - cx) < halfH;
			const color = inVert || inHoriz ? ACCENT : PRIMARY;
			const i = row + 1 + x * 4;
			raw[i] = color[0];
			raw[i + 1] = color[1];
			raw[i + 2] = color[2];
			raw[i + 3] = color[3];
		}
	}

	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(size, 0);
	ihdr.writeUInt32BE(size, 4);
	ihdr[8] = 8;
	ihdr[9] = 6;
	ihdr[10] = 0;
	ihdr[11] = 0;
	ihdr[12] = 0;

	const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
	return Buffer.concat([
		sig,
		chunk('IHDR', ihdr),
		chunk('IDAT', deflateSync(raw, { level: 9 })),
		chunk('IEND', Buffer.alloc(0))
	]);
}

for (const size of [192, 512]) {
	const out = join(staticDir, `pwa-${size}.png`);
	writeFileSync(out, makePng(size));
	console.log('wrote', out);

	const maskableOut = join(staticDir, `pwa-${size}-maskable.png`);
	writeFileSync(maskableOut, makePng(size, { maskable: true }));
	console.log('wrote', maskableOut);
}
