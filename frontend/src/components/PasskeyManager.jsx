import { useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import { api } from "../api/axiosClient";

export default function PasskeyManager() {
  const [passkeys, setPasskeys] = useState([]);
  const [deviceName, setDeviceName] = useState("");
  const [status, setStatus] = useState("");

  const loadPasskeys = async () => {
    const { data } = await api.get("/passkey");
    setPasskeys(data.passkeys || []);
  };

  useEffect(() => {
    loadPasskeys();
  }, []);

  const handleRegister = async () => {
    setStatus("");
    try {
      const { data: options } = await api.post("/passkey/register/options");
      const attResp = await startRegistration({ optionsJSON: options });
      const { data } = await api.post("/passkey/register/verify", {
        response: attResp,
        deviceName: deviceName.trim() || "My Device",
      });
      setStatus(data.message);
      setDeviceName("");
      await loadPasskeys();
    } catch (err) {
      setStatus(err.response?.data?.error || err.message || "Registration cancelled");
    }
  };

  const handleDelete = async (id) => {
    await api.delete(`/passkey/${id}`);
    setPasskeys((prev) => prev.filter((p) => p._id !== id));
  };

  return (
    <div className="p-6 bg-slate-900 border border-slate-800 rounded-2xl">
      <h2 className="font-semibold text-white">Passkeys (Passwordless Login)</h2>
      <p className="text-xs text-slate-400 mt-0.5">
        Use Windows Hello, Touch ID, or a security key to sign in without a password.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          type="text"
          placeholder="Device name (e.g. Laptop Touch ID)"
          value={deviceName}
          onChange={(e) => setDeviceName(e.target.value)}
          className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white outline-none"
        />
        <button
          onClick={handleRegister}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm text-white font-medium cursor-pointer"
        >
          Add Passkey
        </button>
      </div>

      {status && <p className="text-xs text-emerald-400 mt-2">{status}</p>}

      {passkeys.length > 0 && (
        <ul className="mt-4 space-y-2">
          {passkeys.map((pk) => (
            <li
              key={pk._id}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 text-sm"
            >
              <div>
                <p className="text-white font-medium">{pk.deviceName}</p>
                <p className="text-xs text-slate-400">
                  Added {new Date(pk.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                onClick={() => handleDelete(pk._id)}
                className="text-xs text-red-400 hover:text-red-300 cursor-pointer"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}