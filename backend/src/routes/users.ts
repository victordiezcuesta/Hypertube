import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { pool } from '../db/pool';
import { config } from '../config';
import { requireAuth } from '../middleware/auth';
import { validateProfileUpdate } from '../utils/validation';
import { detectImageExt } from '../utils/image';

export const usersRouter = Router();

// Todas las rutas de este archivo exigen sesión
usersRouter.use(requireAuth);

const OWN_COLUMNS = 'id, username, email, first_name, last_name, avatar_url, language';
const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB

// El archivo se recibe en memoria y no se guarda hasta comprobar su contenido
const uploadAvatar = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: MAX_AVATAR_SIZE, files: 1 },
}).single('avatar');

// Convierte el :id de la URL en número, o null si no es un id válido
function parseId(value: string): number | null
{
	const id = Number(value);
	return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

// GET /users: lista con id y username
usersRouter.get('/', async (_req, res) => {
	try
	{
		const { rows } = await pool.query('SELECT id, username FROM users ORDER BY username');
		res.json({ users: rows });
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});

// GET /users/:id: el email e idioma solo se devuelven al dueño del perfil
usersRouter.get('/:id', async (req, res) => {
	const id = parseId(req.params.id);
	if (id === null)
	{
		res.status(400).json({ error: 'Invalid user id' });
		return;
	}

	try
	{
		const { rows } = await pool.query(
			`SELECT ${OWN_COLUMNS} FROM users WHERE id = $1`,
			[id],
		);
		const u = rows[0];

		if (!u)
		{
			res.status(404).json({ error: 'User not found' });
			return;
		}

		const publicProfile = {
			id: u.id,
			username: u.username,
			first_name: u.first_name,
			last_name: u.last_name,
			avatar_url: u.avatar_url,
		};

		const isOwner = u.id === res.locals.userId;
		res.json({ user: isOwner ? { ...publicProfile, email: u.email, language: u.language } : publicProfile });
	}
	catch (err)
	{
		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});

// PATCH /users/:id: solo puedes modificar tu propio perfil
usersRouter.patch('/:id', async (req, res) => {
	const id = parseId(req.params.id);
	if (id === null)
	{
		res.status(400).json({ error: 'Invalid user id' });
		return;
	}

	if (id !== res.locals.userId)
	{
		res.status(403).json({ error: 'You can only edit your own profile' });
		return;
	}

	const { data, errors } = validateProfileUpdate(req.body);

	if (Object.keys(errors).length > 0)
	{
		res.status(400).json({ errors });
		return;
	}

	if (Object.keys(data).length === 0)
	{
		res.status(400).json({ error: 'Nothing to update' });
		return;
	}

	try
	{
		// COALESCE($1, email): si llega null, se conserva el valor que ya había
		const { rows } = await pool.query(
			`UPDATE users SET
				email = COALESCE($1, email),
				username = COALESCE($2, username),
				first_name = COALESCE($3, first_name),
				last_name = COALESCE($4, last_name),
				language = COALESCE($5, language)
			WHERE id = $6
			RETURNING ${OWN_COLUMNS}`,
			[
				data.email ?? null,
				data.username ?? null,
				data.firstName ?? null,
				data.lastName ?? null,
				data.language ?? null,
				id,
			],
		);

		res.json({ user: rows[0] });
	}
	catch (err)
	{
		const e = err as { code?: string; constraint?: string };
		if (e.code === '23505')
		{
			const field = e.constraint?.includes('email') ? 'email' : 'username';
			res.status(409).json({ errors: { [field]: `This ${field} is already taken` } });
			return;
		}

		console.error(err);
		res.status(500).json({ error: 'Internal error' });
	}
});

// POST /users/:id/avatar: subida de la foto de perfil (multipart, campo "avatar")
usersRouter.post('/:id/avatar', (req, res) => {
	const id = parseId(req.params.id);
	if (id === null)
	{
		res.status(400).json({ error: 'Invalid user id' });
		return;
	}

	if (id !== res.locals.userId)
	{
		res.status(403).json({ error: 'You can only edit your own profile' });
		return;
	}

	uploadAvatar(req, res, async (uploadErr) => {
		if (uploadErr)
		{
			const tooBig = uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE';
			res.status(tooBig ? 413 : 400).json({ error: tooBig ? 'Image too large (max 2 MB)' : 'Invalid upload' });
			return;
		}

		const file = req.file;
		if (!file)
		{
			res.status(400).json({ error: 'No file uploaded' });
			return;
		}

		// Miramos el contenido real, no el nombre ni el tipo que dice el navegador
		const ext = detectImageExt(file.buffer);
		if (!ext)
		{
			res.status(400).json({ error: 'Only JPEG, PNG or WebP images are allowed' });
			return;
		}

		try
		{
			// El nombre lo generamos nosotros: nunca se usa el que manda el usuario
			const filename = `${crypto.randomUUID()}.${ext}`;
			await fs.mkdir(config.avatarsDir, { recursive: true });
			await fs.writeFile(path.join(config.avatarsDir, filename), file.buffer);

			const avatarUrl = `/api/avatars/${filename}`;
			const { rows } = await pool.query('SELECT avatar_url FROM users WHERE id = $1', [id]);
			const oldUrl: string | null = rows[0]?.avatar_url ?? null;

			await pool.query('UPDATE users SET avatar_url = $1 WHERE id = $2', [avatarUrl, id]);

			// Borramos la foto anterior para no acumular archivos
			if (oldUrl?.startsWith('/api/avatars/'))
				await fs.unlink(path.join(config.avatarsDir, path.basename(oldUrl))).catch(() => {});

			res.json({ avatar_url: avatarUrl });
		}
		catch (err)
		{
			console.error(err);
			res.status(500).json({ error: 'Internal error' });
		}
	});
});