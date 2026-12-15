import { useEffect, useState, type SubmitEvent } from 'react';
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
	error: string;
}

export default function Home()
{
	const [input, setInput] = useState(''); // lo que hay escrito en el campo
	const [query, setQuery] = useState(''); // la búsqueda que se ha enviado
	const [result, setResult] = useState<Result | null>(null);

	useEffect(() => {
		let ignore = false; // si el usuario busca otra cosa antes de que llegue esta respuesta, la descartamos

		api<MoviePage>(`/movies?query=${encodeURIComponent(query)}`)
			.then((data) => {
				if (!ignore)
					setResult({ query, movies: data.movies, error: '' });
			})
			.catch((err: ApiError) => {
				if (!ignore)
					setResult({ query, movies: [], error: err.error ?? 'Something went wrong' });
			});

		return () => { ignore = true; };
	}, [query]);

	// Cargando = todavía no tenemos el resultado de la búsqueda actual
	const loading = result?.query !== query;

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
				<ul className="movie-grid">
					{result.movies.map((m) => (
						<MovieCard key={m.tmdbId} movie={m} />
					))}
				</ul>
			)}
		</>
	);
}