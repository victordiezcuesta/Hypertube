import { config } from '../config';

const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_URL = 'https://image.tmdb.org/t/p/w342'; // w342 = portada de 342px de ancho
const MIN_VOTES = 100; // descarta películas casi sin votos (ver nota del paso 17)

const SORT_FIELDS: Record<SortKey, string> = { // Nuestro nombre de criterio -> el campo de TMDb
	popularity: 'popularity',
	name: 'original_title', // TMDb ordena por el título original, no por el traducido
	rating: 'vote_average',
	year: 'primary_release_date',
};

let genresCache: Genre[] | null = null; // la lista de géneros casi nunca cambia, la pedimos una vez y la guardamos

export type SortKey = 'popularity' | 'name' | 'rating' | 'year';
export type SortDir = 'asc' | 'desc';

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

export interface Genre
{
	id: number;
	name: string;
}

export interface BrowseOptions
{
	page: number;
	sort: SortKey;
	dir: SortDir;
	genre?: number;
	year?: number;
	minRating?: number;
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

// Explorar con orden y filtros. El orden es global, no solo dentro de la página
export async function discoverMovies(o: BrowseOptions): Promise<MoviePage>
{
	const params: Record<string, string | number | boolean> = {
		page: o.page,
		include_adult: false,
		sort_by: `${SORT_FIELDS[o.sort]}.${o.dir}`,
		'vote_count.gte': MIN_VOTES,
	};

	if (o.genre)
		params.with_genres = o.genre;
	if (o.year)
		params.primary_release_year = o.year;
	if (o.minRating)
		params['vote_average.gte'] = o.minRating;

	return toPage(await tmdb<TmdbPage>('/discover/movie', params));
}

export async function getGenres(): Promise<Genre[]>
{
	if (!genresCache)
	{
		const data = await tmdb<{ genres: Genre[] }>('/genre/movie/list');
		genresCache = data.genres;
	}
	return genresCache;
}