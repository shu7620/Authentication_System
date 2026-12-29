// import { useState } from "react";
// import { Link, useNavigate } from "react-router-dom";
// import { api } from "../api/axiosClient";
// import { useAuth } from "../context/AuthContext";
// import { startAuthentication } from "@simplewebauthn/browser";

// export default function Login() {
//   const { loginSuccess } = useAuth();
//   const navigate = useNavigate();

//   const [email, setEmail] = useState("");
//   const [password, setPassword] = useState("");
//   const [challengeToken, setChallengeToken] = useState(null);
//   const [useRecovery, setUseRecovery] = useState(false);
//   const [code, setCode] = useState("");
//   const [error, setError] = useState("");
//   const [loading, setLoading] = useState(false);

//   const handleLogin = async (e) => {
//     e.preventDefault();
//     setError("");
//     setLoading(true);
//     try {
//       const { data } = await api.post("/login", { email, password });
//       if (data.require2FA) {
//         setChallengeToken(data.challengeToken);
//       } else {
//         await loginSuccess(data.accessToken, data.user);
//         navigate("/dashboard");
//       }
//     } catch (err) {
//       setError(err.response?.data?.error || "Login failed");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleVerify2FA = async (e) => {
//     e.preventDefault();
//     setError("");
//     setLoading(true);
//     try {
//       const payload = useRecovery
//         ? { challengeToken, recoveryCode: code.trim() }
//         : { challengeToken, code: code.trim() };

//       const { data } = await api.post("/2fa/verify-login", payload);
//       await loginSuccess(data.accessToken, data.user);
//       navigate("/dashboard");
//     } catch (err) {
//       setError(err.response?.data?.error || "Invalid 2FA code");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handlePasskeyLogin = async () => {
//     setError("");
//     setLoading(true);
//     try {
//       const { data } = await api.post("/passkey/login/options", { email });
//       const assertionResp = await startAuthentication({
//         optionsJSON: data.options,
//       });
//       const verifyRes = await api.post("/passkey/login/verify", {
//         response: assertionResp,
//         challengeKey: data.challengeKey,
//       });
//       await loginSuccess(verifyRes.data.accessToken, verifyRes.data.user);
//       navigate("/dashboard");
//     } catch (err) {
//       setError(
//         err.response?.data?.error || err.message || "Passkey login failed",
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <div className="max-w-md mx-auto mt-16 p-8 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl">
//       <h1 className="text-2xl font-bold text-white">
//         {challengeToken ? "Two-Factor Verification" : "Welcome back"}
//       </h1>
//       <p className="text-slate-400 text-sm mt-1">
//         {challengeToken
//           ? useRecovery
//             ? "Enter one of your single-use recovery codes."
//             : "Enter the 6-digit code from your authenticator app."
//           : "Sign in to access your account."}
//       </p>

//       {error && (
//         <div className="mt-4 p-3 rounded-lg bg-red-950/50 border border-red-800 text-red-300 text-sm">
//           {error}
//         </div>
//       )}

//       {!challengeToken ? (
//         <form onSubmit={handleLogin} className="mt-6 space-y-4">
//           <div>
//             <label className="block text-sm text-slate-300 mb-1">Email</label>
//             <input
//               type="email"
//               required
//               value={email}
//               onChange={(e) => setEmail(e.target.value)}
//               className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-blue-500 outline-none"
//             />
//           </div>
//           <div>
//             <label className="block text-sm text-slate-300 mb-1">
//               Password
//             </label>
//             <input
//               type="password"
//               required
//               value={password}
//               onChange={(e) => setPassword(e.target.value)}
//               className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-blue-500 outline-none"
//             />
//           </div>
//           <div className="flex justify-end">
//             <Link
//               to="/forgot-password"
//               className="text-xs text-blue-400 hover:underline"
//             >
//               Forgot password?
//             </Link>
//           </div>
//           <button
//             disabled={loading}
//             className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
//           >
//             {loading ? "Signing in..." : "Sign In"}
//           </button>

//           <button
//             type="button"
//             onClick={handlePasskeyLogin}
//             disabled={loading}
//             className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-medium cursor-pointer"
//           >
//             Sign in with Passkey
//           </button>
//         </form>
//       ) : (
//         <form onSubmit={handleVerify2FA} className="mt-6 space-y-4">
//           <input
//             type="text"
//             required
//             placeholder={useRecovery ? "a1b2-c3d4" : "123456"}
//             value={code}
//             onChange={(e) => setCode(e.target.value)}
//             className="w-full px-3.5 py-2.5 text-center tracking-widest text-lg rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-blue-500 outline-none"
//           />
//           <button
//             disabled={loading}
//             className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
//           >
//             {loading ? "Verifying..." : "Verify & Continue"}
//           </button>
//           <button
//             type="button"
//             onClick={() => {
//               setUseRecovery(!useRecovery);
//               setCode("");
//               setError("");
//             }}
//             className="w-full text-xs text-blue-400 hover:underline cursor-pointer"
//           >
//             {useRecovery
//               ? "Use authenticator app instead"
//               : "Use a recovery code instead"}
//           </button>
//         </form>
//       )}

//       {!challengeToken && (
//         <p className="text-center text-sm text-slate-400 mt-6">
//           Don't have an account?{" "}
//           <Link to="/register" className="text-blue-400 hover:underline">
//             Sign up
//           </Link>
//         </p>
//       )}
//     </div>
//   );
// }

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/axiosClient";
import { useAuth } from "../context/AuthContext";
import { startAuthentication } from "@simplewebauthn/browser";

const apiBase =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api/auth";

export default function Login() {
  const { loginSuccess } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/login", { email, password });
      if (data.require2FA) {
        setChallengeToken(data.challengeToken);
      } else {
        await loginSuccess(data.accessToken, data.user);
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.response?.data?.error || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const payload = useRecovery
        ? { challengeToken, recoveryCode: code.trim() }
        : { challengeToken, code: code.trim() };

      const { data } = await api.post("/2fa/verify-login", payload);
      await loginSuccess(data.accessToken, data.user);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.error || "Invalid 2FA code");
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/passkey/login/options", { email });
      const assertionResp = await startAuthentication({
        optionsJSON: data.options,
      });
      const verifyRes = await api.post("/passkey/login/verify", {
        response: assertionResp,
        challengeKey: data.challengeKey,
      });
      await loginSuccess(verifyRes.data.accessToken, verifyRes.data.user);
      navigate("/dashboard");
    } catch (err) {
      setError(
        err.response?.data?.error || err.message || "Passkey login failed",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-16 p-8 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl">
      <h1 className="text-2xl font-bold text-white">
        {challengeToken ? "Two-Factor Verification" : "Welcome back"}
      </h1>
      <p className="text-slate-400 text-sm mt-1">
        {challengeToken
          ? useRecovery
            ? "Enter one of your single-use recovery codes."
            : "Enter the 6-digit code from your authenticator app."
          : "Sign in to access your account."}
      </p>

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-950/50 border border-red-800 text-red-300 text-sm">
          {error}
        </div>
      )}

      {!challengeToken ? (
        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm text-slate-300 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm text-slate-300 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs text-blue-400 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <button
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>

          <button
            type="button"
            onClick={handlePasskeyLogin}
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-medium cursor-pointer"
          >
            Sign in with Passkey
          </button>

          <div className="relative py-2">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-800" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-slate-900 px-2 text-slate-500">
                Or continue with
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`${apiBase}/oauth/google`}
              className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-center text-sm text-white font-medium"
            >
              Google
            </a>
            <a
              href={`${apiBase}/oauth/github`}
              className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-center text-sm text-white font-medium"
            >
              GitHub
            </a>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerify2FA} className="mt-6 space-y-4">
          <input
            type="text"
            required
            placeholder={useRecovery ? "a1b2-c3d4" : "123456"}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full px-3.5 py-2.5 text-center tracking-widest text-lg rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-blue-500 outline-none"
          />
          <button
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
          >
            {loading ? "Verifying..." : "Verify & Continue"}
          </button>
          <button
            type="button"
            onClick={() => {
              setUseRecovery(!useRecovery);
              setCode("");
              setError("");
            }}
            className="w-full text-xs text-blue-400 hover:underline cursor-pointer"
          >
            {useRecovery
              ? "Use authenticator app instead"
              : "Use a recovery code instead"}
          </button>
        </form>
      )}

      {!challengeToken && (
        <p className="text-center text-sm text-slate-400 mt-6">
          Don't have an account?{" "}
          <Link to="/register" className="text-blue-400 hover:underline">
            Sign up
          </Link>
        </p>
      )}
    </div>
  );
}
