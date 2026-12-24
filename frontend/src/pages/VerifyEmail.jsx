import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/axiosClient";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState("verifying");
  const [message, setMessage] = useState("Verifying your email...");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Missing verification token.");
      return;
    }

    api
      .post("/verify-email", { token })
      .then((res) => {
        setStatus("success");
        setMessage(res.data.message);
      })
      .catch((err) => {
        setStatus("error");
        setMessage(err.response?.data?.error || "Verification failed");
      });
  }, [token]);

  return (
    <div className="max-w-md mx-auto mt-20 p-8 bg-slate-900 border border-slate-800 rounded-2xl text-center">
      <h1
        className={`text-xl font-bold ${
          status === "success"
            ? "text-emerald-400"
            : status === "error"
            ? "text-red-400"
            : "text-white"
        }`}
      >
        {status === "success"
          ? "Email Verified"
          : status === "error"
          ? "Verification Failed"
          : "Checking Link..."}
      </h1>
      <p className="text-slate-300 text-sm mt-2">{message}</p>
      <Link
        to="/login"
        className="inline-block mt-6 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
      >
        Go to Login
      </Link>
    </div>
  );
}