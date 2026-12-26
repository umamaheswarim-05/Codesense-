import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import EditorPage from "./pages/EditorPage";
import StudentDashboard from "./pages/StudentDashboard";
import EducatorDashboard from "./pages/EducatorDashboard";
import DeveloperView from "./pages/DeveloperView";
import { getSession, homeFor } from "./auth";

function ProtectedRoute({ roles, children }) {
  const location = useLocation();
  const session = getSession();

  if (!session) {
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }

  // Wrong role -> send the user to their own home page, never show another role's page.
  if (!roles.includes(session.user.role)) {
    return <Navigate to={homeFor(session.user.role)} replace />;
  }

  return children;
}

function LoginGuard() {
  const session = getSession();
  if (!session) return <LoginPage />;
  return <Navigate to={homeFor(session.user.role)} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoginGuard />} />
        {/* Student: Student Dashboard + Editor only */}
        <Route path="/dashboard" element={<ProtectedRoute roles={["student"]}><StudentDashboard /></ProtectedRoute>} />
        <Route path="/editor" element={<ProtectedRoute roles={["student"]}><EditorPage /></ProtectedRoute>} />
        {/* Educator: Educator Dashboard only */}
        <Route path="/educator" element={<ProtectedRoute roles={["educator"]}><EducatorDashboard /></ProtectedRoute>} />
        {/* Developer: Developer View + model comparison only */}
        <Route path="/developer" element={<ProtectedRoute roles={["developer"]}><DeveloperView /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
