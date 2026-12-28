// import { Link, useNavigate } from "react-router-dom";
// import { ShieldCheck, LogOut } from "lucide-react";
// import { useAuth } from "../context/AuthContext";

// export default function Navbar() {
//   const { user, logout } = useAuth();
//   const navigate = useNavigate();

//   const handleLogout = async () => {
//     await logout();
//     navigate("/login");
//   };

//   return (
//     <nav className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
//       <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
//         <Link to="/" className="flex items-center gap-2 font-bold text-white">
//           <ShieldCheck className="w-6 h-6 text-blue-500" />
//           <span>AuthEngine</span>
//         </Link>

//         <div className="flex items-center gap-4 text-sm">
//           {user ? (
//             <>
//               <Link to="/dashboard" className="text-slate-300 hover:text-white">
//                 Dashboard
//               </Link>
//               <Link to="/sessions" className="text-slate-300 hover:text-white">
//                 Sessions
//               </Link>
//               <Link to="/security-2fa" className="text-slate-300 hover:text-white">
//                 2FA
//               </Link>
//               <button
//                 onClick={handleLogout}
//                 className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
//               >
//                 <LogOut className="w-4 h-4" />
//                 Logout
//               </button>
//             </>
//           ) : (
//             <>
//               <Link to="/login" className="text-slate-300 hover:text-white">
//                 Login
//               </Link>
//               <Link
//                 to="/register"
//                 className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
//               >
//                 Sign Up
//               </Link>
//             </>
//           )}
//         </div>
//       </div>
//     </nav>
//   );
// }

import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <nav className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-white">
          <ShieldCheck className="w-6 h-6 text-blue-500" />
          <span>AuthEngine</span>
        </Link>

        <div className="flex items-center gap-4 text-sm">
          {user ? (
            <>
              <Link to="/dashboard" className="text-slate-300 hover:text-white">
                Dashboard
              </Link>
              <Link to="/sessions" className="text-slate-300 hover:text-white">
                Sessions
              </Link>
              <Link to="/security-2fa" className="text-slate-300 hover:text-white">
                2FA
              </Link>
              {user.role === "admin" && (
                <Link to="/admin" className="text-amber-400 hover:text-amber-300">
                  Admin
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-slate-300 hover:text-white">
                Login
              </Link>
              <Link
                to="/register"
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}