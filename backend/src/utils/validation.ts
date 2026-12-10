const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export const PASSWORD_ERROR = 'Min 8 characters, with upper, lower and a number';
export const LANGUAGES = ['en', 'es', 'fr'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
export const NAME_RE = /^[\p{L}][\p{L}' -]{0,49}$/u;

const isEmail = (email: string) => email.length <= 254 && EMAIL_RE.test(email);

export function isValidPassword(p: string): boolean
{
	return p.length >= 8 && Buffer.byteLength(p) <= 72 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p);
}

export function validateRegister(body: unknown)
{
	const b = (body ?? {}) as Record<string, unknown>;

	const data = {
		email: str(b.email).toLowerCase(),
		username: str(b.username),
		firstName: str(b.firstName),
		lastName: str(b.lastName),
		password: typeof b.password === 'string' ? b.password : '',
	};

	const errors: Record<string, string> = {};

	if (!isEmail(data.email))
		errors.email = 'Invalid email';
	if (!USERNAME_RE.test(data.username))
		errors.username = '3-20 characters: letters, numbers and _';
	if (!NAME_RE.test(data.firstName))
		errors.firstName = 'Invalid first name';
	if (!NAME_RE.test(data.lastName))
		errors.lastName = 'Invalid last name';
	if (!isValidPassword(data.password))
		errors.password = PASSWORD_ERROR;

	return { data, errors };
}

// Edición parcial: solo se valida lo que llega en el body
export function validateProfileUpdate(body: unknown)
{
	const b = (body ?? {}) as Record<string, unknown>;
	const data: Partial<Record<'email' | 'username' | 'firstName' | 'lastName' | 'language', string>> = {};
	const errors: Record<string, string> = {};

	if (b.email !== undefined)
	{
		const email = str(b.email).toLowerCase();
		if (isEmail(email))
			data.email = email;
		else
			errors.email = 'Invalid email';
	}

	if (b.username !== undefined)
	{
		const username = str(b.username);
		if (USERNAME_RE.test(username))
			data.username = username;
		else
			errors.username = '3-20 characters: letters, numbers and _';
	}

	if (b.firstName !== undefined)
	{
		const firstName = str(b.firstName);
		if (NAME_RE.test(firstName))
			data.firstName = firstName;
		else
			errors.firstName = 'Invalid first name';
	}

	if (b.lastName !== undefined)
	{
		const lastName = str(b.lastName);
		if (NAME_RE.test(lastName))
			data.lastName = lastName;
		else
			errors.lastName = 'Invalid last name';
	}

	if (b.language !== undefined)
	{
		const language = str(b.language);
		if (LANGUAGES.includes(language))
			data.language = language;
		else
			errors.language = `Language must be one of: ${LANGUAGES.join(', ')}`;
	}

	return { data, errors };
}