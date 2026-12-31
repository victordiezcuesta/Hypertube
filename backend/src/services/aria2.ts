import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { openSync } from 'node:fs';

import { config } from '../config';

const RPC_URL = 'http://127.0.0.1:6800/jsonrpc';
const MAX_TORRENT_BYTES = 2 * 1024 * 1024; // un .torrent de película no pasa de unos KB
const LOG_FILE = '/storage/aria2.log';
const VIDEO_PREFERENCE = ['.mp4', '.webm', '.mkv', '.avi', '.ogv'];

// Las descargas van aquí. Cuando terminan, se mueven a /storage/movies
export const DOWNLOAD_DIR = '/storage/incomplete';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Estado de una descarga: nombre, tamaño total, progreso y motivo de error si lo hay
export interface DownloadStatus
{
	gid: string;
	status: string;
	totalLength: number;
	completedLength: number;
	name: string | null;
	errorCode: string | null;
	errorMessage: string | null;
}

// Llamada JSON-RPC a aria2. El secreto va como primer parámetro ("token:...")
export async function rpc<T>(method: string, params: unknown[] = []): Promise<T>
{
	const res = await fetch(RPC_URL, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 'hypertube',
			method,
			params: [`token:${config.aria2Secret}`, ...params],
		}),
		signal: AbortSignal.timeout(5000),
	});

	const data = (await res.json()) as { result?: T; error?: { message: string } };
	if (data.error)
		throw new Error(`aria2 ${method}: ${data.error.message}`);
	return data.result as T;
}

async function isRunning(): Promise<boolean>
{
	try
	{
		await rpc('aria2.getVersion');
		return true;
	}
	catch
	{
		return false;
	}
}

export async function startAria2()
{
	await fs.mkdir(DOWNLOAD_DIR, { recursive: true });

	if (await isRunning())
		return;

	// El log va a un fichero, no a una tubería: si el proceso padre muere, aria2 no se rompe
	const logFd = openSync(LOG_FILE, 'a');

	const child = spawn('aria2c', [
		'--enable-rpc',
		'--rpc-listen-port=6800',
		`--rpc-secret=${config.aria2Secret}`,
		`--dir=${DOWNLOAD_DIR}`,
		'--seed-time=0',
		'--seed-ratio=0',
		'--quiet=true',
	], {
		detached: true,               // aria2 vive aunque muera el proceso que lo arrancó
		stdio: ['ignore', logFd, logFd],
	});

	child.on('error', (err) => console.error('aria2c no se pudo arrancar:', err));
	child.unref();                    // el backend no espera a aria2

	for (let i = 0; i < 40; i++)
	{
		await sleep(250);
		if (await isRunning())
			return;
	}

	const log = await fs.readFile(LOG_FILE, 'utf8').catch(() => '');
	throw new Error(`aria2 no respondió tras arrancar. Últimas líneas del log: ${log.slice(-500)}`);
}

// Descarga el .torrent desde la URL guardada en la base de datos. Solo acepta respuestas que empiezan como un torrent (bencode: "d...").
export async function fetchTorrentFile(url: string): Promise<Buffer>
{
	const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
	if (!res.ok)
		throw new Error(`No se pudo descargar el .torrent (${res.status})`);

	const buf = Buffer.from(await res.arrayBuffer());
	if (buf.length === 0 || buf.length > MAX_TORRENT_BYTES)
		throw new Error('El .torrent tiene un tamaño no válido');
	if (buf[0] !== 0x64) // 'd': el diccionario bencode con el que empiezan todos los .torrent
		throw new Error('La respuesta no es un fichero .torrent');

	return buf;
}

// Añade el torrent en pausa para conocer su nombre y tamaño sin empezar a descargar. Devuelve el gid de aria2 (identificador de la descarga).
export async function addPaused(torrent: Buffer): Promise<string>
{
	return rpc<string>('aria2.addTorrent', [torrent.toString('base64'), [], { pause: 'true' }]);
}

export async function tellStatus(gid: string): Promise<DownloadStatus>
{
	const s = await rpc<{
		gid: string;
		status: string;
		totalLength: string;
		completedLength: string;
		errorCode?: string;
		errorMessage?: string;
		bittorrent?: { info?: { name?: string } };
	}>('aria2.tellStatus', [gid]);

	return {
		gid: s.gid,
		status: s.status,
		totalLength: Number(s.totalLength),
		completedLength: Number(s.completedLength),
		name: s.bittorrent?.info?.name ?? null,
		errorCode: s.errorCode ?? null,
		errorMessage: s.errorMessage ?? null,
	};
}

// Cancela y elimina una descarga de aria2
export async function removeDownload(gid: string): Promise<void>
{
	await rpc('aria2.forceRemove', [gid]).catch(() => {});
	await rpc('aria2.removeDownloadResult', [gid]).catch(() => {});
}

// Tamaño total en bytes sumando los ficheros del torrent. Más fiable que totalLength de tellStatus cuando la descarga está en pausa.
export async function totalSize(gid: string): Promise<number>
{
	const files = await rpc<{ path: string; length: string; selected: string }[]>('aria2.getFiles', [gid]);
	return files
		.filter((f) => f.selected === 'true')
		.reduce((sum, f) => sum + Number(f.length), 0);
}

// Reanuda una descarga que estaba en pausa
export async function resume(gid: string): Promise<void>
{
	await rpc('aria2.unpause', [gid]);
}

// Devuelve el índice (base 1, como aria2) del vídeo que queremos bajar
export async function pickVideoFile(gid: string): Promise<number | null>
{
	const files = await rpc<{ index: string; path: string; length: string }[]>('aria2.getFiles', [gid]);

	// Primero por formato preferido; dentro del mismo formato, el más grande
	for (const ext of VIDEO_PREFERENCE)
	{
		const match = files
			.filter((f) => f.path.toLowerCase().endsWith(ext))
			.sort((a, b) => Number(b.length) - Number(a.length))[0];

		if (match)
			return Number(match.index);
	}

	return null;
}

// Deja seleccionado solo el fichero indicado
export async function selectOnlyFile(gid: string, index: number): Promise<void>
{
	await rpc('aria2.changeOption', [gid, { 'select-file': String(index) }]);
}

// Busca si aria2 ya tiene esa descarga (activa, en cola o parada) y devuelve su gid
export async function findByInfoHash(infoHash: string): Promise<string | null>
{
	const lists = await Promise.all([
		rpc<{ gid: string; infoHash: string }[]>('aria2.tellActive'),
		rpc<{ gid: string; infoHash: string }[]>('aria2.tellWaiting', [0, 1000]),
		rpc<{ gid: string; infoHash: string }[]>('aria2.tellStopped', [0, 1000]),
	]);

	return lists.flat().find((d) => d.infoHash === infoHash)?.gid ?? null;
}