import { useState } from "react";
import { api } from "../api/axiosClient";

export default function Security2FA() {
  const [setupData, setSetupData] = useState(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [error, setError] = useState("");

  const startSetup = async () => {
    setError("");
    try {
      const { data } = await api.post("/2fa/setup");
      setSetupData(data);
    } catch (err) {
      setError(err.response?.data?.error || "Could not start 2FA setup");
    }
  };

  const confirmEnable = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const { data } = await api.post("/2fa/enable", { code });
      setRecoveryCodes(data.recoveryCodes);
      setSetupData(null);
    } catch (err) {
      setError(err.response?.data?.error || "Invalid authenticator code");
    }
  };

  return (
    <div className="max-w-xl mx-auto mt-10 px-4">
      <div className="p-8 bg-slate-900 border border-slate-800 rounded-2xl">
        <h1 className="text-2xl font-bold text-white">Two-Factor Auth (TOTP)</h1>
        <p className="text-slate-400 text-sm mt-1">
          Protect your account with Google Authenticator or Authy.
        </p>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-950/50 border border-red-800 text-red-300 text-sm">
            {error}
          </div>
        )}

        {!setupData && recoveryCodes.length === 0 && (
          <button
            onClick={startSetup}
            className="mt-6 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
          >
            Set Up 2FA
          </button>
        )}

        {setupData && (
          <div className="mt-6 space-y-4">
            <img
              src={setupData.qrCodeDataUrl}
              alt="2FA QR Code"
              className="w-48 h-48 mx-auto rounded-lg bg-white p-2"
            />
            <p className="text-xs text-center text-slate-400 break-all">
              Manual key: <code className="text-blue-400">{setupData.manualEntryKey}</code>
            </p>
            <form onSubmit={confirmEnable} className="flex gap-2">
              <input
                type="text"
                required
                placeholder="6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white outline-none"
              />
              <button className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer">
                Enable
              </button>
            </form>
          </div>
        )}

        {recoveryCodes.length > 0 && (
          <div className="mt-6 p-4 rounded-xl bg-amber-950/30 border border-amber-800">
            <h2 className="font-semibold text-amber-400">
              Save your recovery codes (shown only once!)
            </h2>
            <div className="grid grid-cols-2 gap-2 mt-3 font-mono text-sm text-white">
              {recoveryCodes.map((c) => (
                <div key={c} className="p-2 rounded bg-slate-950 text-center">
                  {c}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}