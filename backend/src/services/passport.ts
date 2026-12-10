import passport from 'passport';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as FortyTwoStrategy } from 'passport-42';

import { config } from '../config';
import { findOrCreateOAuthUser, type OAuthProfile } from './oauth';

type Done = (err: Error | null, user?: { id: number } | false, info?: { message: string }) => void;

interface GitHubProfile
{
	id: string;
	username?: string;
	displayName?: string;
	emails?: { value: string; primary?: boolean; verified?: boolean }[];
}

interface FortyTwoProfile
{
	id: string | number;
	username: string;
	emails?: { value: string }[];
	name?: { givenName?: string; familyName?: string };
}

// Llama a nuestra lógica y le devuelve el resultado a Passport
async function finishLogin(profile: OAuthProfile, done: Done)
{
	try
	{
		const result = await findOrCreateOAuthUser(profile);

		if ('error' in result)
			done(null, false, { message: result.error }); // login rechazado, con el motivo
		else
			done(null, { id: result.userId });
	}
	catch (err)
	{
		done(err as Error);
	}
}

passport.use(new GitHubStrategy(
	{
		clientID: config.githubClientId,
		clientSecret: config.githubClientSecret,
		callbackURL: `${config.frontendUrl}/api/auth/github/callback`,
		scope: ['user:email'], // sin este permiso GitHub no nos da el email
		allRawEmails: true, // todos los emails, con las marcas primary / verified
	},
	(_accessToken: string, _refreshToken: string, profile: GitHubProfile, done: Done) => {
		// Solo aceptamos un email que GitHub haya verificado
		const emails = profile.emails ?? [];
		const email = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);

		const [firstName = '', ...rest] = (profile.displayName ?? '').trim().split(/\s+/);

		finishLogin({
			provider: 'github',
			providerId: String(profile.id),
			email: email?.value ?? null,
			username: profile.username ?? '',
			firstName,
			lastName: rest.join(' '),
		}, done);
	},
));

passport.use(new FortyTwoStrategy(
	{
		clientID: config.fortyTwoClientId,
		clientSecret: config.fortyTwoClientSecret,
		callbackURL: `${config.frontendUrl}/api/auth/42/callback`,
	},
	(_accessToken: string, _refreshToken: string, profile: FortyTwoProfile, done: Done) => {
		finishLogin({
			provider: '42',
			providerId: String(profile.id),
			email: profile.emails?.[0]?.value ?? null,
			username: profile.username,
			firstName: profile.name?.givenName ?? '',
			lastName: profile.name?.familyName ?? '',
		}, done);
	},
));