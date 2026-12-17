import { pool } from '../db/pool';
import type { SourceMovie } from './archive';

// Guarda las películas de una fuente. Si ya estaban, actualiza sus datos
export async function saveMovies(movies: SourceMovie[])
{
	for (const m of movies)
	{
		await pool.query(
			`INSERT INTO movies (source, source_id, title, year, downloads, poster, torrent_url)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			ON CONFLICT (source, source_id) DO UPDATE SET
				title = EXCLUDED.title,
				year = EXCLUDED.year,
				downloads = EXCLUDED.downloads,
				poster = EXCLUDED.poster,
				torrent_url = EXCLUDED.torrent_url`,
			[m.source, m.sourceId, m.title, m.year, m.downloads, m.poster, m.torrentUrl],
		);
	}
}