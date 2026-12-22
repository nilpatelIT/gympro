import { useEffect, useRef, useState } from "react";

// Debounced search input: calls onSearch(value) 300ms after typing stops.
export default function SearchBox({ onSearch, placeholder = "Search" }) {
  const [value, setValue] = useState("");
  const cb = useRef(onSearch);
  cb.current = onSearch;

  useEffect(() => {
    const t = setTimeout(() => cb.current(value.trim()), 300);
    return () => clearTimeout(t);
  }, [value]);

  return (
    <input
      type="search"
      className="search"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
    />
  );
}
