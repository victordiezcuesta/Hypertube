import * as cheerio from 'cheerio';

const BASE_URL = 'https://www.publicdomaintorrents.info';
const ALL_URL = `${BASE_URL}/nshowcat.html?category=ALL`;

// Etiquetas y textos fijos de la ficha que nunca son sinopsis ni género
const LABEL_RE = /^(Categories:|User rating:|User Comments:|Internet Movie|Click |I cant find|Not Yet Rated|\d+(\.\d+)?$)/;

export interface PdtMovieLink
{
	movieId: number;
	title: string;
}

export interface PdtMovieDetail
{
	movieId: number;
	genre: string | null;
	synopsis: string | null;
	imdbId: string | null;
	torrentUrl: string | null;
}

// Descarga el listado completo de películas
export async function fetchListing(): Promise<PdtMovieLink[]>
{
	const res = await fetch(ALL_URL, { signal: AbortSignal.timeout(15000) });

	if (!res.ok)
		throw new Error(`publicdomaintorrents error ${res.status}`);

	return parseListing(await res.text());
}

// Saca de la página los pares { movieId, title } de cada ficha
export function parseListing(html: string): PdtMovieLink[]
{
	const $ = cheerio.load(html);
	const movies: PdtMovieLink[] = [];
	const seen = new Set<number>();

	$('a[href*="nshowmovie.html?movieid="]').each((_, el) => {
		const href = $(el).attr('href') ?? '';
		const movieId = Number(new URL(href, BASE_URL).searchParams.get('movieid'));
		const title = $(el).text().trim();

		if (!Number.isInteger(movieId) || movieId <= 0 || !title || seen.has(movieId))
			return;

		seen.add(movieId);
		movies.push({ movieId, title });
	});

	return movies;
}

// Descarga la ficha de una película
export async function fetchMovie(movieId: number): Promise<PdtMovieDetail>
{
	const res = await fetch(`${BASE_URL}/nshowmovie.html?movieid=${movieId}`, {
		signal: AbortSignal.timeout(15000),
	});

	if (!res.ok)
		throw new Error(`publicdomaintorrents error ${res.status} en movieid=${movieId}`);

	return parseMovie(movieId, await res.text());
}

// Saca de la ficha el género, la sinopsis, el id de IMDb y el enlace .torrent del formato AVI
export function parseMovie(movieId: number, html: string): PdtMovieDetail
{
	const $ = cheerio.load(html);

	// Una línea por cada fragmento de texto, sin vacías, sin HTML, sin código de anuncios ni comentarios de script
	const lines = $('body').text()
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l
			&& !l.startsWith('<')
			&& !l.startsWith('//')
			&& !l.startsWith('/*')
			&& !l.includes('google_ad')
			&& !l.includes('catpage'));

	// Género: en la misma línea que "Categories:" o en la siguiente
	const catIdx = lines.findIndex((l) => l.startsWith('Categories:'));
	let genre = catIdx >= 0 ? lines[catIdx].slice('Categories:'.length).trim() : '';
	if (!genre && catIdx >= 0 && lines[catIdx + 1] && !LABEL_RE.test(lines[catIdx + 1]))
		genre = lines[catIdx + 1];

	// Sinopsis: primera línea de texto real después de "User rating:" que parezca prosa, no código
	const ratingIdx = lines.findIndex((l) => l.startsWith('User rating:'));
	let synopsis: string | null = null;
	if (ratingIdx >= 0)
	{
		for (let i = ratingIdx + 1; i < lines.length; i++)
		{
			const line = lines[i];
			if (line.startsWith('User Comments:'))
				break;
			if (LABEL_RE.test(line))
				continue;
			// Textos de botones y enlaces de la página, no son sinopsis
			if (/watch now|download/i.test(line))
				continue;

			// Prosa: empieza por letra, tiene al menos dos palabras y no tiene símbolos de código
			const looksLikeProse = /^[A-Za-z"'¿¡]/.test(line)
				&& line.split(/\s+/).length >= 3
				&& !/[;{}=<>]/.test(line);

			if (looksLikeProse)
			{
				synopsis = line;
				break;
			}
		}
	}

	// El id de IMDb está en el enlace "Click Here for IMDB": .../title/tt0031987/
	const imdbHref = $('a[href*="imdb.com/title/"]').attr('href') ?? '';
	const imdbId = imdbHref.match(/tt\d+/)?.[0] ?? null;

	// Nos quedamos con el enlace .torrent que apunta al AVI (la versión de mayor calidad)
	const torrentHref = $('a[href*="btdownload.php"]')
		.toArray()
		.map((el) => $(el).attr('href') ?? '')
		.find((href) => /file=.*\.avi\.torrent/i.test(href));
	const torrentUrl = torrentHref ? new URL(torrentHref, BASE_URL).toString() : null;

	return {
		movieId,
		genre: genre || null,
		synopsis,
		imdbId,
		torrentUrl,
	};
}