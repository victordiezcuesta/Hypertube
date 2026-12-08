import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout()
{
	const { user, loading, logout } = useAuth();
	const navigate = useNavigate();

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
								<span>{user.username}</span>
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
			<main>
				<Outlet />
			</main>
			<footer>Hypertube — 42 Madrid</footer>
		</>
	);
}