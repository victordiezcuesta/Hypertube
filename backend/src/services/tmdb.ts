import { config } from '../config';

const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_URL = 'https://image.tmdb.org/t/p/w342'; // w342 = portada de 342px de ancho

// Lo que devuelve TMDb (solo los campos que usamos)
interface TmdbMovie
{
	id: number;
	title: string;
	release_date?: string;
	vote_average: number;
	poster_path: string | null;
}

interface TmdbPage
{
	results: TmdbMovie[];
	page: number;
	total_pages: number;
}

// Lo que usará el resto de nuestra app (ya limpio)
export interface MovieSummary
{
	tmdbId: number;
	title: string;
	year: number | null;
	rating: number | null;
	poster: string | null;
}

export interface MoviePage
{
	movies: MovieSummary[];
	page: number;
	totalPages: number;
}

// Hace la petición a TMDb con nuestro token
async function tmdb<T>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T>
{
	const url = new URL(BASE_URL + path);
	for (const [key, value] of Object.entries(params))
		url.searchParams.set(key, String(value));

	const res = await fetch(url, {
		headers: {
			Authorization: `Bearer ${config.tmdbToken}`,
			accept: 'application/json',
		},
		signal: AbortSignal.timeout(8000), // si TMDb no contesta en 8 s, fallamos en vez de quedarnos colgados
	});

	if (!res.ok)
		throw new Error(`TMDb error ${res.status}`);

	return (await res.json()) as T;
}

// Convierte una película de TMDb en nuestro formato
function toSummary(m: TmdbMovie): MovieSummary
{
	const year = Number((m.release_date ?? '').slice(0, 4));

	return {
		tmdbId: m.id,
		title: m.title,
		year: Number.isInteger(year) && year > 0 ? year : null,
		rating: m.vote_average > 0 ? Math.round(m.vote_average * 10) / 10 : null, // 0 = sin votos
		poster: m.poster_path ? `${IMAGE_URL}${m.poster_path}` : null,
	};
}

function toPage(data: TmdbPage): MoviePage
{
	return {
		movies: data.results.map(toSummary),
		page: data.page,
		totalPages: Math.min(data.total_pages, 500), // TMDb no deja pasar de la página 500
	};
}

export async function searchMovies(query: string, page = 1): Promise<MoviePage>
{
	const data = await tmdb<TmdbPage>('/search/movie', { query, page, include_adult: false });
	return toPage(data);
}

export async function getPopularMovies(page = 1): Promise<MoviePage>
{
	const data = await tmdb<TmdbPage>('/movie/popular', { page });
	return toPage(data);
}