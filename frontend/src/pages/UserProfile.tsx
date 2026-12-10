import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type ApiError } from '../api';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';

interface Profile
{
	id: number;
	username: string;
	first_name: string;
	last_name: string;
	avatar_url: string | null;
	email?: string; // el backend solo lo envía si el perfil es el tuyo
}

export default function UserProfile()
{
	const { id } = useParams();

	// key={id}: al cambiar de /users/1 a /users/2 el componente se reinicia desde cero
	return <ProfileView key={id} id={id ?? ''} />;
}

function ProfileView({ id }: { id: string })
{
	const { user } = useAuth();
	const [profile, setProfile] = useState<Profile | null>(null);
	const [error, setError] = useState('');

	useEffect(() => {
		api<{ user: Profile }>(`/users/${id}`)
			.then((data) => setProfile(data.user))
			.catch((err: ApiError) => setError(err.error ?? 'Something went wrong'));
	}, [id]);

	if (error)
	{
		return (
			<>
				<h1>Profile</h1>
				<p className="error" role="alert">{error}</p>
				<p><Link to="/users">Back to users</Link></p>
			</>
		);
	}

	if (!profile)
		return <p>Loading...</p>;

	const isOwner = user?.id === profile.id;

	return (
		<>
			<div className="profile-header">
				<Avatar url={profile.avatar_url} name={profile.username} size={96} />
				<div>
					<h1>{profile.first_name} {profile.last_name}</h1>
					<p>@{profile.username}</p>
				</div>
			</div>

			{isOwner && (
				<>
					<p>Email: {profile.email}</p>
					<p><Link to="/profile">Edit profile</Link></p>
				</>
			)}

			<p><Link to="/users">Back to users</Link></p>
		</>
	);
}