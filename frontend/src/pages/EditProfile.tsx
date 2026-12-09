import { useState, type ChangeEvent, type SubmitEvent } from 'react';
import { api, type ApiError } from '../api';
import { useAuth, type User } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import { LANGUAGES } from '../languages';

const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB, igual que el backend
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const fields = [
	{ name: 'email', label: 'Email', type: 'email' },
	{ name: 'username', label: 'Username', type: 'text' },
	{ name: 'firstName', label: 'First name', type: 'text' },
	{ name: 'lastName', label: 'Last name', type: 'text' },
] as const;

export default function EditProfile()
{
	const { user } = useAuth();

	return user ? <ProfileForm user={user} /> : null;
}

function ProfileForm({ user }: { user: User })
{
	const { setUser } = useAuth();
	const [form, setForm] = useState({
		email: user.email,
		username: user.username,
		firstName: user.first_name,
		lastName: user.last_name,
		language: user.language,
	});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [success, setSuccess] = useState(false);
	const [avatarError, setAvatarError] = useState('');

	function onChange(e: ChangeEvent<HTMLInputElement | HTMLSelectElement>)
	{
		setForm({ ...form, [e.target.name]: e.target.value });
	}

	async function onSubmit(e: SubmitEvent<HTMLFormElement>)
	{
		e.preventDefault();
		setErrors({});
		setSuccess(false);

		try
		{
			const data = await api<{ user: User }>(`/users/${user.id}`, {
				method: 'PATCH',
				body: JSON.stringify(form),
			});
			setUser(data.user); // el header y el resto de la app se actualizan solos
			setSuccess(true);
		}
		catch (err)
		{
			const apiErr = err as ApiError;
			setErrors(apiErr.errors ?? { form: apiErr.error ?? 'Something went wrong' });
		}
	}

	async function onAvatarChange(e: ChangeEvent<HTMLInputElement>)
	{
		const file = e.target.files?.[0];
		e.target.value = ''; // permite volver a elegir el mismo archivo
		setAvatarError('');

		if (!file)
			return;

		// Estas dos comprobaciones son solo para avisar antes al usuario.
		// La validación de verdad la hace el backend.
		if (!ALLOWED_TYPES.includes(file.type))
		{
			setAvatarError('Only JPEG, PNG or WebP images are allowed');
			return;
		}
		if (file.size > MAX_AVATAR_SIZE)
		{
			setAvatarError('Image too large (max 2 MB)');
			return;
		}

		const body = new FormData();
		body.append('avatar', file); // el backend espera el campo "avatar"

		try
		{
			const data = await api<{ avatar_url: string }>(`/users/${user.id}/avatar`, {
				method: 'POST',
				body,
			});
			setUser({ ...user, avatar_url: data.avatar_url });
		}
		catch (err)
		{
			setAvatarError((err as ApiError).error ?? 'Something went wrong');
		}
	}

	return (
		<>
			<h1>Edit profile</h1>

			<div className="profile-avatar">
				<Avatar url={user.avatar_url} name={user.username} size={96} />
				<label>
					Profile picture
					<input type="file" accept={ALLOWED_TYPES.join(',')} onChange={onAvatarChange} />
				</label>
			</div>
			{avatarError && <p className="error" role="alert">{avatarError}</p>}

			<form onSubmit={onSubmit}>
				{fields.map((f) => (
					<label key={f.name}>
						{f.label}
						<input
							name={f.name}
							type={f.type}
							value={form[f.name]}
							onChange={onChange}
							required
						/>
						{errors[f.name] && <p className="error" role="alert">{errors[f.name]}</p>}
					</label>
				))}

				<label>
					Language
					<select name="language" value={form.language} onChange={onChange}>
						{LANGUAGES.map((l) => (
							<option key={l.value} value={l.value}>{l.label}</option>
						))}
					</select>
					{errors.language && <p className="error" role="alert">{errors.language}</p>}
				</label>

				{errors.form && <p className="error" role="alert">{errors.form}</p>}
				{success && <p className="success">Profile updated</p>}

				<button type="submit">Save</button>
			</form>
		</>
	);
}