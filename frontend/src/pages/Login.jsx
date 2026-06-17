import { Link } from "react-router-dom";

function Login() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-indigo-900 to-purple-900 flex items-center justify-center">
      <div className="bg-white/10 backdrop-blur-lg p-8 rounded-2xl shadow-xl w-96 border border-white/20">
        
        <h1 className="text-3xl font-bold text-white text-center mb-2">
          HireWise
        </h1>

        <p className="text-gray-300 text-center mb-6">
          AI Resume Analyzer & Mock Interview Platform
        </p>

        <input
          type="email"
          placeholder="Email"
          className="w-full p-3 rounded-lg mb-4 bg-white/20 text-white placeholder-gray-300 outline-none"
        />

        <input
          type="password"
          placeholder="Password"
          className="w-full p-3 rounded-lg mb-6 bg-white/20 text-white placeholder-gray-300 outline-none"
        />

        <button className="w-full bg-blue-500 hover:bg-blue-600 text-white py-3 rounded-lg font-semibold">
          Login
        </button>

        <p className="text-center text-gray-300 mt-4">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="text-blue-400 hover:text-blue-300 font-semibold"
          >
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Login;