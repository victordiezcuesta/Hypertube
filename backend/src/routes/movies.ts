import { Router } from 'express';

import { requireAuth } from '../middleware/auth';
import { getPopularMovies, searchMovies } from '../services/tmdb';

export const moviesRouter = Router();

// Toda la biblioteca exige sesión
moviesRouter.use(requireAuth);

const MAX_PAGE = 500; // TMDb no sirve más allá de la página 500
const MAX_QUERY_LENGTH = 100;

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

// GET /movies?query=...&page=...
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

	try
	{
		if (!query)
		{
			res.json(await getPopularMovies(page));
			return;
		}

		const result = await searchMovies(query, page);
		result.movies.sort((a, b) => a.title.localeCompare(b.title)); // el subject pide los resultados de búsqueda por nombre
		res.json(result);
	}
	catch (err)
	{
		console.error(err);
		res.status(502).json({ error: 'Could not reach the movie service' });
	}
});