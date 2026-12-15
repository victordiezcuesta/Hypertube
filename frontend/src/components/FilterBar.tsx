import type { ChangeEvent } from 'react';

// Lo que el usuario ha elegido. Todo son textos, porque un <select> siempre devuelve texto. '' significa "sin filtro".
export interface Filters
{
	sort: string; // "campo:dirección", por ejemplo "name:asc"
	genre: string;
	year: string;
	minRating: string;
}

export interface Genre
{
	id: number;
	name: string;
}

interface FilterBarProps
{
	filters: Filters;
	genres: Genre[];
	disabled: boolean;
	onChange: (filters: Filters) => void;
}

const SORT_OPTIONS = [
	{ value: 'popularity:desc', label: 'Most popular' },
	{ value: 'name:asc', label: 'Name (A-Z)' },
	{ value: 'name:desc', label: 'Name (Z-A)' },
	{ value: 'rating:desc', label: 'Rating (high to low)' },
	{ value: 'year:desc', label: 'Year (newest first)' },
	{ value: 'year:asc', label: 'Year (oldest first)' },
];

const RATINGS = [5, 6, 7, 8, 9];
const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: currentYear - 1899 }, (_, i) => currentYear - i);

export default function FilterBar({ filters, genres, disabled, onChange }: FilterBarProps)
{
	// Un solo manejador para los cuatro desplegables: el atributo name dice cuál ha cambiado
	function onSelect(e: ChangeEvent<HTMLSelectElement>)
	{
		onChange({ ...filters, [e.target.name]: e.target.value });
	}

	return (
		<>
			<fieldset className="filters" disabled={disabled}>
				<label>
					Sort by
					<select name="sort" value={filters.sort} onChange={onSelect}>
						{SORT_OPTIONS.map((o) => (
							<option key={o.value} value={o.value}>{o.label}</option>
						))}
					</select>
				</label>

				<label>
					Genre
					<select name="genre" value={filters.genre} onChange={onSelect}>
						<option value="">All genres</option>
						{genres.map((g) => (
							<option key={g.id} value={g.id}>{g.name}</option>
						))}
					</select>
				</label>

				<label>
					Year
					<select name="year" value={filters.year} onChange={onSelect}>
						<option value="">Any year</option>
						{YEARS.map((y) => (
							<option key={y} value={y}>{y}</option>
						))}
					</select>
				</label>

				<label>
					Minimum rating
					<select name="minRating" value={filters.minRating} onChange={onSelect}>
						<option value="">Any rating</option>
						{RATINGS.map((r) => (
							<option key={r} value={r}>{r}+</option>
						))}
					</select>
				</label>
			</fieldset>

			{disabled && <p className="filters-note">Sort and filters are not available while searching.</p>}
		</>
	);
}