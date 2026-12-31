import { pool } from '../db/pool';
import { ensureSpace } from './storage';
import { startAria2, fetchTorrentFile, addPaused, totalSize, resume, removeDownload, rpc, pickVideoFile, selectOnlyFile, DOWNLOAD_DIR, findByInfoHash } from './aria2';
import { infoHashOf } from '../utils/torrent';

export interface StartResult
{
	status: 'downloading' | 'ready';
	movieId: number;
}

// Empieza la descarga de una película del catálogo. Si ya está en el servidor, no vuelve a bajarla.
export async function startDownload(movieId: number): Promise<StartResult>
{
	await startAria2(); // idempotente: si ya corre, no hace nada

	const { rows } = await pool.query(
		'SELECT id, file_path, torrent_url, downloaded_at FROM movies WHERE id = $1',
		[movieId],
	);
	const movie = rows[0];
	if (!movie)
		throw new Error('Película no encontrada');

	// Ya descargada: la servimos desde el disco, sin tocar aria2
	if (movie.file_path)
	{
		await pool.query('UPDATE movies SET last_watched_at = now() WHERE id = $1', [movieId]);
		return { status: 'ready', movieId };
	}

	if (!movie.torrent_url)
		throw new Error('Esta película no tiene enlace de descarga');

	const torrent = await fetchTorrentFile(movie.torrent_url);

	// Si aria2 ya tiene este torrent, reutilizamos esa descarga en vez de añadir otra
	const existingGid = await findByInfoHash(infoHashOf(torrent));
	if (existingGid)
	{
		await pool.query('UPDATE movies SET aria2_gid = $1 WHERE id = $2', [existingGid, movieId]);
		await resume(existingGid).catch(() => {}); // si ya estaba activa, aria2 da error y no pasa nada
		return { status: 'downloading', movieId };
	}

	const gid = await addPaused(torrent);

	await pool.query('UPDATE movies SET aria2_gid = $1 WHERE id = $2', [gid, movieId]);
	try
	{
		// Esperamos a tener la lista de ficheros (metadatos)
		await waitForFiles(gid);

		const videoIndex = await pickVideoFile(gid);
		if (videoIndex === null)
			throw new Error('El torrent no contiene ningún vídeo compatible');

		await selectOnlyFile(gid, videoIndex);

		const size = await waitForSize(gid);
		await ensureSpace(size, movieId);
		await resume(gid);
	}
	catch (err)
	{
		await removeDownload(gid);
		await pool.query('UPDATE movies SET aria2_gid = NULL WHERE id = $1', [movieId]);
		throw err;
	}

	return { status: 'downloading', movieId };
}

// Espera a que aria2 tenga la lista de ficheros del torrent (metadatos leídos)
async function waitForFiles(gid: string): Promise<void>
{
	for (let i = 0; i < 20; i++)
	{
		const files = await rpc<{ path: string }[]>('aria2.getFiles', [gid]);
		if (files.length > 0)
			return;
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error('aria2 no leyó la lista de ficheros del torrent');
}

// Espera a que aria2 tenga la lista de ficheros del torrent (puede tardar un poco)
async function waitForSize(gid: string): Promise<number>
{
	for (let i = 0; i < 20; i++)
	{
		const size = await totalSize(gid);
		if (size > 0)
			return size;
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error('aria2 no leyó el tamaño del torrent');
}