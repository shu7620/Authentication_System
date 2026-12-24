import { createContext, useContext, useEffect, useState } from "react";
import { api, setAccessToken } from "../api/axiosClient";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = async () => {
    const { data } = await api.get("/me");
    setUser(data.user);
  };

  // Restore session on page reload via HttpOnly refresh cookie
  useEffect(() => {
    const initAuth = async () => {
      try {
        const { data } = await api.post("/refresh");
        setAccessToken(data.accessToken);
        await fetchMe();
      } catch {
        setAccessToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };
    initAuth();
  }, []);

  const loginSuccess = async (accessToken, userData) => {
    setAccessToken(accessToken);
    if (userData) setUser(userData);
    else await fetchMe();
  };

  const logout = async () => {
    try {
      await api.post("/logout");
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  const logoutAll = async () => {
    try {
      await api.post("/logout-all");
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, loginSuccess, logout, logoutAll, fetchMe }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);