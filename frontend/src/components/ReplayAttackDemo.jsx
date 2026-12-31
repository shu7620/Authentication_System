import { useState } from "react";
import { api } from "../api/axiosClient";

export default function ReplayAttackDemo() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const runSimulation = async () => {
    setLoading(true);
    try {
      const { data } = await api.post("/demo/simulate-replay");
      setResult(data);
    } catch (err) {
      setResult({ error: err.response?.data?.error || "Simulation failed" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 bg-amber-950/20 border border-amber-800/50 rounded-2xl">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h2 className="font-semibold text-amber-400">
            Interactive Security Demo: Token Replay Attack
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Simulates an attacker replaying a stolen refresh token in an isolated session family.
          </p>
        </div>
        <button
          onClick={runSimulation}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-sm text-white font-medium cursor-pointer"
        >
          {loading ? "Simulating..." : "Simulate Replay Attack"}
        </button>
      </div>

      {result && !result.error && (
        <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-2">
          <div className="flex items-center justify-between text-emerald-400 font-semibold">
            <span>Attack Blocked — Family Revoked ({result.revokedTokensInFamily} tokens)</span>
            <span className="font-mono text-slate-400">{result.familyId}</span>
          </div>
          <ul className="space-y-1 text-slate-300 list-disc list-inside">
            {result.timeline.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
          <p className="text-amber-400 pt-1">
            Refresh the page or check Recent Security Activity below to see the logged{" "}
            <code>{result.auditEvent}</code> event.
          </p>
        </div>
      )}

      {result?.error && (
        <p className="mt-3 text-xs text-red-400">{result.error}</p>
      )}
    </div>
  );
}