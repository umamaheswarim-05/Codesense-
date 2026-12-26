import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { homeFor } from "../auth";

const API_URL = `${process.env.REACT_APP_API_URL || "http://localhost:5000"}/api/auth`;

const PASSWORD_LENGTH = 8;   // passwords are exactly 8 characters

export default function LoginPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("login");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    firstName: "", lastName: "", email: "",
    password: "", confirmPassword: "", role: ""
  });

  // which roles still have a free seat (developer: 1, educator: limited by the backend)
  const [seats, setSeats] = useState({});
  useEffect(() => {
    if (tab !== "register") return;
    fetch(`${API_URL}/role-availability`).then((r) => r.json()).then(setSeats).catch(() => {});
  }, [tab]);
  const isFull = (role) => seats[role] && seats[role].open === false;

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError(""); setSuccess("");
  };

  // ===== LOGIN — connected to backend =====
  const doLogin = async (e) => {
    e.preventDefault();
    if (!form.email) return setError("Email is required.");
    if (!form.email.includes("@")) return setError("Enter a valid email address.");
    if (!form.password) return setError("Password is required.");

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.email, password: form.password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Login failed. Please try again.");
        setLoading(false);
        return;
      }

      // Save token + user info for use across the app
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      setSuccess("Login successful! Redirecting...");

      // Redirect based on role (student -> Student Dashboard, educator -> Educator Dashboard, developer -> Developer View)
      setTimeout(() => navigate(homeFor(data.user.role), { replace: true }), 600);

    } catch (err) {
      setError("Cannot connect to server. Make sure backend is running.");
    } finally {
      setLoading(false);
    }
  };

  // ===== REGISTER — connected to backend =====
  const doRegister = async (e) => {
    e.preventDefault();
    if (!form.firstName || !form.lastName) return setError("Full name is required.");
    if (!form.email || !form.email.includes("@")) return setError("Enter a valid email address.");
    if (!form.role) return setError("Please select your role.");
    if (form.password.length !== PASSWORD_LENGTH) return setError(`Password must be exactly ${PASSWORD_LENGTH} characters.`);
    if (form.password !== form.confirmPassword) return setError("Passwords do not match.");

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          password: form.password,
          role: form.role,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Registration failed. Please try again.");
        setLoading(false);
        return;
      }

      setSuccess("Account created! Please login now.");

      // Switch to login tab after short delay, pre-fill email
      setTimeout(() => {
        setTab("login");
        setForm({ ...form, password: "", confirmPassword: "" });
        setSuccess("");
      }, 1500);

    } catch (err) {
      setError("Cannot connect to server. Make sure backend is running.");
    } finally {
      setLoading(false);
    }
  };

  const switchTab = (t) => { setTab(t); setError(""); setSuccess(""); };

  return (
    <div className="cs-auth">
      <aside className="cs-auth__side">
        <span className="cs-logo">Code<span>Sense</span></span>
        <div>
          <h2>See why your code fails.</h2>
          <p>Run Python, Java, C++ and JavaScript, get every error explained in plain words, and let educators spot who needs help early.</p>
          <div className="cs-term" aria-hidden="true">
            <div><span className="p">$</span> python main.py</div>
            <div className="e">NameError: name 'total' is not defined</div>
            <div className="h">hint: create the variable before you use it</div>
          </div>
        </div>
      </aside>

      <main className="cs-auth__main">
        <div className="cs-auth__box">
          <div className="cs-seg" role="tablist">
            <button role="tab" aria-selected={tab === "login"} className={tab === "login" ? "is-on" : ""} onClick={() => switchTab("login")}>Log in</button>
            <button role="tab" aria-selected={tab === "register"} className={tab === "register" ? "is-on" : ""} onClick={() => switchTab("register")}>Create account</button>
          </div>

          {error && <div className="cs-alert cs-alert--err" role="alert">{error}</div>}
          {success && <div className="cs-alert cs-alert--ok" role="status">{success}</div>}

          {tab === "login" && (
            <form onSubmit={doLogin} noValidate>
              <h1>Welcome back</h1>
              <p>Log in to continue to your dashboard.</p>
              <div className="cs-field">
                <label className="cs-label" htmlFor="email">Email</label>
                <input id="email" className="cs-input" type="email" name="email" autoComplete="username" placeholder="you@college.edu" value={form.email} onChange={handleChange} />
              </div>
              <div className="cs-field">
                <label className="cs-label" htmlFor="password">Password</label>
                <input id="password" className="cs-input" type="password" name="password" autoComplete="current-password" placeholder="Your password" value={form.password} onChange={handleChange} />
              </div>
              <button type="submit" className="cs-btn cs-btn--block" disabled={loading}>{loading ? "Logging in…" : "Log in"}</button>
            </form>
          )}

          {tab === "register" && (
            <form onSubmit={doRegister} noValidate>
              <h1>Create your account</h1>
              <p>Pick a role and a password of exactly {PASSWORD_LENGTH} characters.</p>
              <div className="cs-row2">
                <div className="cs-field">
                  <label className="cs-label" htmlFor="firstName">First name</label>
                  <input id="firstName" className="cs-input" type="text" name="firstName" autoComplete="given-name" value={form.firstName} onChange={handleChange} />
                </div>
                <div className="cs-field">
                  <label className="cs-label" htmlFor="lastName">Last name</label>
                  <input id="lastName" className="cs-input" type="text" name="lastName" autoComplete="family-name" value={form.lastName} onChange={handleChange} />
                </div>
              </div>
              <div className="cs-field">
                <label className="cs-label" htmlFor="remail">Email</label>
                <input id="remail" className="cs-input" type="email" name="email" autoComplete="email" placeholder="you@college.edu" value={form.email} onChange={handleChange} />
              </div>
              <div className="cs-field">
                <label className="cs-label" htmlFor="role">Role</label>
                <select id="role" className="cs-input" name="role" value={form.role} onChange={handleChange}>
                  <option value="">Choose a role</option>
                  <option value="student">Student</option>
                  <option value="educator" disabled={isFull("educator")}>Educator{isFull("educator") ? " (seats full)" : ""}</option>
                  <option value="developer" disabled={isFull("developer")}>Developer{isFull("developer") ? " (seat taken)" : ""}</option>
                </select>
              </div>
              <div className="cs-row2">
                <div className="cs-field">
                  <label className="cs-label" htmlFor="rpass">Password</label>
                  <input id="rpass" className="cs-input" type="password" name="password" maxLength={PASSWORD_LENGTH} autoComplete="new-password" value={form.password} onChange={handleChange} />
                </div>
                <div className="cs-field">
                  <label className="cs-label" htmlFor="cpass">Confirm</label>
                  <input id="cpass" className="cs-input" type="password" name="confirmPassword" maxLength={PASSWORD_LENGTH} autoComplete="new-password" value={form.confirmPassword} onChange={handleChange} />
                </div>
              </div>
              <button type="submit" className="cs-btn cs-btn--block" disabled={loading}>{loading ? "Creating account…" : "Create account"}</button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
