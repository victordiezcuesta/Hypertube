import fs from 'node:fs/promises';
import path from 'node:path';

import { pool } from '../db/pool';
import { ensureSpace } from './storage';
import { fetchTorrentFile, addPaused, totalSize, resume, removeDownload, DOWNLOAD_DIR } from './aria2';

export interface StartResult
{
	status: 'downloading' | 'ready';
	movieId: number;
}

// Empieza la descarga de una película del catálogo.
// Si ya está en el servidor, no vuelve a bajarla.
export async function startDownload(movieId: number): Promise<StartResult>
{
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
	const gid = await addPaused(torrent);

	try
	{
		// Esperamos a que aria2 lea los metadatos antes de conocer el tamaño
		const size = await waitForSize(gid);

		// Pedimos sitio antes de bajar nada. Si no hay, ensureSpace lanza error
		await ensureSpace(size, movieId);

		await resume(gid);
	}
	catch (err)
	{
		await removeDownload(gid);
		throw err;
	}

	return { status: 'downloading', movieId };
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