const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export const PASSWORD_ERROR = 'Min 8 characters, with upper, lower and a number';

export function isValidPassword(p: string): boolean
{
	return p.length >= 8 && Buffer.byteLength(p) <= 72 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p);
}

export function validateRegister(body: unknown) {
	const b = (body ?? {}) as Record<string, unknown>;

	const data = {
		email: str(b.email).toLowerCase(),
		username: str(b.username),
		firstName: str(b.firstName),
		lastName: str(b.lastName),
		password: typeof b.password === 'string' ? b.password : '',
	};

	const errors: Record<string, string> = {};

	if (data.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))
		errors.email = 'Invalid email';

	if (!/^[a-zA-Z0-9_]{3,20}$/.test(data.username))
		errors.username = '3-20 characters: letters, numbers and _';

	const nameRe = /^[\p{L}][\p{L}' -]{0,49}$/u;
	if (!nameRe.test(data.firstName))
		errors.firstName = 'Invalid first name';
	if (!nameRe.test(data.lastName))
		errors.lastName = 'Invalid last name';

	if (!isValidPassword(data.password))
		errors.password = PASSWORD_ERROR;

	return { data, errors };
}