import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api, type ApiError } from '../api';
import FilterBar, { type Filters, type Genre } from '../components/FilterBar';
import MovieCard, { type Movie } from '../components/MovieCard';

interface MoviePage
{
	movies: Movie[];
	page: number;
	totalPages: number;
}

// Guardamos el resultado junto a los parámetros que lo originaron
interface Result
{
	params: string;
	movies: Movie[];
	page: number; // última página cargada
	totalPages: number;
	error: string; // fallo al cargar la primera página
	moreError: string; // fallo al cargar páginas siguientes
}

const DEFAULT_FILTERS: Filters = { sort: 'popularity:desc', genre: '', year: '', minRating: '' };

// Convierte búsqueda + filtros en el texto que va después del "?" de la URL
function buildParams(query: string, filters: Filters): string
{
	const params = new URLSearchParams(); // se encarga de escapar los caracteres raros

	if (query)
	{
		params.set('query', query); // al buscar, el backend todavía no usa orden ni filtros (17.3)
		return params.toString();
	}

	const [sort, dir] = filters.sort.split(':'); // "name:asc" -> "name" y "asc"
	params.set('sort', sort);
	params.set('dir', dir);

	if (filters.genre)
		params.set('genre', filters.genre);
	if (filters.year)
		params.set('year', filters.year);
	if (filters.minRating)
		params.set('minRating', filters.minRating);

	return params.toString();
}

export default function Home()
{
	const [input, setInput] = useState(''); // lo que hay escrito en el campo
	const [query, setQuery] = useState(''); // la búsqueda que se ha enviado
	const [filters, setFilters] = useState(DEFAULT_FILTERS);
	const [genres, setGenres] = useState<Genre[]>([]);
	const [result, setResult] = useState<Result | null>(null);
	const [loadingMore, setLoadingMore] = useState(false);
	const sentinelRef = useRef<HTMLDivElement>(null); // el div invisible del final de la lista

	// Identifica "qué estamos viendo". Si cambia la búsqueda o un filtro, cambia este texto
	const params = buildParams(query, filters);

	// Los géneros se piden una sola vez, al abrir la página
	useEffect(() => {
		api<{ genres: Genre[] }>('/movies/genres')
			.then((data) => setGenres(data.genres))
			.catch(() => setGenres([])); // sin géneros el desplegable queda vacío, pero lo demás funciona
	}, []);

	// Primera página: se ejecuta al abrir la página y cada vez que cambian los parámetros
	useEffect(() => {
		let ignore = false; // si el usuario cambia algo antes de que llegue esta respuesta, la descartamos

		api<MoviePage>(`/movies?${params}`)
			.then((data) => {
				if (!ignore)
					setResult({ params, movies: data.movies, page: data.page, totalPages: data.totalPages, error: '', moreError: '' });
			})
			.catch((err: ApiError) => {
				if (!ignore)
					setResult({ params, movies: [], page: 1, totalPages: 1, error: err.error ?? 'Something went wrong', moreError: '' });
			});

		return () => { ignore = true; };
	}, [params]);

	// Cargando = todavía no tenemos el resultado de lo que se está pidiendo ahora
	const loading = result?.params !== params;

	// ¿Quedan páginas por pedir?
	const hasMore = result !== null
		&& result.params === params
		&& !result.error
		&& !result.moreError
		&& result.page < result.totalPages;

	// Páginas siguientes: se activa cuando el div invisible se acerca a la pantalla
	useEffect(() => {
		const node = sentinelRef.current;
		if (!node || !result || !hasMore || loadingMore)
			return;

		const { page } = result;

		const observer = new IntersectionObserver(([entry]) => {
			if (!entry.isIntersecting)
				return;

			observer.disconnect(); // una sola petición por vez
			setLoadingMore(true);

			api<MoviePage>(`/movies?${params}&page=${page + 1}`)
				.then((data) => {
					setResult((prev) => {
						// Si mientras tanto el usuario cambió algo, descartamos esta respuesta
						if (!prev || prev.params !== params || prev.page !== page)
							return prev;

						// TMDb a veces repite películas entre páginas: las filtramos para no duplicar
						const known = new Set(prev.movies.map((m) => m.id));
						const fresh = data.movies.filter((m) => !known.has(m.id));

						return { ...prev, movies: [...prev.movies, ...fresh], page: data.page, totalPages: data.totalPages };
					});
				})
				.catch((err: ApiError) => {
					setResult((prev) => {
						if (!prev || prev.params !== params || prev.page !== page)
							return prev;
						return { ...prev, moreError: err.error ?? 'Something went wrong' };
					});
				})
				.finally(() => setLoadingMore(false));
		}, { rootMargin: '300px' }); // empieza a cargar 300px antes de llegar al final

		observer.observe(node);
		return () => observer.disconnect();
	}, [result, params, hasMore, loadingMore]);

	function onSubmit(e: SubmitEvent<HTMLFormElement>)
	{
		e.preventDefault();
		const next = input.trim();

		if (next && !query)
			setFilters({ ...filters, sort: 'name:asc' });
		if (!next && query)
			setFilters({ ...filters, sort: 'popularity:desc' });
		setQuery(next);
	}

	return (
		<>
			<form className="search" onSubmit={onSubmit}>
				<input
					type="search"
					placeholder="Search movies..."
					value={input}
					onChange={(e) => setInput(e.target.value)}
					maxLength={100}
					aria-label="Search movies"
				/>
				<button type="submit">Search</button>
			</form>

			<FilterBar filters={filters} genres={genres} onChange={setFilters} />

			<h1>{query ? `Results for "${query}"` : 'Movies'}</h1>

			{loading && <p>Loading...</p>}
			{!loading && result?.error && <p className="error" role="alert">{result.error}</p>}
			{!loading && !result?.error && result?.movies.length === 0 && <p>No movies found.</p>}

			{!loading && result && result.movies.length > 0 && (
				<>
					<ul className="movie-grid">
						{result.movies.map((m) => (
							<MovieCard key={m.id} movie={m} />
						))}
					</ul>

					{hasMore && <div ref={sentinelRef} className="sentinel" />}
					{loadingMore && <p>Loading more...</p>}
					{result.moreError && <p className="error" role="alert">{result.moreError}</p>}
				</>
			)}
		</>
	);
}