interface AvatarProps
{
	url: string | null;
	name: string;
	size?: number;
}

export default function Avatar({ url, name, size = 40 }: AvatarProps)
{
	if (url)
		return <img className="avatar" src={url} alt="" width={size} height={size} />;

	return (
		<span className="avatar avatar-empty" style={{ width: size, height: size }}>
			{name.charAt(0).toUpperCase()}
		</span>
	);
}