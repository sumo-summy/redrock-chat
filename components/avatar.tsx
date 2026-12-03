type AvatarProps = { name: string; image?: string | null; group?: boolean; className?: string };

export default function Avatar({ name, image, group = false, className = "" }: AvatarProps) {
  return <span className={`avatar ${group ? "group-avatar" : ""} ${className}`.trim()} title={name}>
    {image && !group ? <img src={image} alt=""/> : group ? "#" : name.slice(0, 1)}
  </span>;
}
