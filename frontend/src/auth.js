// Central auth + role helpers used by every page.
const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:5000";

// Where each role is allowed to go. Student: Student Dashboard (+ Editor).
export const ROLE_HOME = {
  student: "/editor",
  educator: "/educator",
  developer: "/developer",
};

export const ROLE_ROUTES = {
  student: ["/dashboard", "/editor"],
  educator: ["/educator"],
  developer: ["/developer"],
};

function tokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.exp ? payload.exp * 1000 < Date.now() : false;
  } catch {
    return true;
  }
}

export function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

export function getSession() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const token = localStorage.getItem("token");
    if (!user || !token || !ROLE_HOME[user.role] || tokenExpired(token)) {
      clearSession();
      return null;
    }
    return { user, token };
  } catch {
    clearSession();
    return null;
  }
}

export function homeFor(role) {
  return ROLE_HOME[role] || "/";
}

export function logout() {
  clearSession();
  window.location.replace("/");
}

// fetch() with the token attached. If the token is expired/invalid -> back to login.
export async function authFetch(path, options = {}) {
  const session = getSession();
  if (!session) {
    logout();
    throw new Error("Session expired");
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${session.token}`,
    },
  });
  if (res.status === 401) {
    logout();
    throw new Error("Session expired");
  }
  return res;
}
