import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";
import PasskeyManager from "../components/PasskeyManager";
import SecurityActivity from "../components/SecurityActivity";
import ReplayAttackDemo from "../components/ReplayAttackDemo";

export default function Dashboard() {
  const { user, logoutAll } = useAuth();
  const navigate = useNavigate();
  const [adminResult, setAdminResult] = useState(null);

  const testAdminRoute = async () => {
    try {
      const { data } = await api.get("/admin/dashboard");
      setAdminResult({ ok: true, text: data.message });
    } catch (err) {
      setAdminResult({
        ok: false,
        text: `${err.response?.status}: ${err.response?.data?.error}`,
      });
    }
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    navigate("/login");
  };

  return (
    <div className="max-w-3xl mx-auto mt-10 px-4 space-y-6 pb-12">
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
        <h1 className="text-2xl font-bold text-white">Account Dashboard</h1>
        <div className="mt-4 grid sm:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
            <span className="text-slate-400">Email</span>
            <p className="text-white font-medium mt-1">{user.email}</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
            <span className="text-slate-400">Role (RBAC)</span>
            <p className="text-blue-400 font-semibold uppercase mt-1">
              {user.role}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
            <span className="text-slate-400">Email Verified</span>
            <p
              className={`font-semibold mt-1 ${
                user.isEmailVerified ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {user.isEmailVerified ? "Verified" : "Pending"}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
            <span className="text-slate-400">Member Since</span>
            <p className="text-white mt-1">
              {new Date(user.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
      </div>

      <PasskeyManager />

      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h2 className="font-semibold text-white">RBAC Authorization Test</h2>
          <p className="text-xs text-slate-400">
            Calls <code>GET /api/auth/admin/dashboard</code>
          </p>
          {adminResult && (
            <p
              className={`text-sm mt-2 font-medium ${
                adminResult.ok ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {adminResult.text}
            </p>
          )}
        </div>
        <button
          onClick={testAdminRoute}
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-white cursor-pointer"
        >
          Test Admin Endpoint
        </button>
      </div>

      <div className="p-6 bg-red-950/20 border border-red-900/50 rounded-2xl flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h2 className="font-semibold text-red-400">Logout Everywhere</h2>
          <p className="text-xs text-slate-400">
            Increments <code>tokenVersion</code> in MongoDB/Redis & revokes all
            refresh families.
          </p>
        </div>
        <button
          onClick={handleLogoutAll}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-sm text-white font-medium cursor-pointer"
        >
          Revoke All Devices
        </button>
      </div>
      <ReplayAttackDemo />
      <SecurityActivity />
    </div>
  );
}
