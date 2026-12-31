import { Router } from 'express';

import { requireAuth } from '../middleware/auth';
import { getGenres, getMovieDetails, type SortDir, type SortKey, type TmdbDetails } from '../services/tmdb';
import { listMovies, syncCatalog, searchSources, getMovie } from '../services/library';
import { startDownload } from '../services/downloads';

export const moviesRouter = Router();

// Toda la biblioteca exige sesión
moviesRouter.use(requireAuth);

const MAX_PAGE = 500; // TMDb no sirve más allá de la página 500
const MAX_QUERY_LENGTH = 100;
const SORTS: readonly SortKey[] = ['popularity', 'name', 'rating', 'year'];
const DIRS: readonly SortDir[] = ['asc', 'desc'];
const MIN_YEAR = 1900;
const MAX_YEAR = new Date().getFullYear() + 1;

// Convierte ?page= en número, o null si no es válido. Si no viene, es la página 1
function parsePage(value: unknown): number | null
{
	if (value === undefined)
		return 1;
	if (typeof value !== 'string')
		return null;

	const page = Number(value);
	return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : null;
}

// Parámetro numérico opcional: undefined si no viene, null si es inválido
function parseNumber(value: unknown, min: number, max: number, integer: boolean): number | null | undefined
{
	if (value === undefined || value === '')
		return undefined;
	if (typeof value !== 'string')
		return null;

	const n = Number(value);
	if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n)))
		return null;
	return n;
}

// Parámetro que solo puede valer uno de una lista cerrada: null si es inválido
function parseChoice<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T | null
{
	if (value === undefined)
		return fallback;
	return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

// GET /movies/genres: lista de géneros para el desplegable del frontend
moviesRouter.get('/genres', async (_req, res) => {
	try
	{
		res.json({ genres: await getGenres() });
	}
	catch (err)
	{
		console.error(err);
		res.status(502).json({ error: 'Could not reach the movie service' });
	}
});

// POST /movies/:id/download: empieza a bajar la película en el servidor
moviesRouter.post('/:id/download', async (req, res) => {
	const id = Number(req.params.id);
	if (!Number.isInteger(id) || id <= 0)
	{
		res.status(400).json({ error: 'Invalid movie id' });
		return;
	}

	try
	{
		const result = await startDownload(id);
		// 200 si ya estaba en el servidor, 202 si la descarga acaba de empezar
		res.status(result.status === 'ready' ? 200 : 202).json(result);
	}
	catch (err)
	{
		if (err instanceof Error && err.message === 'Película no encontrada')
		{
			res.status(404).json({ error: err.message });
			return;
		}

		console.error(err);
		res.status(500).json({ error: 'Could not start the download' });
	}
});

// GET /movies/:id: ficha de una película (no inicia ninguna descarga)
moviesRouter.get('/:id', async (req, res) => {
	const id = Number(req.params.id);
	if (!Number.isInteger(id) || id <= 0)
	{
		res.status(400).json({ error: 'Invalid movie id' });
		return;
	}

	try
	{
		const movie = await getMovie(id);
		if (!movie)
		{
			res.status(404).json({ error: 'Movie not found' });
			return;
		}

		// Si TMDb falla, devolvemos la ficha sin duración ni reparto
		let details: TmdbDetails | null = null;
		if (movie.tmdb_id)
		{
			try
			{
				details = await getMovieDetails(movie.tmdb_id);
			}
			catch (err)
			{
				console.error(err);
			}
		}

		res.json({ movie: { ...movie, ...details } });
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});

// GET /movies?query=...&page=...&sort=...&dir=...&genre=...&year=...&minRating=...
moviesRouter.get('/', async (req, res) => {
	const page = parsePage(req.query.page);
	if (page === null)
	{
		res.status(400).json({ error: `Page must be a number between 1 and ${MAX_PAGE}` });
		return;
	}

	if (req.query.query !== undefined && typeof req.query.query !== 'string')
	{
		res.status(400).json({ error: 'Invalid query' });
		return;
	}

	const query = (req.query.query ?? '').trim();
	if (query.length > MAX_QUERY_LENGTH)
	{
		res.status(400).json({ error: `Query too long (max ${MAX_QUERY_LENGTH} characters)` });
		return;
	}

	// Orden y filtros (de momento solo se aplican al explorar, sin búsqueda)
	const sort = parseChoice(req.query.sort, SORTS, query ? 'name' : 'popularity');
	const dir = parseChoice(req.query.dir, DIRS, sort === 'name' ? 'asc' : 'desc');
	const genre = parseNumber(req.query.genre, 1, 100000, true);
	const year = parseNumber(req.query.year, MIN_YEAR, MAX_YEAR, true);
	const minRating = parseNumber(req.query.minRating, 0, 10, false);

	if (sort === null)
	{
		res.status(400).json({ error: `Sort must be one of: ${SORTS.join(', ')}` });
		return;
	}
	if (dir === null)
	{
		res.status(400).json({ error: `Dir must be one of: ${DIRS.join(', ')}` });
		return;
	}
	if (genre === null)
	{
		res.status(400).json({ error: 'Invalid genre' });
		return;
	}
	if (year === null)
	{
		res.status(400).json({ error: `Year must be a number between ${MIN_YEAR} and ${MAX_YEAR}` });
		return;
	}
	if (minRating === null)
	{
		res.status(400).json({ error: 'Rating must be a number between 0 and 10' });
		return;
	}

	try
	{
		await syncCatalog();
		if (query && page === 1)
			await searchSources(query);
		res.json(await listMovies({ page, sort, dir, query, genre, year, minRating }));
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});