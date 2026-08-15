export function Avatar({ item, size = 42 }) {
  const name = item.name || item.initials || "?";
  const seed = [...name].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );

  return (
    <span
      className={`avatar avatar--text avatar--tone-${seed % 4}`}
      aria-label={item.name ? `${item.name}的头像` : "用户头像"}
      style={{ width: size, height: size, fontSize: size < 40 ? 13 : 15 }}
    >
      {[...name][0]}
    </span>
  );
}
