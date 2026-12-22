import { pool } from '../db/pool';
import { findMovie, findMovieByImdbId, type SortDir, type SortKey } from './tmdb';
import { getPopularArchive, searchArchive, toWords, type SourceMovie } from './archive';

const PAGE_SIZE = 20;

// Lista cerrada de columnas: nunca metemos en el SQL texto del usuario
const SORT_COLUMNS: Record<SortKey, string> = {
	popularity: 'tmdb_popularity',
	name: 'lower(title)',
	rating: 'imdb_rating',
	year: 'year',
};

let catalogSync: Promise<void> | null = null;

interface ListOptions
{
	page: number;
	sort: SortKey;
	dir: SortDir;
	query: string;
	year?: number;
	minRating?: number;
	genre?: number;
}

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
				torrent_url = EXCLUDED.torrent_url`,
			[m.source, m.sourceId, m.title, m.year, m.downloads, m.poster, m.torrentUrl],
		);
	}
}
async function enrichMovie(m: { id: number; title: string; year: number | null; imdb_id: string | null })
{
	try
	{
		// Primero por id de IMDb; si no hay o no encuentra nada, por título
		const found = (m.imdb_id ? await findMovieByImdbId(m.imdb_id) : null)
			?? await findMovie(m.title, m.year);

		await pool.query(
			`UPDATE movies SET
				imdb_rating = $1,
				poster = COALESCE($2, poster),
				genre_ids = $3,
				year = COALESCE(year, $4),
				tmdb_popularity = $5,
				tmdb_id = $6,
				tmdb_checked = true
			WHERE id = $7`,
			[
				found?.rating ?? null,
				found?.poster ?? null,
				found?.genreIds ?? [],
				found?.year ?? null,
				found?.popularity ?? null,
				found?.tmdbId ?? null,
				m.id,
			],
		);
	}
	catch (err)
	{
		console.error(err); // queda sin marcar y se reintentará
	}
}

// Completa las películas pendientes, de 5 en 5 para no saturar TMDb
export async function enrichMovies()
{
	const { rows } = await pool.query('SELECT id, title, year, imdb_id FROM movies WHERE NOT tmdb_checked');

	for (let i = 0; i < rows.length; i += 5)
		await Promise.all(rows.slice(i, i + 5).map(enrichMovie));
}

// Importa el catálogo una sola vez por arranque del backend
export function syncCatalog()
{
	if (!catalogSync)
	{
		catalogSync = getPopularArchive().then(saveMovies).then(enrichMovies).catch((err) => {
			console.error(err);
			catalogSync = null; // si falla, se reintenta en la siguiente visita
		});
	}
	return catalogSync;
}

// Trae de la fuente lo que coincida con la búsqueda y lo guarda
export async function searchSources(query: string)
{
	try
	{
		await saveMovies(await searchArchive(query));
		await enrichMovies();
	}
	catch (err)
	{
		console.error(err); // si la fuente falla, se busca en lo que ya tenemos
	}
}

export async function listMovies(o: ListOptions)
{
	const where = `WHERE NOT EXISTS (SELECT 1 FROM unnest($1::text[]) AS w WHERE position(w in lower(title)) = 0)
		AND ($2::int IS NULL OR year = $2)
		AND ($3::numeric IS NULL OR imdb_rating >= $3)
		AND ($4::int IS NULL OR $4 = ANY(genre_ids))`;
	const words = toWords(o.query);
	if (o.query && words.length === 0)
		words.push(o.query.toLowerCase()); // búsqueda solo con símbolos
	const values = [words, o.year ?? null, o.minRating ?? null, o.genre ?? null];
	const count = await pool.query(`SELECT count(*)::int AS total FROM movies ${where}`, values);
	const { rows } = await pool.query(
		`SELECT id, title, year, imdb_rating::float8 AS rating, poster
		FROM movies ${where}
		ORDER BY ${SORT_COLUMNS[o.sort]} ${o.dir === 'asc' ? 'ASC' : 'DESC'} NULLS LAST, id
		LIMIT ${PAGE_SIZE} OFFSET $5`,
		[...values, (o.page - 1) * PAGE_SIZE],
	);

	return { movies: rows, page: o.page, totalPages: Math.ceil(count.rows[0].total / PAGE_SIZE) };
}

// Devuelve la ficha de una película, o null si no existe
export async function getMovie(id: number)
{
	const { rows } = await pool.query(
		`SELECT id, title, year, imdb_rating::float8 AS rating, poster, synopsis, genre_ids, tmdb_id
		FROM movies WHERE id = $1`,
		[id],
	);
	return rows[0] ?? null;
}