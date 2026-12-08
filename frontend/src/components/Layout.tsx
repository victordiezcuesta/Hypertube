import { Link, Outlet } from 'react-router-dom';

export default function Layout()
{
	return (
		<>
			<header>
				<Link to="/">Hypertube</Link>
			</header>
			<main>
				<Outlet />
			</main>
			<footer>Hypertube — 42 Madrid</footer>
		</>
	);
}