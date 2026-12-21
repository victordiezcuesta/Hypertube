import * as cheerio from 'cheerio';

import { pool } from '../db/pool';
import { enrichMovies } from './library';

const DELAY_MS = 1000; // pausa entre fichas para no saturar la web
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const BASE_URL = 'https://www.publicdomaintorrents.info';
const ALL_URL = `${BASE_URL}/nshowcat.html?category=ALL`;

// Etiquetas y textos fijos de la ficha que nunca son sinopsis ni género
const LABEL_RE = /^(Categories:|User rating:|User Comments:|Internet Movie|Click |I cant find|Not Yet Rated|\d+(\.\d+)?$)/;

let pdtSync: Promise<void> | null = null;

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

// Guarda o actualiza una ficha en la tabla movies
async function saveDetail(title: string, d: PdtMovieDetail)
{
	if (!d.torrentUrl)
		return; // sin enlace .torrent no hay nada que descargar

	await pool.query(
		`INSERT INTO movies (source, source_id, title, torrent_url, synopsis, imdb_id)
		VALUES ('publicdomaintorrents', $1, $2, $3, $4, $5)
		ON CONFLICT (source, source_id) DO UPDATE SET
			title = EXCLUDED.title,
			torrent_url = EXCLUDED.torrent_url,
			synopsis = EXCLUDED.synopsis,
			imdb_id = EXCLUDED.imdb_id`,
		[String(d.movieId), title, d.torrentUrl, d.synopsis, d.imdbId],
	);
}

// Recorre todo el catálogo una vez. Si ya está corriendo, devuelve la misma promesa
export function syncPublicDomainTorrents()
{
	if (!pdtSync)
	{
		pdtSync = (async () => {
			const list = await fetchListing();
			console.log(`publicdomaintorrents: ${list.length} fichas por sincronizar`);

			for (const item of list)
			{
				try
				{
					const detail = await fetchMovie(item.movieId);
					await saveDetail(item.title, detail);
				}
				catch (err)
				{
					console.error(`publicdomaintorrents movieid=${item.movieId}:`, err);
				}
				await sleep(DELAY_MS);
			}
			await enrichMovies();
			console.log('publicdomaintorrents: sincronización terminada');
		})().finally(() => {
			pdtSync = null;
		});
	}
	return pdtSync;
}

// Sincroniza solo si todavía no hay películas de esta fuente en la base de datos
export async function syncIfEmpty()
{
	const { rows } = await pool.query(
		"SELECT 1 FROM movies WHERE source = 'publicdomaintorrents' LIMIT 1",
	);

	if (rows[0])
		return;

	await syncPublicDomainTorrents();
}