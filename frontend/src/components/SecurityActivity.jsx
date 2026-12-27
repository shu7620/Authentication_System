import { useEffect, useState } from "react";
import { api } from "../api/axiosClient";

const EVENT_STYLES = {
  REUSE_DETECTED: "bg-red-950/60 text-red-300 border-red-800",
  LOGIN_FAILED: "bg-amber-950/60 text-amber-300 border-amber-800",
  LOGIN_LOCKED: "bg-red-950/60 text-red-300 border-red-800",
  "2FA_LOGIN_FAILED": "bg-amber-950/60 text-amber-300 border-amber-800",
  LOGIN_SUCCESS: "bg-emerald-950/60 text-emerald-300 border-emerald-800",
  "2FA_ENABLED": "bg-blue-950/60 text-blue-300 border-blue-800",
  PASSWORD_RESET_COMPLETED: "bg-blue-950/60 text-blue-300 border-blue-800",
};

export default function SecurityActivity() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/audit-logs")
      .then(({ data }) => setLogs(data.logs || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
      <h2 className="font-semibold text-white">Recent Security Activity</h2>
      <p className="text-xs text-slate-400 mt-0.5">
        Immutable audit trail of your last 25 authentication events.
      </p>

      <div className="mt-4 overflow-x-auto">
        {loading ? (
          <p className="text-sm text-slate-400">Loading activity...</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-slate-400">No events recorded yet.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-4">Event</th>
                <th className="py-2 pr-4">IP Address</th>
                <th className="py-2 pr-4">Device</th>
                <th className="py-2">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {logs.map((log, i) => (
                <tr key={i}>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                        EVENT_STYLES[log.event] ||
                        "bg-slate-800 text-slate-200 border-slate-700"
                      }`}
                    >
                      {log.event}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300 font-mono">
                    {log.ipAddress}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-400 max-w-[200px] truncate">
                    {log.userAgent}
                  </td>
                  <td className="py-2.5 text-slate-400 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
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