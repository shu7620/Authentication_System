import { useEffect, useState } from "react";
import { api } from "../api/axiosClient";

const getAdminBase = () => {
  const base = api.defaults.baseURL || "http://localhost:5000/api/auth";
  return base.replace(/\/auth\/?$/, "") + "/admin";
};

export default function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [locked, setLocked] = useState([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const adminUrl = getAdminBase();

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, aRes, lRes] = await Promise.all([
        api.get(`${adminUrl}/users`),
        api.get(`${adminUrl}/alerts`),
        api.get(`${adminUrl}/locked-accounts`),
      ]);
      setUsers(uRes.data.users || []);
      setAlerts(aRes.data.alerts || []);
      setLocked(lRes.data.lockedAccounts || []);
    } catch (err) {
      setMessage(err.response?.data?.error || "Failed to load admin data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleForceRevoke = async (userId) => {
    try {
      const { data } = await api.post(
        `${adminUrl}/users/${userId}/revoke-sessions`
      );
      setMessage(data.message);
      await loadData();
    } catch (err) {
      setMessage(err.response?.data?.error || "Revoke failed");
    }
  };

  const handleUnlock = async (key) => {
    try {
      await api.delete(`${adminUrl}/locked-accounts`, { data: { key } });
      setMessage("Account unlocked in Redis.");
      await loadData();
    } catch (err) {
      setMessage(err.response?.data?.error || "Unlock failed");
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto mt-10 px-4 text-slate-400">
        Loading Admin Security Panel...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto mt-10 px-4 space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Admin Security Panel</h1>
          <p className="text-sm text-slate-400">
            Manage users, Redis login locks, and replay-attack alerts.
          </p>
        </div>
        <button
          onClick={loadData}
          className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-blue-950/50 border border-blue-800 text-blue-200 text-sm">
          {message}
        </div>
      )}

      {/* Locked Accounts (Redis) */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
        <h2 className="font-semibold text-white">
          Locked Accounts ({locked.length})
        </h2>
        {locked.length === 0 ? (
          <p className="text-xs text-slate-400 mt-2">
            No accounts are currently locked in Redis.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {locked.map((item) => (
              <div
                key={item.key}
                className="p-3 rounded-xl bg-red-950/20 border border-red-900/50 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <p className="text-white font-medium">{item.email}</p>
                  <p className="text-xs text-slate-400">
                    IP: {item.ip} • {item.attempts} failed attempts • Unlocks in{" "}
                    {item.ttlSeconds}s
                  </p>
                </div>
                <button
                  onClick={() => handleUnlock(item.key)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs cursor-pointer"
                >
                  Unlock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Users Table */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
        <h2 className="font-semibold text-white mb-3">
          Registered Users ({users.length})
        </h2>
        <table className="w-full text-left text-xs">
          <thead className="text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2 pr-4">Email</th>
              <th className="py-2 pr-4">Role</th>
              <th className="py-2 pr-4">2FA</th>
              <th className="py-2 pr-4">Active Sessions</th>
              <th className="py-2 pr-4">Token Ver</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {users.map((u) => (
              <tr key={u._id}>
                <td className="py-2.5 pr-4 text-white">{u.email}</td>
                <td className="py-2.5 pr-4 uppercase text-blue-400 font-semibold">
                  {u.role}
                </td>
                <td className="py-2.5 pr-4 text-slate-300">
                  {u.twoFactorEnabled ? "Enabled" : "Off"}
                </td>
                <td className="py-2.5 pr-4 text-slate-300">
                  {u.activeSessions}
                </td>
                <td className="py-2.5 pr-4 font-mono text-slate-400">
                  v{u.tokenVersion}
                </td>
                <td className="py-2.5">
                  <button
                    onClick={() => handleForceRevoke(u._id)}
                    className="px-2.5 py-1 rounded bg-red-600/20 hover:bg-red-600 border border-red-700 text-red-300 hover:text-white cursor-pointer"
                  >
                    Force Revoke
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Security Alerts */}
      <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
        <h2 className="font-semibold text-white mb-3">
          Recent Security Alerts ({alerts.length})
        </h2>
        {alerts.length === 0 ? (
          <p className="text-xs text-slate-400">No alerts recorded yet.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-4">Event</th>
                <th className="py-2 pr-4">User</th>
                <th className="py-2 pr-4">IP</th>
                <th className="py-2">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {alerts.map((a) => (
                <tr key={a._id}>
                  <td className="py-2.5 pr-4 text-red-300 font-medium">
                    {a.event}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300">
                    {a.userId?.email || a.metadata?.email || "—"}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-slate-400">
                    {a.ipAddress}
                  </td>
                  <td className="py-2.5 text-slate-400 whitespace-nowrap">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}