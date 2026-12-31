import crypto from 'node:crypto';

// Devuelve la posición justo después del valor bencode que empieza en pos
function skipValue(buf: Buffer, pos: number): number
{
	const c = String.fromCharCode(buf[pos]);

	if (c === 'i') // entero: i<número>e
		return buf.indexOf('e', pos) + 1;

	if (c === 'l' || c === 'd') // lista o diccionario: elementos hasta la 'e' final
	{
		let p = pos + 1;
		while (buf[p] !== 0x65)
			p = skipValue(buf, p);
		return p + 1;
	}

	// cadena: <longitud>:<datos>
	const colon = buf.indexOf(':', pos);
	return colon + 1 + Number(buf.toString('ascii', pos, colon));
}

// infoHash de un .torrent: SHA-1 de los bytes del campo "info" tal cual vienen
export function infoHashOf(torrent: Buffer): string
{
	let pos = 1; // saltamos la 'd' inicial del diccionario principal

	while (torrent[pos] !== 0x65)
	{
		const keyEnd = skipValue(torrent, pos);
		const key = torrent.toString('utf8', torrent.indexOf(':', pos) + 1, keyEnd);
		const valueEnd = skipValue(torrent, keyEnd);

		if (key === 'info')
			return crypto.createHash('sha1').update(torrent.subarray(keyEnd, valueEnd)).digest('hex');

		pos = valueEnd;
	}

	throw new Error('El .torrent no tiene campo info');
}