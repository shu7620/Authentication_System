import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300">
        Restoring secure session...
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (role && user.role !== role) {
    return (
      <div className="max-w-lg mx-auto mt-20 p-6 bg-red-950/40 border border-red-800 rounded-xl text-center">
        <h2 className="text-xl font-bold text-red-400">403 Forbidden</h2>
        <p className="text-slate-300 mt-2">
          You need the <strong>{role}</strong> role to view this page.
        </p>
      </div>
    );
  }

  return children;
}