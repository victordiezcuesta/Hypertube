import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type ApiError } from '../api';

interface UserItem
{
	id: number;
	username: string;
}

export default function Users()
{
	const [users, setUsers] = useState<UserItem[] | null>(null);
	const [error, setError] = useState('');

	// Se ejecuta una vez al abrir la página
	useEffect(() => {
		api<{ users: UserItem[] }>('/users')
			.then((data) => setUsers(data.users))
			.catch((err: ApiError) => setError(err.error ?? 'Something went wrong'));
	}, []);

	return (
		<>
			<h1>Users</h1>

			{error && <p className="error" role="alert">{error}</p>}
			{!users && !error && <p>Loading...</p>}

			{users && (
				<ul className="user-list">
					{users.map((u) => (
						<li key={u.id}>
							<Link to={`/users/${u.id}`}>{u.username}</Link>
						</li>
					))}
				</ul>
			)}
		</>
	);
}