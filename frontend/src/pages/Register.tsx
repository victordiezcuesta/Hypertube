import { useState, type ChangeEvent, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, type ApiError } from '../api';

const emptyForm = {
	email: '',
	username: '',
	firstName: '',
	lastName: '',
	password: '',
};

type FormField = keyof typeof emptyForm;

const fields: { name: FormField; label: string; type: string }[] = [
	{ name: 'email', label: 'Email', type: 'email' },
	{ name: 'username', label: 'Username', type: 'text' },
	{ name: 'firstName', label: 'First name', type: 'text' },
	{ name: 'lastName', label: 'Last name', type: 'text' },
	{ name: 'password', label: 'Password', type: 'password' },
];

export default function Register()
{
	const [form, setForm] = useState(emptyForm);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [success, setSuccess] = useState(false);

	function onChange(e: ChangeEvent<HTMLInputElement>)
	{
		setForm({ ...form, [e.target.name]: e.target.value });
	}

	async function onSubmit(e: SubmitEvent<HTMLFormElement>)
	{
		e.preventDefault(); // evita que el navegador recargue la página
		setErrors({});
		setSuccess(false);

		try
		{
			await api('/auth/register', {
				method: 'POST',
				body: JSON.stringify(form),
			});
			setSuccess(true);
			setForm(emptyForm);
		}
		catch (err)
		{
			const apiErr = err as ApiError;
			setErrors(apiErr.errors ?? { form: apiErr.error ?? 'Something went wrong' });
		}
	}

	return (
		<form onSubmit={onSubmit}>
			<h1>Register</h1>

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

			{errors.form && <p className="error" role="alert">{errors.form}</p>}
			{success && <p className="success">Account created. <Link to="/login">Log in</Link></p>}

			<button type="submit">Register</button>
		</form>
	);
}