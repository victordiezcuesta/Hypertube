import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

function required(name: string): string {
	const value = process.env[name];
	if (!value)
		throw new Error(`Missing env var: ${name}`);
	return value;
}

export const config = {
	port: Number(process.env.PORT ?? 3000),
	databaseUrl: required('DATABASE_URL'),
	frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
	jwtSecret: required('JWT_SECRET'),
	isProd: process.env.NODE_ENV === 'production',
	smtpHost: process.env.SMTP_HOST ?? 'mailpit',
	smtpPort: Number(process.env.SMTP_PORT ?? 1025),
	mailFrom: process.env.MAIL_FROM ?? 'Hypertube <no-reply@hypertube.local>',
	storageDir: process.env.STORAGE_DIR ?? '/storage',
	avatarsDir: path.join(process.env.STORAGE_DIR ?? '/storage', 'avatars'),
	githubClientId: required('GITHUB_CLIENT_ID'),
	githubClientSecret: required('GITHUB_CLIENT_SECRET'),
	fortyTwoClientId: required('FT_CLIENT_ID'),
	fortyTwoClientSecret: required('FT_CLIENT_SECRET'),
	tmdbToken: required('TMDB_TOKEN'),
	maxStorageBytes: Number(process.env.MAX_STORAGE_GB ?? 5) * 1024 ** 3,
	aria2Secret: required('ARIA2_SECRET'),
};