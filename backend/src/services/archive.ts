const SEARCH_URL = 'https://archive.org/advancedsearch.php';

// Solo largometrajes marcados como dominio público
const BASE_QUERY = 'collection:(feature_films) AND mediatype:(movies) AND licenseurl:(*publicdomain*)';

// Lo que devuelve archive.org (solo lo que pedimos)
interface ArchiveDoc
{
	identifier: string;
	title?: string;
	year?: string | number;
	downloads?: number;
}

interface ArchiveResponse
{
	response: { numFound: number; docs: ArchiveDoc[] };
}

// Nuestro formato, el que usará el resto de la app
export interface SourceMovie
{
	source: 'archive';
	sourceId: string;
	title: string;
	year: number | null;
	downloads: number;
	poster: string;
	torrentUrl: string;
}

function toMovie(d: ArchiveDoc): SourceMovie
{
	const year = Number(d.year);
	const id = encodeURIComponent(d.identifier);

	return {
		source: 'archive',
		sourceId: d.identifier,
		title: String(d.title ?? d.identifier),
		year: Number.isInteger(year) && year > 0 ? year : null,
		downloads: d.downloads ?? 0,
		poster: `https://archive.org/services/img/${id}`,
		torrentUrl: `https://archive.org/download/${id}/${id}_archive.torrent`,
	};
}
// Separa el texto en palabras. Así quitamos símbolos que archive.org trataría como órdenes
export function toWords(text: string): string[]
{
	return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

async function fetchArchive(q: string, rows: number): Promise<SourceMovie[]>
{
	const url = new URL(SEARCH_URL);
	url.searchParams.set('q', q);
	for (const field of ['identifier', 'title', 'year', 'downloads'])
		url.searchParams.append('fl[]', field);
	url.searchParams.set('sort[]', 'downloads desc');
	url.searchParams.set('rows', String(rows));
	url.searchParams.set('output', 'json');

	const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
	if (!res.ok)
		throw new Error(`archive.org error ${res.status}`);

	const data = (await res.json()) as ArchiveResponse;
	return data.response.docs.map(toMovie);
}

export function getPopularArchive()
{
	return fetchArchive(BASE_QUERY, 200);
}

export async function searchArchive(query: string)
{
	const words = toWords(query);
	if (words.length === 0)
		return [];

	return fetchArchive(`${BASE_QUERY} AND title:(${words.join(' AND ')})`, 50);
}