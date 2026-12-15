import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';

export default function Layout()
{
	const { user, loading, logout } = useAuth();
	const navigate = useNavigate();
	const { pathname } = useLocation();

	async function onLogout()
	{
		await logout();
		navigate('/login');
	}

	return (
		<>
			<header>
				<Link to="/">Hypertube</Link>

				{!loading && (
					<nav>
						{user ? (
							<>
								<Link to="/users">Users</Link>
								<Link to="/profile" className="user-link">
									<Avatar url={user.avatar_url} name={user.username} size={32} />
									{user.username}
								</Link>
								<button onClick={onLogout}>Logout</button>
							</>
						) : (
							<>
								<Link to="/login">Login</Link>
								<Link to="/register">Register</Link>
							</>
						)}
					</nav>
				)}
			</header>
			<main className={pathname === '/' ? 'wide' : undefined}>
				<Outlet />
			</main>
			<footer>Hypertube — 42 Madrid</footer>
		</>
	);
}