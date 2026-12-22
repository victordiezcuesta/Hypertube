import { config } from '../config';

const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_URL = 'https://image.tmdb.org/t/p/w342';

export type SortKey = 'popularity' | 'name' | 'rating' | 'year';
export type SortDir = 'asc' | 'desc';

export interface TmdbMatch
{
	tmdbId: number;
	rating: number | null;
	poster: string | null;
	genreIds: number[];
	year: number | null;
	popularity: number | null;
}

export interface TmdbDetails
{
	runtime: number | null; // minutos
	director: string[];
	producers: string[];
	cast: string[];
}

export interface Genre
{
	id: number;
	name: string;
}

export interface TmdbMatch
{
	rating: number | null;
	poster: string | null;
	genreIds: number[];
	year: number | null;
	popularity: number | null;
}

export interface TmdbDetails
{
	runtime: number | null; // minutos
	director: string[];
	producers: string[];
	cast: string[];
}

interface TmdbCredits
{
	cast: { name: string; order: number }[];
	crew: { name: string; job: string }[];
}

interface TmdbMovie
{
	id: number;
	title: string;
	original_title: string;
	release_date?: string;
	vote_average: number;
	poster_path: string | null;
	genre_ids: number[];
	popularity: number;
}

let genresCache: Genre[] | null = null;

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T>
{
	const url = new URL(BASE_URL + path);
	for (const [key, value] of Object.entries(params))
		url.searchParams.set(key, value);

	const res = await fetch(url, {
		headers: { Authorization: `Bearer ${config.tmdbToken}`, accept: 'application/json' },
		signal: AbortSignal.timeout(8000),
	});

	if (!res.ok)
		throw new Error(`TMDb error ${res.status}`);

	return (await res.json()) as T;
}

// Deja solo letras y números en minúscula, para comparar títulos
function normalize(title: string)
{
	return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function toMatch(m: TmdbMovie): TmdbMatch
{
	const released = Number((m.release_date ?? '').slice(0, 4));
	return {
		tmdbId: m.id,
		rating: m.vote_average > 0 ? Math.round(m.vote_average * 10) / 10 : null,
		poster: m.poster_path ? `${IMAGE_URL}${m.poster_path}` : null,
		genreIds: m.genre_ids,
		year: Number.isInteger(released) && released > 0 ? released : null,
		popularity: typeof m.popularity === 'number' ? m.popularity : null,
	};
}

// Busca por id de IMDb (tt...). Es la forma fiable: no depende del título
export async function findMovieByImdbId(imdbId: string): Promise<TmdbMatch | null>
{
	const data = await tmdb<{ movie_results: TmdbMovie[] }>(`/find/${imdbId}`, { external_source: 'imdb_id' });
	const m = data.movie_results[0];
	return m ? toMatch(m) : null;
}

// Busca por título cuando no tenemos id de IMDb
export async function findMovie(title: string, year: number | null): Promise<TmdbMatch | null>
{
	const clean = title.replace(/\(.*?\)|\[.*?\]/g, '').trim();
	if (!clean)
		return null;

	const data = await tmdb<{ results: TmdbMovie[] }>('/search/movie', { query: clean, include_adult: 'false' });
	const wanted = normalize(clean);

	const match = data.results.find((m) => {
		const sameTitle = normalize(m.title) === wanted || normalize(m.original_title) === wanted;
		const released = Number((m.release_date ?? '').slice(0, 4));
		return sameTitle && (year === null || Math.abs(released - year) <= 1);
	});

	return match ? toMatch(match) : null;
}

export async function getGenres(): Promise<Genre[]>
{
	if (!genresCache)
		genresCache = (await tmdb<{ genres: Genre[] }>('/genre/movie/list')).genres;
	return genresCache;
}

// Duración y reparto de una película. append_to_response=credits trae los créditos en la misma petición
export async function getMovieDetails(tmdbId: number): Promise<TmdbDetails>
{
	const data = await tmdb<{ runtime: number | null; credits: TmdbCredits }>(
		`/movie/${tmdbId}`,
		{ append_to_response: 'credits' },
	);

	const crew = data.credits.crew;

	return {
		runtime: data.runtime || null,
		director: crew.filter((c) => c.job === 'Director').map((c) => c.name),
		producers: crew.filter((c) => c.job === 'Producer').map((c) => c.name),
		cast: [...data.credits.cast]
			.sort((a, b) => a.order - b.order)
			.slice(0, 10)
			.map((c) => c.name),
	};
}