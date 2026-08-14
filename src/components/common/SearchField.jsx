import { Icon } from "./Icon";

export function SearchField({
  value,
  onChange,
  placeholder,
  className = "",
  disabled = false,
}) {
  return (
    <label className={`search ${className}`.trim()}>
      <Icon name="search" size={17} />
      <input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
      />
    </label>
  );
}
