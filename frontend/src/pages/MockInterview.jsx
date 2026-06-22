import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { jsPDF } from "jspdf";

const API_BASE_URL = "http://127.0.0.1:5000";

function MockInterview() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);

  const [targetRole, setTargetRole] = useState("");
  const [roundType, setRoundType] = useState("");

  const [interviewId, setInterviewId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [answers, setAnswers] = useState({});
  const [evaluations, setEvaluations] = useState({});

  const [summary, setSummary] = useState(null);
  const [finalAnswers, setFinalAnswers] = useState([]);

  const [loading, setLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const [message, setMessage] = useState("");

  const roles = [
    "AI/ML Intern",
    "Data Analyst",
    "Software Developer",
    "Web Developer",
    "Backend Developer",
    "Frontend Developer",
  ];

  const rounds = [
    "Technical Round",
    "Managerial Round",
    "HR Round",
    "Full Interview",
  ];

  const toList = (value) => {
    if (!value) return [];

    if (Array.isArray(value)) return value;

    if (typeof value === "string") {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
        return [value];
      } catch {
        return [value];
      }
    }

    return [];
  };

  const normalizeEvaluation = (data) => {
    const evaluation = data?.evaluation || data || {};

    return {
      score:
        evaluation.score ??
        data?.score ??
        evaluation.answer_score ??
        evaluation.evaluation_score ??
        0,

      feedback:
        evaluation.feedback ||
        data?.feedback ||
        "No feedback available.",

      strengths: toList(
        evaluation.strengths ||
          data?.strengths ||
          evaluation.strong_points ||
          []
      ),

      improvements: toList(
        evaluation.improvements ||
          data?.improvements ||
          evaluation.weaknesses ||
          []
      ),

      suggested_answer:
        evaluation.suggested_answer ||
        data?.suggested_answer ||
        evaluation.suggestedAnswer ||
        "No suggested answer available.",
    };
  };

  const normalizeSummary = (data) => {
    const summaryData = data?.summary || data || {};

    return {
      overall_score:
        summaryData.overall_score ||
        data?.overall_score ||
        summaryData.score ||
        0,

      final_summary:
        summaryData.final_summary ||
        data?.final_summary ||
        "Interview summary not available.",

      final_suggestions: toList(
        summaryData.final_suggestions || data?.final_suggestions || []
      ),

      strong_areas: toList(
        summaryData.strong_areas || data?.strong_areas || []
      ),

      weak_areas: toList(summaryData.weak_areas || data?.weak_areas || []),
    };
  };

  const getLoggedInUser = () => {
    const storedUser = localStorage.getItem("hirewiseUser");

    if (!storedUser) {
      return null;
    }

    try {
      const parsedUser = JSON.parse(storedUser);

      const userId = Number(
        parsedUser.id || parsedUser.user_id || parsedUser.userId
      );

      if (!userId) {
        return null;
      }

      return {
        ...parsedUser,
        id: userId,
      };
    } catch (error) {
      console.log("User parse error:", error);
      return null;
    }
  };

  useEffect(() => {
    const activeUser = getLoggedInUser();

    if (!activeUser) {
      localStorage.removeItem("user");
      localStorage.removeItem("hirewiseUser");
      navigate("/login", { replace: true });
      return;
    }

    setUser(activeUser);
  }, [navigate]);

  const resetInterviewState = () => {
    setInterviewId(null);
    setQuestions([]);
    setCurrentIndex(0);
    setAnswers({});
    setEvaluations({});
    setSummary(null);
    setFinalAnswers([]);
    setMessage("");
  };

  const generateQuestions = async () => {
    if (!targetRole || !roundType) {
      setMessage("Please select target role and interview round");
      return;
    }

    const activeUser = getLoggedInUser();

    if (!activeUser) {
      setMessage("Login session expired. Please login again.");
      localStorage.removeItem("user");
      localStorage.removeItem("hirewiseUser");
      navigate("/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      resetInterviewState();
      setUser(activeUser);

      const response = await axios.post(`${API_BASE_URL}/generate-interview`, {
        user_id: activeUser.id,
        target_role: targetRole,
        round_type: roundType,
      });

      if (response.data.success) {
        setInterviewId(response.data.interview_id);
        setQuestions(response.data.questions || []);
        setMessage("Interview questions generated successfully");
      } else {
        setMessage(response.data.message || "Unable to generate questions");
      }
    } catch (error) {
      console.log("Generate questions error:", error);

      setMessage(
        error.response?.data?.message ||
          error.response?.data?.error ||
          "Backend connection failed"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerChange = (value) => {
    setAnswers({
      ...answers,
      [currentIndex]: value,
    });
  };

  const evaluateCurrentAnswer = async () => {
    const currentQuestion = questions[currentIndex];
    const answer = answers[currentIndex];

    if (!interviewId) {
      setMessage("Interview session not found. Please generate questions again.");
      return;
    }

    if (!currentQuestion) {
      setMessage("Question not found. Please generate questions again.");
      return;
    }

    if (!answer || answer.trim() === "") {
      setMessage("Please write your answer before evaluation");
      return;
    }

    if (evaluations[currentIndex]) {
      setMessage("This answer is already evaluated");
      return;
    }

    const activeUser = getLoggedInUser();

    if (!activeUser) {
      setMessage("Login session expired. Please login again.");
      localStorage.removeItem("user");
      localStorage.removeItem("hirewiseUser");
      navigate("/login", { replace: true });
      return;
    }

    try {
      setEvaluating(true);
      setMessage("");
      setUser(activeUser);

      const response = await axios.post(`${API_BASE_URL}/evaluate-answer`, {
        interview_id: interviewId,
        user_id: activeUser.id,
        question: currentQuestion.question || currentQuestion,
        answer: answer,
        target_role: targetRole,
        round_type: currentQuestion.round || roundType,
        difficulty: currentQuestion.difficulty || "",
        focus: currentQuestion.focus || "",
      });

      console.log("EVALUATE RESPONSE:", response.data);

      if (response.data.success) {
        const evaluationData = normalizeEvaluation(response.data);

        setEvaluations((prev) => ({
          ...prev,
          [currentIndex]: evaluationData,
        }));

        setMessage("Answer evaluated and saved successfully");
      } else {
        setMessage(response.data.message || "Answer evaluation failed");
      }
    } catch (error) {
      console.log("Evaluate answer error:", error);

      setMessage(
        error.response?.data?.message ||
          error.response?.data?.error ||
          "Answer evaluation failed"
      );
    } finally {
      setEvaluating(false);
    }
  };

  const goToNextQuestion = () => {
    if (!evaluations[currentIndex]) {
      setMessage("Please evaluate this answer before moving next");
      return;
    }

    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setMessage("");
    }
  };

  const goToPreviousQuestion = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setMessage("");
    }
  };

  const finishInterview = async () => {
    if (!interviewId) {
      setMessage("Interview session not found. Please generate questions again.");
      return;
    }

    if (!evaluations[currentIndex]) {
      setMessage("Please evaluate the last answer before finishing");
      return;
    }

    const activeUser = getLoggedInUser();

    if (!activeUser) {
      setMessage("Login session expired. Please login again.");
      localStorage.removeItem("user");
      localStorage.removeItem("hirewiseUser");
      navigate("/login", { replace: true });
      return;
    }

    try {
      setFinishing(true);
      setMessage("");
      setUser(activeUser);

      const response = await axios.post(`${API_BASE_URL}/finish-interview`, {
        interview_id: interviewId,
        user_id: activeUser.id,
        target_role: targetRole,
        round_type: roundType,
      });

      if (response.data.success) {
        const summaryData = normalizeSummary(response.data);

        setSummary(summaryData);
        setFinalAnswers(response.data.answers || []);
        setMessage("Interview completed successfully");
      } else {
        setMessage(response.data.message || "Unable to finish interview");
      }
    } catch (error) {
      console.log("Finish interview error:", error);

      setMessage(
        error.response?.data?.message ||
          error.response?.data?.error ||
          "Unable to finish interview"
      );
    } finally {
      setFinishing(false);
    }
  };

  const startNewInterview = () => {
    setTargetRole("");
    setRoundType("");
    resetInterviewState();
  };

  const downloadInterviewReport = () => {
    if (!summary) {
      alert("No interview report available");
      return;
    }

    const doc = new jsPDF();

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const margin = 15;
    const usableWidth = pageWidth - margin * 2;
    let y = 18;

    const addPageIfNeeded = (space = 10) => {
      if (y + space > pageHeight - 15) {
        doc.addPage();
        y = 18;
      }
    };

    const addTitle = (text) => {
      addPageIfNeeded(15);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.setTextColor(255, 102, 0);
      doc.text(text, margin, y);
      y += 10;
      doc.setTextColor(0, 0, 0);
    };

    const addHeading = (text) => {
      addPageIfNeeded(12);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(255, 102, 0);
      doc.text(text, margin, y);
      y += 8;
      doc.setTextColor(0, 0, 0);
    };

    const addText = (text, fontSize = 10, isBold = false) => {
      if (!text) return;

      doc.setFont("helvetica", isBold ? "bold" : "normal");
      doc.setFontSize(fontSize);
      doc.setTextColor(0, 0, 0);

      const lines = doc.splitTextToSize(String(text), usableWidth);

      lines.forEach((line) => {
        addPageIfNeeded(8);
        doc.text(line, margin, y);
        y += 6;
      });

      y += 2;
    };

    const addList = (items) => {
      const listItems = toList(items);

      if (!listItems || listItems.length === 0) return;

      listItems.forEach((item) => {
        addText(`• ${item}`, 10, false);
      });
    };

    addTitle("HireWise Mock Interview Report");

    addText(
      `Candidate Name: ${
        user?.name || user?.username || user?.email || "Student"
      }`,
      11,
      true
    );
    addText(`Email: ${user?.email || "Not available"}`, 10);
    addText(`Target Role: ${targetRole}`, 10);
    addText(`Interview Round: ${roundType}`, 10);
    addText(`Generated On: ${new Date().toLocaleString()}`, 10);

    y += 3;

    addHeading("Overall Score");
    addText(`${summary.overall_score}/10`, 16, true);

    addHeading("Final Summary");
    addText(summary.final_summary, 10);

    addHeading("Strong Areas");
    addList(summary.strong_areas);

    addHeading("Weak Areas");
    addList(summary.weak_areas);

    addHeading("Final Suggestions");
    addList(summary.final_suggestions);

    addHeading("Answer Review");

    if (!finalAnswers || finalAnswers.length === 0) {
      addText("No saved answer review available.", 10);
    } else {
      finalAnswers.forEach((item, index) => {
        const question =
          item.question ||
          item.question_text ||
          item.questionText ||
          "Question not available";

        const answer =
          item.answer ||
          item.user_answer ||
          item.userAnswer ||
          "Answer not available";

        addPageIfNeeded(25);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(255, 102, 0);
        doc.text(`Question ${index + 1}`, margin, y);
        y += 8;
        doc.setTextColor(0, 0, 0);

        addText(question, 10, true);

        addText("Your Answer:", 10, true);
        addText(answer, 10);

        addText(`Score: ${item.score || 0}/10`, 10, true);

        if (item.feedback) {
          addText("Feedback:", 10, true);
          addText(item.feedback, 10);
        }

        if (item.suggested_answer) {
          addText("Suggested Answer:", 10, true);
          addText(item.suggested_answer, 10);
        }

        y += 4;
      });
    }

    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);

    const totalPages = doc.internal.getNumberOfPages();

    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.text(
        `HireWise Report | Page ${i} of ${totalPages}`,
        margin,
        pageHeight - 8
      );
    }

    const fileName = `HireWise_Mock_Interview_Report_${targetRole.replace(
      /[^a-zA-Z0-9]/g,
      "_"
    )}.pdf`;

    doc.save(fileName);
  };

  if (!user) {
    return null;
  }

  const currentQuestion = questions[currentIndex];
  const currentEvaluation = evaluations[currentIndex];

  const progress =
    questions.length > 0
      ? Math.round(((currentIndex + 1) / questions.length) * 100)
      : 0;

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
              Personalized AI Mock Interview
            </p>
          </div>

          <button
            onClick={() => navigate("/dashboard")}
            className="px-5 py-2 rounded-xl bg-white/10 border border-white/20 hover:border-orange-400 transition"
          >
            Back to Dashboard
          </button>
        </div>

        {/* Setup Section */}
        {questions.length === 0 && !summary && (
          <motion.div
            initial={{ opacity: 0, y: 35 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl mb-10"
          >
            <h2 className="text-3xl font-bold mb-3">
              Start Your Mock Interview
            </h2>

            <p className="text-gray-300 mb-7 leading-relaxed">
              Select your target role and interview round. HireWise will use
              your latest uploaded resume, detected skills, projects, and
              selected role to generate personalized interview questions.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div>
                <label className="block text-gray-300 mb-2">Target Role</label>

                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/20 text-white focus:outline-none focus:border-orange-500"
                >
                  <option value="">Select role</option>

                  {roles.map((role) => (
                    <option key={role} value={role} className="bg-gray-900">
                      {role}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-gray-300 mb-2">
                  Interview Round
                </label>

                <select
                  value={roundType}
                  onChange={(e) => setRoundType(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/20 text-white focus:outline-none focus:border-orange-500"
                >
                  <option value="">Select round</option>

                  {rounds.map((round) => (
                    <option key={round} value={round} className="bg-gray-900">
                      {round}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={generateQuestions}
              disabled={loading}
              className="px-8 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 font-semibold transition disabled:opacity-60"
            >
              {loading ? "Generating Questions..." : "Generate Questions"}
            </button>

            {message && <p className="mt-5 text-orange-300">{message}</p>}
          </motion.div>
        )}

        {/* One Question At A Time */}
        {questions.length > 0 && !summary && currentQuestion && (
          <motion.div
            initial={{ opacity: 0, y: 35 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="space-y-8"
          >
            {/* Progress Card */}
            <div className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl">
              <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-5">
                <div>
                  <h2 className="text-3xl font-bold text-orange-400">
                    {roundType}
                  </h2>

                  <p className="text-gray-300 mt-1">
                    Target Role: {targetRole}
                  </p>
                </div>

                <div className="text-left md:text-right">
                  <p className="text-xl font-bold">
                    Question {currentIndex + 1} of {questions.length}
                  </p>

                  <p className="text-gray-400 text-sm">
                    Progress: {progress}%
                  </p>
                </div>
              </div>

              <div className="w-full bg-black/40 rounded-full h-3 overflow-hidden">
                <div
                  className="h-full bg-orange-500 transition-all duration-500"
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            </div>

            {/* Question Card */}
            <div className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl">
              <div className="flex flex-wrap gap-3 mb-5">
                <span className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 text-sm">
                  {currentQuestion.round || roundType}
                </span>

                <span className="px-3 py-1 rounded-full bg-white/10 text-gray-300 text-sm">
                  {currentQuestion.difficulty}
                </span>

                <span className="px-3 py-1 rounded-full bg-white/10 text-gray-300 text-sm">
                  {currentQuestion.focus}
                </span>
              </div>

              <h3 className="text-2xl font-bold mb-6 leading-relaxed">
                {currentIndex + 1}. {currentQuestion.question}
              </h3>

              <textarea
                rows="7"
                placeholder="Type your answer here..."
                value={answers[currentIndex] || ""}
                onChange={(e) => handleAnswerChange(e.target.value)}
                disabled={!!currentEvaluation}
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/20 text-white placeholder-gray-400 focus:outline-none focus:border-orange-500 mb-5 disabled:opacity-70"
              ></textarea>

              <div className="flex flex-col md:flex-row gap-4">
                <button
                  onClick={evaluateCurrentAnswer}
                  disabled={evaluating || !!currentEvaluation}
                  className="px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 font-semibold transition disabled:opacity-60"
                >
                  {currentEvaluation
                    ? "Answer Evaluated"
                    : evaluating
                    ? "Evaluating..."
                    : "Evaluate Answer"}
                </button>

                <button
                  onClick={goToPreviousQuestion}
                  disabled={currentIndex === 0}
                  className="px-6 py-3 rounded-xl bg-white/10 border border-white/20 hover:border-orange-400 transition disabled:opacity-40"
                >
                  Previous
                </button>

                {currentIndex < questions.length - 1 ? (
                  <button
                    onClick={goToNextQuestion}
                    disabled={!currentEvaluation}
                    className="px-6 py-3 rounded-xl bg-white/10 border border-white/20 hover:border-orange-400 transition disabled:opacity-40"
                  >
                    Next Question
                  </button>
                ) : (
                  <button
                    onClick={finishInterview}
                    disabled={!currentEvaluation || finishing}
                    className="px-6 py-3 rounded-xl bg-green-600 hover:bg-green-700 font-semibold transition disabled:opacity-60"
                  >
                    {finishing ? "Finishing..." : "Finish Interview"}
                  </button>
                )}
              </div>

              {message && <p className="mt-5 text-orange-300">{message}</p>}
            </div>

            {/* Evaluation Card */}
            {currentEvaluation && (
              <motion.div
                initial={{ opacity: 0, y: 25 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="bg-white/10 border border-white/20 rounded-3xl p-7 shadow-2xl"
              >
                <h3 className="text-2xl font-bold text-orange-400 mb-4">
                  AI Feedback
                </h3>

                <p className="text-xl font-bold mb-4">
                  Score:{" "}
                  <span className="text-orange-400">
                    {currentEvaluation.score}/10
                  </span>
                </p>

                <p className="text-gray-300 mb-6 leading-relaxed">
                  {currentEvaluation.feedback}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                  <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                    <h4 className="font-bold mb-3">Strengths</h4>

                    {currentEvaluation.strengths?.length > 0 ? (
                      <ul className="space-y-2">
                        {currentEvaluation.strengths.map((point, index) => (
                          <li key={index} className="text-gray-300">
                            ✅ {point}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-gray-400">No strengths available.</p>
                    )}
                  </div>

                  <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                    <h4 className="font-bold mb-3">Improvements</h4>

                    {currentEvaluation.improvements?.length > 0 ? (
                      <ul className="space-y-2">
                        {currentEvaluation.improvements.map((point, index) => (
                          <li key={index} className="text-gray-300">
                            ⚡ {point}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-gray-400">
                        No improvements available.
                      </p>
                    )}
                  </div>
                </div>

                <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                  <h4 className="font-bold mb-3 text-orange-400">
                    Suggested Answer
                  </h4>

                  <p className="text-gray-300 leading-relaxed">
                    {currentEvaluation.suggested_answer}
                  </p>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}

        {/* Final Summary */}
        {summary && (
          <motion.div
            initial={{ opacity: 0, y: 35 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="space-y-8"
          >
            <div className="bg-white/10 border border-white/20 rounded-3xl p-8 shadow-2xl">
              <p className="text-orange-400 font-semibold mb-3 tracking-wide">
                INTERVIEW COMPLETED
              </p>

              <h2 className="text-4xl md:text-5xl font-bold mb-5">
                Your Mock Interview Report
              </h2>

              <p className="text-gray-300 text-lg mb-6">
                Role: {targetRole} | Round: {roundType}
              </p>

              <div className="bg-black/30 border border-white/10 rounded-3xl p-7 mb-7">
                <p className="text-gray-400 mb-2">Overall Score</p>

                <h3 className="text-6xl font-extrabold text-orange-400">
                  {summary.overall_score}/10
                </h3>
              </div>

              <h3 className="text-2xl font-bold text-orange-400 mb-3">
                Final Summary
              </h3>

              <p className="text-gray-300 leading-relaxed mb-7">
                {summary.final_summary}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-7">
                <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                  <h4 className="font-bold mb-3">Strong Areas</h4>

                  {summary.strong_areas?.length > 0 ? (
                    <ul className="space-y-2">
                      {summary.strong_areas.map((item, index) => (
                        <li key={index} className="text-gray-300">
                          ✅ {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-gray-400">Not available.</p>
                  )}
                </div>

                <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                  <h4 className="font-bold mb-3">Weak Areas</h4>

                  {summary.weak_areas?.length > 0 ? (
                    <ul className="space-y-2">
                      {summary.weak_areas.map((item, index) => (
                        <li key={index} className="text-gray-300">
                          ⚡ {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-gray-400">Not available.</p>
                  )}
                </div>
              </div>

              <div className="bg-black/30 border border-white/10 rounded-2xl p-5 mb-7">
                <h4 className="font-bold mb-3 text-orange-400">
                  Final Suggestions
                </h4>

                {summary.final_suggestions?.length > 0 ? (
                  <ul className="space-y-2">
                    {summary.final_suggestions.map((item, index) => (
                      <li key={index} className="text-gray-300">
                        🚀 {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-gray-400">Not available.</p>
                )}
              </div>

              <div className="flex flex-col md:flex-row gap-4">
                <button
                  onClick={downloadInterviewReport}
                  className="px-7 py-3 rounded-xl bg-green-600 hover:bg-green-700 font-semibold transition"
                >
                  Download PDF Report
                </button>

                <button
                  onClick={startNewInterview}
                  className="px-7 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 font-semibold transition"
                >
                  Start New Interview
                </button>

                <button
                  onClick={() => navigate("/dashboard")}
                  className="px-7 py-3 rounded-xl bg-white/10 border border-white/20 hover:border-orange-400 transition"
                >
                  Back to Dashboard
                </button>
              </div>
            </div>

            {/* Answer Review */}
            <div className="bg-white/10 border border-white/20 rounded-3xl p-8 shadow-2xl">
              <h3 className="text-3xl font-bold text-orange-400 mb-6">
                Answer Review
              </h3>

              <div className="space-y-6">
                {finalAnswers.map((item, index) => (
                  <div
                    key={index}
                    className="bg-black/30 border border-white/10 rounded-2xl p-6"
                  >
                    <p className="text-orange-300 font-semibold mb-2">
                      Question {index + 1}
                    </p>

                    <h4 className="text-lg font-bold mb-4">
                      {item.question || item.question_text}
                    </h4>

                    <p className="text-gray-400 mb-2">Your Answer:</p>

                    <p className="text-gray-300 mb-4 leading-relaxed">
                      {item.answer || item.user_answer}
                    </p>

                    <p className="text-gray-300 mb-3">
                      Score:{" "}
                      <span className="text-orange-400 font-bold">
                        {item.score || 0}/10
                      </span>
                    </p>

                    <p className="text-gray-300 leading-relaxed">
                      {item.feedback}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default MockInterview;
