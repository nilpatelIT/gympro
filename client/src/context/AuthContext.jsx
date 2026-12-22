import { createContext, useContext, useEffect, useState } from "react";
import api, { TOKEN_KEY } from "../services/api";

const AuthContext = createContext(null);

export const homePath = (role) => (role === "admin" ? "/admin" : role === "trainer" ? "/trainer" : "/member");

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY));

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    api
      .get("/auth/me")
      .then((res) => {
        setUser(res.data.user);
        setProfile(res.data.profile);
      })
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  const store = (data) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    setUser(data.user);
    setProfile(data.profile);
    return data.user;
  };

  const login = async (email, password) => store((await api.post("/auth/login", { email, password })).data);
  const register = async (payload) => store((await api.post("/auth/register", payload)).data);
  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, setProfile, loading, login, register, logout }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
