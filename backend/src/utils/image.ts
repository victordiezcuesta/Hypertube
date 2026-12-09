// Devuelve la extensión según los primeros bytes del archivo, o null si no es una imagen permitida
export function detectImageExt(buf: Buffer): 'jpg' | 'png' | 'webp' | null
{
	// JPEG: FF D8 FF
	if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
		return 'jpg';

	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
		return 'png';

	// WebP: "RIFF" .... "WEBP"
	if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')
		return 'webp';

	return null;
}