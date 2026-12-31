import fs from 'node:fs/promises';
import path from 'node:path';

import { pool } from '../db/pool';
import { rpc, tellStatus, removeDownload } from './aria2';

const MOVIES_DIR = '/storage/movies'; // las películas terminadas se quedan aquí
const INTERVAL_MS = 5000;

let running = false; // evita que dos vueltas se pisen si una tarda más de 5 s

// Mueve el vídeo terminado a MOVIES_DIR y guarda en la base de datos dónde está
async function finishDownload(movieId: number, gid: string)
{
	const files = await rpc<{ path: string; length: string; selected: string }[]>('aria2.getFiles', [gid]);
	const video = files.find((f) => f.selected === 'true');
	if (!video)
		throw new Error(`la descarga ${gid} no tiene ningún fichero seleccionado`);

	await fs.mkdir(MOVIES_DIR, { recursive: true });
	const target = path.join(MOVIES_DIR, path.basename(video.path));
	await fs.rename(video.path, target);

	// Primero la base de datos, después aria2: si algo falla, el gid sigue ahí y se reintenta
	await pool.query(
		`UPDATE movies SET
			file_path = $1,
			file_size = $2,
			downloaded_at = now(),
			aria2_gid = NULL
		WHERE id = $3`,
		[target, Number(video.length), movieId],
	);
	await removeDownload(gid);

	console.log(`watcher: película ${movieId} lista en ${target}`);
}

// Una vuelta: revisa todas las descargas activas de la base de datos
async function tick()
{
	if (running)
		return;
	running = true;

	try
	{
		const { rows } = await pool.query<{ id: number; aria2_gid: string }>(
			'SELECT id, aria2_gid FROM movies WHERE aria2_gid IS NOT NULL',
		);

		for (const row of rows)
		{
			try
			{
				const status = await tellStatus(row.aria2_gid);

				if (status.status === 'complete')
				{
					await finishDownload(row.id, row.aria2_gid);
				}
				else if (status.status === 'error' || status.status === 'removed')
				{
					console.error(
						`watcher: película ${row.id}: descarga ${status.status}` +
						` (código ${status.errorCode ?? '?'}): ${status.errorMessage ?? 'sin mensaje'}`,
					);
					await removeDownload(row.aria2_gid);
					await pool.query('UPDATE movies SET aria2_gid = NULL WHERE id = $1', [row.id]);
				}
				// 'active', 'waiting' o 'paused': todavía en curso, no hacemos nada
			}
			catch (err)
			{
				// aria2 ya no conoce ese gid (por ejemplo, tras reiniciar): limpiamos para no reintentarlo siempre
				if (err instanceof Error && /not found/i.test(err.message))
					await pool.query('UPDATE movies SET aria2_gid = NULL WHERE id = $1', [row.id]);
				else
					console.error(`watcher: película ${row.id}:`, err);
			}
		}
	}
	catch (err)
	{
		console.error('watcher:', err);
	}
	finally
	{
		running = false;
	}
}

// Arranca el vigilante. Se llama una vez al iniciar el backend
export function startWatcher()
{
	setInterval(() => {
		void tick();
	}, INTERVAL_MS);
}