"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminInfo } from "./types";

const TOKEN_KEY = "cnu_admin_token";
const ADMIN_KEY = "cnu_admin_info";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function storeSession(token: string, admin: AdminInfo) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(ADMIN_KEY, JSON.stringify(admin));
}

export function clearSession() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(ADMIN_KEY);
}

export function useAdminSession() {
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminInfo | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setToken(getStoredToken());
    const raw = window.localStorage.getItem(ADMIN_KEY);
    setAdmin(raw ? JSON.parse(raw) : null);
    setReady(true);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setToken(null);
    setAdmin(null);
  }, []);

  return { token, admin, ready, logout, setToken, setAdmin };
}
