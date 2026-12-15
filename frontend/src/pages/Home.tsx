import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api, type ApiError } from '../api';
import MovieCard, { type Movie } from '../components/MovieCard';

interface MoviePage
{
	movies: Movie[];
	page: number;
	totalPages: number;
}

// Guardamos el resultado junto a la búsqueda que lo originó
interface Result
{
	query: string;
	movies: Movie[];
	page: number; // última página cargada
	totalPages: number;
	error: string; // fallo al cargar la primera página
	moreError: string; // fallo al cargar páginas siguientes
}

export default function Home()
{
	const [input, setInput] = useState(''); // lo que hay escrito en el campo
	const [query, setQuery] = useState(''); // la búsqueda que se ha enviado
	const [result, setResult] = useState<Result | null>(null);
	const [loadingMore, setLoadingMore] = useState(false);
	const sentinelRef = useRef<HTMLDivElement>(null); // el div invisible del final de la lista

	// Primera página: se ejecuta al abrir la página y cada vez que cambia la búsqueda
	useEffect(() => {
		let ignore = false; // si el usuario busca otra cosa antes de que llegue esta respuesta, la descartamos

		api<MoviePage>(`/movies?query=${encodeURIComponent(query)}`)
			.then((data) => {
				if (!ignore)
					setResult({ query, movies: data.movies, page: data.page, totalPages: data.totalPages, error: '', moreError: '' });
			})
			.catch((err: ApiError) => {
				if (!ignore)
					setResult({ query, movies: [], page: 1, totalPages: 1, error: err.error ?? 'Something went wrong', moreError: '' });
			});

		return () => { ignore = true; };
	}, [query]);

	// Cargando = todavía no tenemos el resultado de la búsqueda actual
	const loading = result?.query !== query;

	// ¿Quedan páginas por pedir?
	const hasMore = result !== null
		&& result.query === query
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

			api<MoviePage>(`/movies?query=${encodeURIComponent(query)}&page=${page + 1}`)
				.then((data) => {
					setResult((prev) => {
						// Si mientras tanto el usuario buscó otra cosa, descartamos esta respuesta
						if (!prev || prev.query !== query || prev.page !== page)
							return prev;

						// TMDb a veces repite películas entre páginas: las filtramos para no duplicar
						const known = new Set(prev.movies.map((m) => m.tmdbId));
						const fresh = data.movies.filter((m) => !known.has(m.tmdbId));

						return { ...prev, movies: [...prev.movies, ...fresh], page: data.page, totalPages: data.totalPages };
					});
				})
				.catch((err: ApiError) => {
					setResult((prev) => {
						if (!prev || prev.query !== query || prev.page !== page)
							return prev;
						return { ...prev, moreError: err.error ?? 'Something went wrong' };
					});
				})
				.finally(() => setLoadingMore(false));
		}, { rootMargin: '300px' }); // empieza a cargar 300px antes de llegar al final

		observer.observe(node);
		return () => observer.disconnect();
	}, [result, query, hasMore, loadingMore]);

	function onSubmit(e: SubmitEvent<HTMLFormElement>)
	{
		e.preventDefault();
		setQuery(input.trim());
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

			<h1>{query ? `Results for "${query}"` : 'Popular movies'}</h1>

			{loading && <p>Loading...</p>}
			{!loading && result?.error && <p className="error" role="alert">{result.error}</p>}
			{!loading && !result?.error && result?.movies.length === 0 && <p>No movies found.</p>}

			{!loading && result && result.movies.length > 0 && (
				<>
					<ul className="movie-grid">
						{result.movies.map((m) => (
							<MovieCard key={m.tmdbId} movie={m} />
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