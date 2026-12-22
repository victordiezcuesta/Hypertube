import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type ApiError } from '../api';
import type { Genre } from '../components/FilterBar';

export interface MovieDetail
{
	id: number;
	title: string;
	year: number | null;
	rating: number | null;
	poster: string | null;
	synopsis: string | null;
	genre_ids: number[];
	runtime: number | null;
	director: string[];
	producers: string[];
	cast: string[];
}

export default function MovieDetail()
{
	const { id } = useParams();

	// key={id}: al cambiar de película la página se reinicia desde cero
	return <MovieView key={id} id={id ?? ''} />;
}

function MovieView({ id }: { id: string })
{
	const [movie, setMovie] = useState<MovieDetail | null>(null);
	const [genres, setGenres] = useState<Genre[]>([]);
	const [error, setError] = useState('');

	useEffect(() => {
		api<{ movie: MovieDetail }>(`/movies/${id}`)
			.then((data) => setMovie(data.movie))
			.catch((err: ApiError) => setError(err.error ?? 'Something went wrong'));
	}, [id]);

	// Los géneros llegan como números; el nombre está en /movies/genres
	useEffect(() => {
		api<{ genres: Genre[] }>('/movies/genres')
			.then((data) => setGenres(data.genres))
			.catch(() => setGenres([]));
	}, []);

	if (error)
	{
		return (
			<>
				<p className="error" role="alert">{error}</p>
				<p><Link to="/">Back to movies</Link></p>
			</>
		);
	}

	if (!movie)
		return <p>Loading...</p>;

	const genreNames = movie.genre_ids
		.map((gid) => genres.find((g) => g.id === gid)?.name)
		.filter(Boolean)
		.join(', ');

	return (
		<>
			<p><Link to="/">Back to movies</Link></p>

			<div className="movie-detail">
				{movie.poster
					? <img src={movie.poster} alt={movie.title} className="movie-detail-poster" />
					: <div className="no-poster movie-detail-poster">No poster</div>}

				<div>
					<h1>{movie.title}</h1>
					<p className="movie-meta">
						{movie.year ?? 'Unknown year'}
						{movie.runtime !== null && ` · ${movie.runtime} min`}
						{movie.rating !== null && ` · ★ ${movie.rating}`}
					</p>
					{genreNames && <p className="movie-meta">{genreNames}</p>}
				</div>
			</div>

			{movie.synopsis && (
				<section>
					<h2>Synopsis</h2>
					<p>{movie.synopsis}</p>
				</section>
			)}

			<section>
				<h2>Credits</h2>
				<dl className="credits">
					<dt>Director</dt>
					<dd>{movie.director.join(', ') || '—'}</dd>

					<dt>Producers</dt>
					<dd>{movie.producers.join(', ') || '—'}</dd>

					<dt>Cast</dt>
					<dd>{movie.cast.join(', ') || '—'}</dd>
				</dl>
			</section>
		</>
	);
}