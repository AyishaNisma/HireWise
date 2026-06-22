import { Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import ResumeUpload from "./pages/ResumeUpload";
import MockInterview from "./pages/MockInterview";
import PlacementPredictor from "./pages/PlacementPredictor";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route path="/dashboard" element={<Dashboard />} />

      <Route path="/upload-resume" element={<ResumeUpload />} />
      <Route
        path="/resume-upload"
        element={<Navigate to="/upload-resume" replace />}
      />

      <Route path="/mock-interview" element={<MockInterview />} />
      <Route path="/placement-predictor" element={<PlacementPredictor />} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default App;