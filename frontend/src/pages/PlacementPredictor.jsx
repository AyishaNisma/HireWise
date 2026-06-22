import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { jsPDF } from "jspdf";

const API_BASE_URL = "http://127.0.0.1:5000";

function PlacementPredictor() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [history, setHistory] = useState([]);

  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchPlacementHistory = async (userId) => {
    if (!userId) return;

    setHistoryLoading(true);

    try {
      const response = await axios.get(
        `${API_BASE_URL}/placement-history/${userId}`
      );

      if (response.data.success) {
        setHistory(response.data.history || []);
      }
    } catch (err) {
      console.error("Placement history error:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    const savedUser = localStorage.getItem("hirewiseUser");

    if (!savedUser) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      const parsedUser = JSON.parse(savedUser);

      if (!parsedUser?.id) {
        localStorage.removeItem("hirewiseUser");
        localStorage.removeItem("user");
        navigate("/login", { replace: true });
        return;
      }

      setUser(parsedUser);
      fetchPlacementHistory(parsedUser.id);
    } catch (err) {
      console.error("User parse error:", err);
      localStorage.removeItem("hirewiseUser");
      localStorage.removeItem("user");
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const fetchPlacementPrediction = async () => {
    if (!user?.id) {
      setError("Please login first.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await axios.get(
        `${API_BASE_URL}/placement-predict/${user.id}`
      );

      if (response.data.success) {
        setPrediction(response.data);
        fetchPlacementHistory(user.id);
      } else {
        setError(response.data.message || "Placement prediction failed.");
      }
    } catch (err) {
      console.error("Placement prediction error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to generate placement prediction. Please analyze your resume and complete a mock interview first."
      );
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateValue) => {
    if (!dateValue) return "Not available";

    try {
      return new Date(dateValue).toLocaleString();
    } catch {
      return dateValue;
    }
  };

  const getScoreColor = (score) => {
    if (score >= 85) return "text-green-400";
    if (score >= 70) return "text-blue-400";
    if (score >= 55) return "text-yellow-400";
    return "text-red-400";
  };

  const getProgressColor = (score) => {
    if (score >= 85) return "bg-green-500";
    if (score >= 70) return "bg-blue-500";
    if (score >= 55) return "bg-yellow-500";
    return "bg-red-500";
  };

  const getReadinessBadgeColor = (score) => {
    if (score >= 85)
      return "bg-green-500/20 border-green-400/40 text-green-200";
    if (score >= 70)
      return "bg-blue-500/20 border-blue-400/40 text-blue-200";
    if (score >= 55)
      return "bg-yellow-500/20 border-yellow-400/40 text-yellow-200";
    return "bg-red-500/20 border-red-400/40 text-red-200";
  };

  const getAIStatusBadge = (aiUsed) => {
    if (aiUsed) {
      return "bg-purple-500/20 border-purple-400/40 text-purple-200";
    }

    return "bg-yellow-500/20 border-yellow-400/40 text-yellow-200";
  };

  const downloadPlacementReport = () => {
    if (!prediction) {
      alert("Please generate a placement prediction first.");
      return;
    }

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;
    let y = 18;

    const addPageIfNeeded = (extraSpace = 20) => {
      if (y + extraSpace > 280) {
        doc.addPage();
        y = 18;
      }
    };

    const addTitle = (text) => {
      addPageIfNeeded(15);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(text, margin, y);
      y += 8;
    };

    const addText = (text, fontSize = 10) => {
      if (!text) return;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(fontSize);

      const lines = doc.splitTextToSize(String(text), pageWidth - margin * 2);

      lines.forEach((line) => {
        addPageIfNeeded(8);
        doc.text(line, margin, y);
        y += 6;
      });

      y += 2;
    };

    const addList = (items) => {
      if (!items || items.length === 0) {
        addText("Not available");
        return;
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);

      items.forEach((item) => {
        const lines = doc.splitTextToSize(
          `- ${item}`,
          pageWidth - margin * 2
        );

        lines.forEach((line) => {
          addPageIfNeeded(8);
          doc.text(line, margin, y);
          y += 6;
        });

        y += 1;
      });

      y += 2;
    };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text("HireWise Placement Readiness Report", margin, y);
    y += 10;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);

    doc.text(
      `Candidate: ${user?.name || user?.username || user?.email || "Student"}`,
      margin,
      y
    );
    y += 6;

    doc.text(`Generated On: ${new Date().toLocaleString()}`, margin, y);
    y += 10;

    addTitle("Placement Overview");
    addText(`Placement Score: ${prediction.placement_score}%`);
    addText(`Readiness Level: ${prediction.readiness_level}`);
    addText(
      `Prediction Type: ${
        prediction.ai_used ? "AI Generated Prediction" : "Fallback Prediction"
      }`
    );

    addTitle("Score Breakdown");
    addText(`Resume Score: ${prediction.resume_score}%`);
    addText(`ATS Score: ${prediction.ats_score}%`);
    addText(`Interview Score: ${prediction.interview_score}/10`);

    if (prediction.prediction_summary) {
      addTitle("AI Prediction Summary");
      addText(prediction.prediction_summary);
    }

    addTitle("Detected Skills");
    addList(prediction.skills || []);

    addTitle("Strengths");
    addList(prediction.strengths || []);

    addTitle("Improvements");
    addList(prediction.improvements || []);

    addTitle("Suggestions");
    addList(prediction.suggestions || []);

    if (prediction.role_fit?.length > 0) {
      addTitle("Role Fit");
      addList(prediction.role_fit);
    }

    if (prediction.risk_factors?.length > 0) {
      addTitle("Risk Factors");
      addList(prediction.risk_factors);
    }

    addTitle("Disclaimer");
    addText(
      "This placement readiness report is generated by HireWise using resume analysis, ATS score, mock interview performance, and AI-based evaluation. The score represents placement preparedness, not a guaranteed job outcome."
    );

    const candidateName = (user?.name || user?.username || "Candidate")
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_]/g, "");

    doc.save(`HireWise_Placement_Report_${candidateName}.pdf`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#050510] via-[#111827] to-[#3b1208] text-white px-6 py-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl md:text-5xl font-extrabold">
              Placement Predictor
            </h1>

            <p className="text-gray-300 mt-3 max-w-3xl">
              Check your placement readiness using your latest resume score, ATS
              score, extracted skills, and mock interview performance.
            </p>
          </div>

          <button
            onClick={() => navigate("/dashboard")}
            className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 transition font-semibold"
          >
            Back to Dashboard
          </button>
        </div>

        {/* Intro Card */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 md:p-8 shadow-2xl mb-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div>
              <h2 className="text-2xl font-bold">
                Generate Placement Readiness Report
              </h2>

              <p className="text-gray-300 mt-3 max-w-3xl">
                This report uses your most recent resume analysis and mock
                interview result to calculate a placement readiness percentage
                and improvement suggestions.
              </p>

              {user && (
                <p className="text-gray-400 mt-3 text-sm">
                  Logged in as:{" "}
                  <span className="text-orange-300 font-semibold">
                    {user.name || user.username || user.email}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={fetchPlacementPrediction}
                disabled={loading}
                className="px-7 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 disabled:opacity-60 disabled:cursor-not-allowed font-semibold transition"
              >
                {loading ? "Predicting..." : "Predict Placement"}
              </button>

              <button
                onClick={downloadPlacementReport}
                disabled={!prediction}
                className="px-7 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 disabled:opacity-50 disabled:cursor-not-allowed font-semibold transition"
              >
                Download PDF
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-6 bg-red-500/20 border border-red-400/40 text-red-200 px-4 py-3 rounded-xl">
              {error}
            </div>
          )}
        </motion.div>

        {/* Prediction Result */}
        {prediction && (
          <motion.div
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8"
          >
            {/* Placement Score */}
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
              <h3 className="text-xl font-bold mb-4">Placement Score</h3>

              <div className="flex flex-col items-center justify-center py-5">
                <div
                  className={`text-6xl font-extrabold ${getScoreColor(
                    prediction.placement_score
                  )}`}
                >
                  {prediction.placement_score}%
                </div>

                <div
                  className={`mt-5 px-4 py-2 rounded-full border text-center ${getReadinessBadgeColor(
                    prediction.placement_score
                  )}`}
                >
                  {prediction.readiness_level}
                </div>

                <div
                  className={`mt-4 px-4 py-2 rounded-full border text-center text-sm ${getAIStatusBadge(
                    prediction.ai_used
                  )}`}
                >
                  {prediction.ai_used
                    ? "🤖 AI Generated Prediction"
                    : "⚙️ Fallback Prediction"}
                </div>

                <div className="w-full bg-white/20 rounded-full h-3 mt-7 overflow-hidden">
                  <div
                    className={`h-3 rounded-full ${getProgressColor(
                      prediction.placement_score
                    )}`}
                    style={{ width: `${prediction.placement_score}%` }}
                  ></div>
                </div>
              </div>
            </div>

            {/* Score Breakdown */}
            <div className="lg:col-span-2 bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
              <h3 className="text-xl font-bold mb-5">Score Breakdown</h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-black/25 rounded-2xl p-5 border border-white/10">
                  <p className="text-gray-400 text-sm">Resume Score</p>
                  <h4 className="text-3xl font-extrabold mt-2">
                    {prediction.resume_score}%
                  </h4>
                </div>

                <div className="bg-black/25 rounded-2xl p-5 border border-white/10">
                  <p className="text-gray-400 text-sm">ATS Score</p>
                  <h4 className="text-3xl font-extrabold mt-2">
                    {prediction.ats_score}%
                  </h4>
                </div>

                <div className="bg-black/25 rounded-2xl p-5 border border-white/10">
                  <p className="text-gray-400 text-sm">Interview Score</p>
                  <h4 className="text-3xl font-extrabold mt-2">
                    {prediction.interview_score}/10
                  </h4>
                </div>
              </div>

              <div className="mt-6">
                <h4 className="font-semibold mb-3">Detected Skills</h4>

                {prediction.skills?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {prediction.skills.map((skill, index) => (
                      <span
                        key={index}
                        className="px-3 py-1 rounded-full bg-orange-500/20 border border-orange-400/30 text-orange-200 text-sm"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-400">No skills detected.</p>
                )}
              </div>
            </div>

            {/* AI Prediction Summary */}
            {prediction.prediction_summary && (
              <div className="lg:col-span-3 bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
                <h3 className="text-xl font-bold mb-4 text-purple-300">
                  AI Prediction Summary
                </h3>

                <p className="text-gray-200 leading-relaxed">
                  {prediction.prediction_summary}
                </p>
              </div>
            )}

            {/* Strengths */}
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
              <h3 className="text-xl font-bold mb-4 text-green-300">
                Strengths
              </h3>

              <ul className="space-y-3">
                {prediction.strengths?.map((item, index) => (
                  <li key={index} className="text-gray-200 leading-relaxed">
                    ✅ {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Improvements */}
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
              <h3 className="text-xl font-bold mb-4 text-yellow-300">
                Improvements
              </h3>

              <ul className="space-y-3">
                {prediction.improvements?.map((item, index) => (
                  <li key={index} className="text-gray-200 leading-relaxed">
                    ⚠️ {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Suggestions */}
            <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
              <h3 className="text-xl font-bold mb-4 text-blue-300">
                Suggestions
              </h3>

              <ul className="space-y-3">
                {prediction.suggestions?.map((item, index) => (
                  <li key={index} className="text-gray-200 leading-relaxed">
                    💡 {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Role Fit */}
            {prediction.role_fit?.length > 0 && (
              <div className="lg:col-span-2 bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
                <h3 className="text-xl font-bold mb-4 text-orange-300">
                  Role Fit
                </h3>

                <ul className="space-y-3">
                  {prediction.role_fit.map((item, index) => (
                    <li key={index} className="text-gray-200 leading-relaxed">
                      🎯 {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Risk Factors */}
            {prediction.risk_factors?.length > 0 && (
              <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
                <h3 className="text-xl font-bold mb-4 text-red-300">
                  Risk Factors
                </h3>

                <ul className="space-y-3">
                  {prediction.risk_factors.map((item, index) => (
                    <li key={index} className="text-gray-200 leading-relaxed">
                      🚧 {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </motion.div>
        )}

        {/* History Section */}
        <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-5">
            <div>
              <h3 className="text-2xl font-bold">
                Placement Prediction History
              </h3>

              <p className="text-gray-400 mt-1">
                Your previous placement readiness reports will appear here.
              </p>
            </div>

            {user?.id && (
              <button
                onClick={() => fetchPlacementHistory(user.id)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 transition"
              >
                Refresh History
              </button>
            )}
          </div>

          {historyLoading ? (
            <p className="text-gray-300">Loading history...</p>
          ) : history.length === 0 ? (
            <p className="text-gray-400">
              No placement prediction history yet. Click Predict Placement to
              generate your first report.
            </p>
          ) : (
            <div className="space-y-4">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="bg-black/25 rounded-2xl p-5 border border-white/10"
                >
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-xl font-bold">
                          {item.placement_score}% - {item.readiness_level}
                        </h4>

                        {item.ai_used !== undefined && (
                          <span
                            className={`px-3 py-1 rounded-full border text-xs ${getAIStatusBadge(
                              item.ai_used
                            )}`}
                          >
                            {item.ai_used ? "🤖 AI" : "⚙️ Fallback"}
                          </span>
                        )}
                      </div>

                      <p className="text-gray-400 text-sm mt-1">
                        {formatDate(item.created_at)}
                      </p>
                    </div>

                    <div className="text-sm text-gray-300">
                      Resume: {item.resume_score}% | ATS: {item.ats_score}% |
                      Interview: {item.interview_score}/10
                    </div>
                  </div>

                  {item.prediction_summary && (
                    <div className="mt-4 bg-white/5 rounded-xl p-4 border border-white/10">
                      <p className="text-purple-300 font-semibold mb-2">
                        AI Summary
                      </p>

                      <p className="text-gray-300 text-sm leading-relaxed">
                        {item.prediction_summary}
                      </p>
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-green-300 mb-2">
                        Strengths
                      </p>

                      {item.strengths?.length > 0 ? (
                        item.strengths.slice(0, 2).map((text, index) => (
                          <p key={index} className="text-gray-300 mb-1">
                            ✅ {text}
                          </p>
                        ))
                      ) : (
                        <p className="text-gray-500">Not available</p>
                      )}
                    </div>

                    <div>
                      <p className="font-semibold text-yellow-300 mb-2">
                        Improvements
                      </p>

                      {item.improvements?.length > 0 ? (
                        item.improvements.slice(0, 2).map((text, index) => (
                          <p key={index} className="text-gray-300 mb-1">
                            ⚠️ {text}
                          </p>
                        ))
                      ) : (
                        <p className="text-gray-500">Not available</p>
                      )}
                    </div>

                    <div>
                      <p className="font-semibold text-blue-300 mb-2">
                        Suggestions
                      </p>

                      {item.suggestions?.length > 0 ? (
                        item.suggestions.slice(0, 2).map((text, index) => (
                          <p key={index} className="text-gray-300 mb-1">
                            💡 {text}
                          </p>
                        ))
                      ) : (
                        <p className="text-gray-500">Not available</p>
                      )}
                    </div>
                  </div>

                  {(item.role_fit?.length > 0 ||
                    item.risk_factors?.length > 0) && (
                    <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      {item.role_fit?.length > 0 && (
                        <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                          <p className="font-semibold text-orange-300 mb-2">
                            Role Fit
                          </p>

                          {item.role_fit.slice(0, 2).map((text, index) => (
                            <p key={index} className="text-gray-300 mb-1">
                              🎯 {text}
                            </p>
                          ))}
                        </div>
                      )}

                      {item.risk_factors?.length > 0 && (
                        <div className="bg-white/5 rounded-xl p-4 border border-white/10">
                          <p className="font-semibold text-red-300 mb-2">
                            Risk Factors
                          </p>

                          {item.risk_factors.slice(0, 2).map((text, index) => (
                            <p key={index} className="text-gray-300 mb-1">
                              🚧 {text}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default PlacementPredictor;