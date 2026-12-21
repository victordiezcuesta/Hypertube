import fs from 'node:fs/promises';

import { pool } from '../db/pool';
import { config } from '../config';

// Espacio ocupado por las películas completas
export async function usedBytes(): Promise<number>
{
	const { rows } = await pool.query(
		'SELECT COALESCE(SUM(file_size), 0)::bigint AS used FROM movies WHERE file_path IS NOT NULL',
	);
	return Number(rows[0].used);
}

// Borra las películas menos vistas hasta dejar sitio para `needed` bytes.
// keepId es la película que se está descargando o viendo: nunca se borra.
export async function ensureSpace(needed: number, keepId: number)
{
	let used = await usedBytes();

	while (used + needed > config.maxStorageBytes)
	{
		const { rows } = await pool.query(
			`SELECT id, file_path, file_size FROM movies
			WHERE file_path IS NOT NULL AND id <> $1
			ORDER BY COALESCE(last_watched_at, downloaded_at) ASC NULLS FIRST
			LIMIT 1`,
			[keepId],
		);

		const victim = rows[0];
		if (!victim)
			throw new Error('No hay espacio suficiente y no hay películas que se puedan borrar');

		await fs.rm(victim.file_path, { force: true });
		await pool.query(
			'UPDATE movies SET file_path = NULL, file_size = NULL, downloaded_at = NULL WHERE id = $1',
			[victim.id],
		);

		used -= Number(victim.file_size);
	}
}