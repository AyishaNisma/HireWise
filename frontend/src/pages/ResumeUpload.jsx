import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import jsPDF from "jspdf";

import {
  CircularProgressbar,
  buildStyles,
} from "react-circular-progressbar";

import "react-circular-progressbar/dist/styles.css";

function ResumeUpload() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const storedUser = localStorage.getItem("hirewiseUser");

    if (!storedUser) {
      navigate("/login");
    } else {
      setUser(JSON.parse(storedUser));
    }
  }, [navigate]);

  const handleUpload = async () => {
    if (!file) {
      setMessage("Please choose a resume PDF first");
      return;
    }

    if (!user) {
      setMessage("Please login first");
      return;
    }

    try {
      setLoading(true);
      setMessage("");
      setResult(null);

      const formData = new FormData();
      formData.append("resume", file);
      formData.append("user_id", user.id);

      const response = await axios.post(
        "http://127.0.0.1:5000/upload-resume",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );

      setResult(response.data);
      setMessage("Resume analyzed and saved to history");
    } catch (error) {
      console.log(error);
      setMessage("Resume analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const downloadReport = () => {
    if (!result) return;

    const doc = new jsPDF();

    let y = 20;

    doc.setFontSize(18);
    doc.text("HireWise Resume Analysis Report", 15, y);

    y += 15;

    doc.setFontSize(12);
    doc.text(`Resume Score: ${result.score}`, 15, y);
    y += 8;
    doc.text(`ATS Score: ${result.ats_score}`, 15, y);
    y += 12;

    const addSection = (title, items) => {
      doc.setFontSize(14);
      doc.text(title, 15, y);
      y += 8;

      doc.setFontSize(11);

      if (!items || items.length === 0) {
        doc.text("No data available", 18, y);
        y += 8;
        return;
      }

      items.forEach((item) => {
        const lines = doc.splitTextToSize(`• ${item}`, 175);

        if (y > 275) {
          doc.addPage();
          y = 20;
        }

        doc.text(lines, 18, y);
        y += lines.length * 7;
      });

      y += 5;
    };

    addSection("Detected Skills", result.skills);
    addSection("Recommended Roles", result.recommended_roles);
    addSection("Career Roadmap", result.career_roadmap);
    addSection("Strengths", result.strengths);
    addSection("Improvements", result.improvements);

    doc.save("HireWise_Resume_Report.pdf");
  };

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-black via-gray-950 to-orange-950 text-white px-6 py-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-10">
          <div>
            <h1 className="text-4xl font-extrabold">
              Hire<span className="text-orange-400">Wise</span>
            </h1>
            <p className="text-gray-300 mt-2">
              AI-powered Resume Analyzer
            </p>
          </div>

          <button
            onClick={() => navigate("/dashboard")}
            className="px-5 py-2 rounded-xl bg-white/10 border border-white/20 hover:border-orange-400 transition"
          >
            Back to Dashboard
          </button>
        </div>

        {/* Upload Section */}
        <motion.div
          initial={{ opacity: 0, y: 35 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl mb-10"
        >
          <h2 className="text-3xl font-bold mb-3">
            Upload Your Resume
          </h2>

          <p className="text-gray-300 mb-7">
            Upload your PDF resume and HireWise will analyze your ATS score,
            skills, strengths, improvements, career roadmap, and recommended
            roles.
          </p>

          <div className="flex flex-col md:flex-row gap-4 items-center">
            <label className="w-full md:w-auto px-6 py-3 rounded-xl bg-black/40 border border-white/20 hover:border-orange-400 cursor-pointer text-center transition">
              {file ? file.name : "Choose PDF Resume"}
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => setFile(e.target.files[0])}
                className="hidden"
              />
            </label>

            <button
              onClick={handleUpload}
              disabled={loading}
              className="w-full md:w-auto px-8 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 font-semibold transition disabled:opacity-60"
            >
              {loading ? "Analyzing..." : "Analyze Resume"}
            </button>
          </div>

          {message && (
            <p className="mt-5 text-orange-300">
              {message}
            </p>
          )}
        </motion.div>

        {/* Result Section */}
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 35 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="space-y-10"
          >
            {/* Score Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-7 shadow-2xl flex flex-col items-center">
                <div className="w-32 h-32 mb-4">
                  <CircularProgressbar
                    value={result.score}
                    text={`${result.score}%`}
                    styles={buildStyles({
                      pathColor: "#f97316",
                      textColor: "#ffffff",
                      trailColor: "#374151",
                    })}
                  />
                </div>
                <h3 className="text-xl font-bold">Resume Score</h3>
              </div>

              <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-7 shadow-2xl flex flex-col items-center">
                <div className="w-32 h-32 mb-4">
                  <CircularProgressbar
                    value={result.ats_score}
                    text={`${result.ats_score}%`}
                    styles={buildStyles({
                      pathColor: "#f97316",
                      textColor: "#ffffff",
                      trailColor: "#374151",
                    })}
                  />
                </div>
                <h3 className="text-xl font-bold">ATS Score</h3>
              </div>

              <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-7 shadow-2xl flex flex-col items-center justify-center">
                <p className="text-5xl font-bold text-orange-400">
                  {result.skills?.length || 0}
                </p>
                <h3 className="text-xl font-bold mt-3">Skills Found</h3>
              </div>
            </div>

            {/* Details */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl">
                <h3 className="text-2xl font-bold text-orange-400 mb-5">
                  Detected Skills
                </h3>

                <div className="flex flex-wrap gap-3">
                  {result.skills?.map((skill, index) => (
                    <span
                      key={index}
                      className="px-4 py-2 rounded-full bg-orange-500/20 border border-orange-400/30 text-orange-300"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl">
                <h3 className="text-2xl font-bold text-orange-400 mb-5">
                  Recommended Roles
                </h3>

                <ul className="space-y-3">
                  {result.recommended_roles?.map((role, index) => (
                    <li key={index} className="text-gray-300">
                      🚀 {role}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl">
                <h3 className="text-2xl font-bold text-orange-400 mb-5">
                  Career Roadmap
                </h3>

                <div className="space-y-4">
                  {result.career_roadmap?.map((step, index) => (
                    <div key={index} className="flex gap-4 items-start">
                      <div className="w-8 h-8 rounded-full bg-orange-500 flex items-center justify-center font-bold">
                        {index + 1}
                      </div>
                      <p className="text-gray-300 pt-1">{step}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl">
                <h3 className="text-2xl font-bold text-orange-400 mb-5">
                  Strengths & Improvements
                </h3>

                <h4 className="font-bold mb-3">Strengths</h4>
                <ul className="space-y-2 mb-5">
                  {result.strengths?.map((item, index) => (
                    <li key={index} className="text-gray-300">
                      ✅ {item}
                    </li>
                  ))}
                </ul>

                <h4 className="font-bold mb-3">Improvements</h4>
                <ul className="space-y-2">
                  {result.improvements?.map((item, index) => (
                    <li key={index} className="text-gray-300">
                      ⚡ {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Resume Content */}
            <div className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl">
              <h3 className="text-2xl font-bold text-orange-400 mb-5">
                Extracted Resume Content
              </h3>

              <div className="max-h-96 overflow-y-auto bg-black/30 border border-white/10 rounded-2xl p-5 text-gray-300 whitespace-pre-wrap">
                {result.resume_text}
              </div>

              <button
                onClick={downloadReport}
                className="mt-6 px-7 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 font-semibold transition"
              >
                Download PDF Report
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default ResumeUpload;