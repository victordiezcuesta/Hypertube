const SEARCH_URL = 'https://archive.org/advancedsearch.php';
const PAGE_SIZE = 20;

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

export async function getPopularArchive(page = 1): Promise<SourceMovie[]>
{
	const url = new URL(SEARCH_URL);
	url.searchParams.set('q', BASE_QUERY);
	// "fl[]" se repite una vez por cada campo que queremos, por eso append y no set
	for (const field of ['identifier', 'title', 'year', 'downloads'])
		url.searchParams.append('fl[]', field);
	url.searchParams.set('sort[]', 'downloads desc');
	url.searchParams.set('rows', String(PAGE_SIZE));
	url.searchParams.set('page', String(page));
	url.searchParams.set('output', 'json');

	const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
	if (!res.ok)
		throw new Error(`archive.org error ${res.status}`);

	const data = (await res.json()) as ArchiveResponse;
	return data.response.docs.map(toMovie);
}