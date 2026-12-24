import { useEffect, useState } from "react";
import { api } from "../api/axiosClient";

export default function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadSessions = async () => {
    try {
      const { data } = await api.get("/sessions");
      setSessions(data.sessions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const revoke = async (familyId) => {
    await api.delete(`/sessions/${familyId}`);
    setSessions((prev) => prev.filter((s) => s.familyId !== familyId));
  };

  return (
    <div className="max-w-3xl mx-auto mt-10 px-4">
      <h1 className="text-2xl font-bold text-white">Active Device Sessions</h1>
      <p className="text-slate-400 text-sm mt-1">
        Each login creates a unique Refresh Token family. Revoke any device remotely.
      </p>

      <div className="mt-6 space-y-3">
        {loading && <p className="text-slate-400">Loading sessions...</p>}
        {!loading && sessions.length === 0 && (
          <p className="text-slate-400">No active sessions found.</p>
        )}
        {sessions.map((s) => (
          <div
            key={s.familyId}
            className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-between gap-4"
          >
            <div className="text-sm">
              <p className="text-white font-medium break-all">{s.userAgent}</p>
              <p className="text-slate-400 text-xs mt-1">
                IP: {s.ipAddress} • Created:{" "}
                {new Date(s.createdAt).toLocaleString()}
              </p>
            </div>
            <button
              onClick={() => revoke(s.familyId)}
              className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600 border border-red-700 text-red-300 hover:text-white text-xs font-medium cursor-pointer shrink-0"
            >
              Revoke
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}