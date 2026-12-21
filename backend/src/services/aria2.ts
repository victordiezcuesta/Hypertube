import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';

import { config } from '../config';

const RPC_URL = 'http://127.0.0.1:6800/jsonrpc';

// Las descargas van aquí. Cuando terminan, se mueven a /storage/movies
export const DOWNLOAD_DIR = '/storage/incomplete';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Llamada JSON-RPC a aria2. El secreto va como primer parámetro ("token:...")
export async function rpc<T>(method: string, params: unknown[] = []): Promise<T>
{
	const res = await fetch(RPC_URL, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 'hypertube',
			method,
			params: [`token:${config.aria2Secret}`, ...params],
		}),
		signal: AbortSignal.timeout(5000),
	});

	const data = (await res.json()) as { result?: T; error?: { message: string } };
	if (data.error)
		throw new Error(`aria2 ${method}: ${data.error.message}`);
	return data.result as T;
}

async function isRunning(): Promise<boolean>
{
	try
	{
		await rpc('aria2.getVersion');
		return true;
	}
	catch
	{
		return false;
	}
}

// Arranca aria2c si no está escuchando. Si tsx watch reinicia el backend,
// reutiliza el aria2 que ya corre en lugar de intentar arrancar otro.
export async function startAria2()
{
	await fs.mkdir(DOWNLOAD_DIR, { recursive: true });

	if (await isRunning())
		return;

	const child = spawn('aria2c', [
		'--enable-rpc',
		'--rpc-listen-port=6800',
		`--rpc-secret=${config.aria2Secret}`,
		`--dir=${DOWNLOAD_DIR}`,
		'--seed-time=0',
		'--seed-ratio=0',
		'--quiet=true',
	], { stdio: ['ignore', 'ignore', 'pipe'] });

	child.on('error', (err) => console.error('aria2c no se pudo arrancar:', err));

	for (let i = 0; i < 40; i++)
	{
		await sleep(250);
		if (await isRunning())
			return;
	}

	throw new Error('aria2 no respondió tras arrancar');
}