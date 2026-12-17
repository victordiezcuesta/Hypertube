import { config } from '../config';

const BASE_URL = 'https://api.themoviedb.org/3';
const IMAGE_URL = 'https://image.tmdb.org/t/p/w342';

export type SortKey = 'popularity' | 'name' | 'rating' | 'year';
export type SortDir = 'asc' | 'desc';

export interface Genre
{
	id: number;
	name: string;
}

interface TmdbMovie
{
	title: string;
	original_title: string;
	release_date?: string;
	vote_average: number;
	poster_path: string | null;
	genre_ids: number[];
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

// Busca la ficha de una película. Devuelve null si no hay una que coincida
export async function findMovie(title: string, year: number | null)
{
	const clean = title.replace(/\(.*?\)|\[.*?\]/g, '').trim(); // quita "(1968)" y similares
	if (!clean)
		return null;

	const data = await tmdb<{ results: TmdbMovie[] }>('/search/movie', { query: clean, include_adult: 'false' });
	const wanted = normalize(clean);

	const match = data.results.find((m) => {
		const sameTitle = normalize(m.title) === wanted || normalize(m.original_title) === wanted;
		const released = Number((m.release_date ?? '').slice(0, 4));
		return sameTitle && (year === null || Math.abs(released - year) <= 1);
	});

	if (!match)
		return null;

	return {
		rating: match.vote_average > 0 ? Math.round(match.vote_average * 10) / 10 : null,
		poster: match.poster_path ? `${IMAGE_URL}${match.poster_path}` : null,
		genreIds: match.genre_ids,
	};
}

export async function getGenres(): Promise<Genre[]>
{
	if (!genresCache)
		genresCache = (await tmdb<{ genres: Genre[] }>('/genre/movie/list')).genres;
	return genresCache;
}