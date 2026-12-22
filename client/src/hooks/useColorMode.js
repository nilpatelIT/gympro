import { useState } from "react";

const KEY = "gympro-mode";

// "light" or "dark" for the admin and trainer screens. Remembered in this browser. Light is the default.
const read = () => {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
};

export default function useColorMode() {
  const [mode, setMode] = useState(read);
  const toggle = () =>
    setMode((m) => {
      const next = m === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* private browsing: the choice just lasts until the tab closes */
      }
      return next;
    });
  return [mode, toggle];
}