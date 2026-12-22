import { Link } from 'react-router-dom';

// Misma forma que devuelve el backend
export interface Movie
{
	id: number;
	title: string;
	year: number | null;
	rating: number | null;
	poster: string | null;
}

export default function MovieCard({ movie }: { movie: Movie })
{
	return (
		<li className="movie-card">
			<Link to={`/movies/${movie.id}`}>
				{movie.poster ? (
					<img src={movie.poster} alt={movie.title} loading="lazy" />
				) : (
					<div className="no-poster">No poster</div>
				)}
				<h2 className="movie-title">{movie.title}</h2>
				<p className="movie-meta">
					{movie.year ?? 'Unknown year'}
					{movie.rating !== null && ` · ★ ${movie.rating}`}
				</p>
			</Link>
		</li>
	);
}