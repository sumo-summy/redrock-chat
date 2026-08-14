export function Avatar({ item, size = 42 }) {
  if (item.avatar) {
    return (
      <img
        className="avatar"
        src={item.avatar}
        alt=""
        width={size}
        height={size}
      />
    );
  }

  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        background: item.color,
        fontSize: size < 40 ? 13 : 15,
      }}
    >
      {item.initials}
    </span>
  );
}
