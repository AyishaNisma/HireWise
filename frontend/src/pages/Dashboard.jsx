import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";

function Dashboard() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");

  const [resumeHistory, setResumeHistory] = useState([]);
  const [interviewHistory, setInterviewHistory] = useState([]);

  const [resumeLoading, setResumeLoading] = useState(false);
  const [interviewLoading, setInterviewLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [selectedInterview, setSelectedInterview] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("hirewiseUser");

    if (!storedUser) {
      navigate("/login");
    } else {
      setUser(JSON.parse(storedUser));
    }
  }, [navigate]);

  useEffect(() => {
    if (showProfile && activeTab === "resume" && user) {
      fetchResumeHistory();
    }

    if (showProfile && activeTab === "interviews" && user) {
      fetchInterviewHistory();
    }
  }, [showProfile, activeTab, user]);

  const toList = (value) => {
    if (!value) return [];

    if (Array.isArray(value)) return value;

    if (typeof value === "string") {
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [value];
      } catch {
        return [value];
      }
    }

    return [];
  };

  const fetchResumeHistory = async () => {
    try {
      setResumeLoading(true);

      const response = await axios.get(
        `http://127.0.0.1:5000/resume-history/${user.id}`
      );

      if (response.data.success) {
        setResumeHistory(response.data.history || []);
      }
    } catch (error) {
      console.log(error);
      setResumeHistory([]);
    } finally {
      setResumeLoading(false);
    }
  };

  const fetchInterviewHistory = async () => {
    try {
      setInterviewLoading(true);
      setSelectedInterview(null);

      const response = await axios.get(
        `http://127.0.0.1:5000/interview-history/${user.id}`
      );

      if (response.data.success) {
        setInterviewHistory(response.data.history || []);
      }
    } catch (error) {
      console.log(error);
      setInterviewHistory([]);
    } finally {
      setInterviewLoading(false);
    }
  };

  const fetchInterviewDetails = async (interviewId) => {
    try {
      setDetailsLoading(true);
      setSelectedInterview(null);

      const response = await axios.get(
        `http://127.0.0.1:5000/interview-details/${interviewId}`
      );

      if (response.data.success) {
        setSelectedInterview({
          interview: response.data.interview || {},
          answers: response.data.answers || [],
        });
      }
    } catch (error) {
      console.log(error);
      alert("Unable to load interview details");
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("hirewiseUser");
    navigate("/login");
  };

  if (!user) {
    return null;
  }

  const initials = user.name
    ?.split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const features = [
    {
      title: "Resume Analyzer",
      description:
        "Upload your resume and get AI-powered ATS score, skills, roles, strengths, and improvement tips.",
      icon: "📄",
      button: "Analyze Resume",
      action: () => navigate("/upload-resume"),
    },
    {
      title: "Mock Interview",
      description:
        "Practice personalized technical, managerial, and HR interview questions generated from your resume and target role.",
      icon: "🎤",
      button: "Start Interview",
      action: () => navigate("/mock-interview"),
    },
    {
  title: "Placement Predictor",
  description:
    "Predict placement readiness based on skills, resume score, projects, and interview performance.",
  icon: "📊",
  button: "Check Readiness",
  action: () => navigate("/placement-predictor"),
},
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-black via-gray-950 to-orange-950 text-white px-6 py-8 relative overflow-x-hidden">
      {/* Navbar */}
      <div className="max-w-7xl mx-auto flex justify-between items-center mb-12">
        <div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight">
            Hire<span className="text-orange-400">Wise</span>
          </h1>

          <p className="text-gray-300 mt-3 text-lg md:text-xl">
            Hey{" "}
            <span className="text-orange-400 font-bold">{user.name}</span>,
            welcome to HireWise.
          </p>
        </div>

        <button
          onClick={() => {
            setShowProfile(true);
            setActiveTab("profile");
          }}
          className="flex items-center gap-3 bg-white/10 border border-white/20 hover:border-orange-400 px-4 py-2 rounded-2xl transition"
        >
          <div className="w-10 h-10 rounded-full bg-orange-500 flex items-center justify-center font-bold">
            {initials}
          </div>

          <div className="hidden md:block text-left">
            <p className="text-sm font-semibold">{user.name}</p>
            <p className="text-xs text-gray-400">View Profile</p>
          </div>
        </button>
      </div>

      {/* Creative Hero Section */}
      <motion.div
        initial={{ opacity: 0, y: 35 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7 }}
        className="max-w-7xl mx-auto mb-14"
      >
        <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 md:p-10 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-72 h-72 bg-orange-500/20 rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 left-0 w-60 h-60 bg-red-500/10 rounded-full blur-3xl"></div>

          <div className="relative z-10">
            <p className="text-orange-400 font-semibold mb-3 tracking-wide">
              AI CAREER COMMAND CENTER
            </p>

            <h2 className="text-4xl md:text-6xl font-bold leading-tight mb-6">
              Build your path from{" "}
              <span className="text-orange-400">resume</span> to{" "}
              <span className="text-orange-400">placement</span>.
            </h2>

            <p className="text-gray-300 text-base md:text-lg max-w-4xl leading-relaxed mb-8">
              HireWise brings your placement preparation into one smart
              workspace. It helps you analyze your resume, discover skill gaps,
              understand suitable career roles, prepare for interviews, and
              track your readiness with AI-powered insights.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
              <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                <p className="text-3xl mb-2">🔍</p>
                <h3 className="font-bold">Analyze</h3>
                <p className="text-sm text-gray-400">Find resume gaps</p>
              </div>

              <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                <p className="text-3xl mb-2">⚡</p>
                <h3 className="font-bold">Improve</h3>
                <p className="text-sm text-gray-400">Boost ATS score</p>
              </div>

              <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                <p className="text-3xl mb-2">🎯</p>
                <h3 className="font-bold">Prepare</h3>
                <p className="text-sm text-gray-400">Practice interviews</p>
              </div>

              <div className="bg-black/30 border border-white/10 rounded-2xl p-5">
                <p className="text-3xl mb-2">🚀</p>
                <h3 className="font-bold">Get Ready</h3>
                <p className="text-sm text-gray-400">Track placement fit</p>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Feature Cards */}
      <div className="max-w-7xl mx-auto mb-12">
        <h2 className="text-3xl font-bold mb-8 text-center">
          What would you like to do today?
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 35 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: index * 0.15 }}
              className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-7 shadow-2xl hover:scale-105 transition duration-300"
            >
              <div className="text-5xl mb-5">{feature.icon}</div>

              <h3 className="text-2xl font-bold mb-3">{feature.title}</h3>

              <p className="text-gray-300 mb-6 leading-relaxed">
                {feature.description}
              </p>

              <button
                onClick={feature.action}
                className="w-full py-3 rounded-xl bg-orange-500 hover:bg-orange-600 font-semibold transition"
              >
                {feature.button}
              </button>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Why HireWise */}
      <motion.div
        initial={{ opacity: 0, y: 35 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7 }}
        className="max-w-7xl mx-auto bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-8 shadow-2xl"
      >
        <h2 className="text-3xl font-bold mb-5 text-orange-400">
          Why HireWise?
        </h2>

        <p className="text-gray-300 text-lg leading-relaxed">
          HireWise is designed to guide students through every important step of
          their placement journey. From analyzing resumes and identifying
          missing skills to suggesting suitable career roles and preparing for
          interviews, it helps you understand where you stand and what you
          should improve next. The goal is to make placement preparation smarter,
          clearer, and more personalized using AI.
        </p>
      </motion.div>

      {/* Profile Side Panel */}
      <AnimatePresence>
        {showProfile && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProfile(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
            />

            <motion.div
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ type: "spring", stiffness: 120, damping: 18 }}
              className="fixed top-0 right-0 h-full w-full sm:w-[460px] bg-gray-950 border-l border-white/20 z-50 p-7 shadow-2xl overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-8">
                <h2 className="text-2xl font-bold">
                  My <span className="text-orange-400">Profile</span>
                </h2>

                <button
                  onClick={() => setShowProfile(false)}
                  className="text-gray-400 hover:text-white text-2xl"
                >
                  ×
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-8">
                <button
                  onClick={() => {
                    setActiveTab("profile");
                    setSelectedInterview(null);
                  }}
                  className={`py-3 rounded-xl font-semibold transition text-sm ${
                    activeTab === "profile"
                      ? "bg-orange-500 text-white"
                      : "bg-white/10 text-gray-300 hover:bg-white/20"
                  }`}
                >
                  Profile
                </button>

                <button
                  onClick={() => {
                    setActiveTab("resume");
                    setSelectedInterview(null);
                  }}
                  className={`py-3 rounded-xl font-semibold transition text-sm ${
                    activeTab === "resume"
                      ? "bg-orange-500 text-white"
                      : "bg-white/10 text-gray-300 hover:bg-white/20"
                  }`}
                >
                  Resume
                </button>

                <button
                  onClick={() => {
                    setActiveTab("interviews");
                    setSelectedInterview(null);
                  }}
                  className={`py-3 rounded-xl font-semibold transition text-sm ${
                    activeTab === "interviews"
                      ? "bg-orange-500 text-white"
                      : "bg-white/10 text-gray-300 hover:bg-white/20"
                  }`}
                >
                  Interviews
                </button>
              </div>

              {/* Profile Tab */}
              {activeTab === "profile" && (
                <div>
                  <div className="flex flex-col items-center mb-8">
                    <div className="w-24 h-24 rounded-full bg-orange-500 flex items-center justify-center text-3xl font-bold mb-4">
                      {initials}
                    </div>

                    <h3 className="text-2xl font-bold">{user.name}</h3>
                    <p className="text-gray-400">{user.email}</p>
                  </div>

                  <div className="space-y-5">
                    <div className="bg-white/10 border border-white/10 rounded-2xl p-5">
                      <p className="text-sm text-gray-400 mb-1">Full Name</p>
                      <p className="font-semibold">{user.name}</p>
                    </div>

                    <div className="bg-white/10 border border-white/10 rounded-2xl p-5">
                      <p className="text-sm text-gray-400 mb-1">Email</p>
                      <p className="font-semibold break-all">{user.email}</p>
                    </div>

                    <div className="bg-white/10 border border-white/10 rounded-2xl p-5">
                      <p className="text-sm text-gray-400 mb-1">
                        Account Created
                      </p>
                      <p className="font-semibold">{user.created_at}</p>
                    </div>
                  </div>

                  <button
                    onClick={handleLogout}
                    className="w-full mt-8 py-3 rounded-xl bg-red-500 hover:bg-red-600 font-semibold transition"
                  >
                    Logout
                  </button>
                </div>
              )}

              {/* Resume History Tab */}
              {activeTab === "resume" && (
                <div>
                  <h3 className="text-xl font-bold mb-5 text-orange-400">
                    Resume Analysis History
                  </h3>

                  {resumeLoading ? (
                    <div className="bg-white/10 border border-white/10 rounded-2xl p-6 text-center">
                      <p className="text-gray-300">Loading resume history...</p>
                    </div>
                  ) : resumeHistory.length === 0 ? (
                    <div className="bg-white/10 border border-white/10 rounded-2xl p-6 text-center">
                      <p className="text-4xl mb-4">🕒</p>
                      <h4 className="text-lg font-bold mb-2">
                        No resume history yet
                      </h4>
                      <p className="text-gray-400 text-sm">
                        Upload and analyze a resume to see your reports here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {resumeHistory.map((item) => {
                        const skills = toList(item.skills);

                        return (
                          <div
                            key={item.id}
                            className="bg-white/10 border border-white/10 rounded-2xl p-5"
                          >
                            <p className="font-semibold mb-2">
                              {item.file_name}
                            </p>

                            <div className="flex flex-wrap gap-3 mb-3">
                              <span className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 text-sm">
                                Resume: {item.resume_score}%
                              </span>

                              <span className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 text-sm">
                                ATS: {item.ats_score}%
                              </span>
                            </div>

                            {skills.length > 0 && (
                              <div className="flex flex-wrap gap-2 mb-3">
                                {skills.slice(0, 5).map((skill, index) => (
                                  <span
                                    key={index}
                                    className="text-xs px-2 py-1 rounded-full bg-white/10 text-gray-300"
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            )}

                            <p className="text-xs text-gray-500">
                              {item.created_at}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Interview History Tab */}
              {activeTab === "interviews" && (
                <div>
                  {!selectedInterview && (
                    <h3 className="text-xl font-bold mb-5 text-orange-400">
                      Mock Interview History
                    </h3>
                  )}

                  {interviewLoading || detailsLoading ? (
                    <div className="bg-white/10 border border-white/10 rounded-2xl p-6 text-center">
                      <p className="text-gray-300">Loading interviews...</p>
                    </div>
                  ) : selectedInterview ? (
                    <div>
                      <button
                        onClick={() => setSelectedInterview(null)}
                        className="mb-5 px-4 py-2 rounded-xl bg-white/10 border border-white/20 hover:border-orange-400 transition"
                      >
                        ← Back to Interviews
                      </button>

                      <div className="bg-white/10 border border-white/10 rounded-2xl p-5 mb-5">
                        <p className="text-orange-400 font-semibold mb-2">
                          Interview Report
                        </p>

                        <h3 className="text-2xl font-bold mb-2">
                          {selectedInterview.interview.target_role}
                        </h3>

                        <div className="flex flex-wrap gap-2 mb-4">
                          <span className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 text-sm">
                            {selectedInterview.interview.round_type}
                          </span>

                          <span className="px-3 py-1 rounded-full bg-white/10 text-gray-300 text-sm">
                            Score:{" "}
                            {selectedInterview.interview.overall_score ??
                              "Not finished"}
                            /10
                          </span>
                        </div>

                        {selectedInterview.interview.final_summary && (
                          <p className="text-gray-300 text-sm leading-relaxed mb-4">
                            {selectedInterview.interview.final_summary}
                          </p>
                        )}

                        {toList(
                          selectedInterview.interview.final_suggestions
                        ).length > 0 && (
                          <div>
                            <p className="font-semibold mb-2 text-orange-300">
                              Suggestions
                            </p>

                            <ul className="space-y-2">
                              {toList(
                                selectedInterview.interview.final_suggestions
                              ).map((suggestion, index) => (
                                <li
                                  key={index}
                                  className="text-gray-300 text-sm"
                                >
                                  🚀 {suggestion}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <p className="text-xs text-gray-500 mt-4">
                          {selectedInterview.interview.created_at}
                        </p>
                      </div>

                      <h4 className="text-lg font-bold text-orange-400 mb-4">
                        Answer Review
                      </h4>

                      {selectedInterview.answers.length === 0 ? (
                        <div className="bg-white/10 border border-white/10 rounded-2xl p-5 text-center">
                          <p className="text-gray-400 text-sm">
                            No saved answers found for this interview.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {selectedInterview.answers.map((answer, index) => {
                            const question =
                              answer.question ||
                              answer.question_text ||
                              answer.questionText ||
                              "Question not available";

                            const userAnswer =
                              answer.answer ||
                              answer.user_answer ||
                              answer.userAnswer ||
                              "Answer not available";

                            return (
                              <div
                                key={answer.id || index}
                                className="bg-white/10 border border-white/10 rounded-2xl p-5"
                              >
                                <p className="text-orange-300 font-semibold mb-2">
                                  Question {index + 1}
                                </p>

                                <p className="font-semibold mb-3 leading-relaxed">
                                  {question}
                                </p>

                                <p className="text-xs text-gray-500 mb-1">
                                  Your Answer
                                </p>

                                <p className="text-gray-300 text-sm leading-relaxed mb-3">
                                  {userAnswer}
                                </p>

                                <div className="flex flex-wrap gap-2 mb-3">
                                  <span className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 text-sm">
                                    Score: {answer.score}/10
                                  </span>
                                </div>

                                {answer.feedback && (
                                  <p className="text-gray-300 text-sm leading-relaxed">
                                    {answer.feedback}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : interviewHistory.length === 0 ? (
                    <div className="bg-white/10 border border-white/10 rounded-2xl p-6 text-center">
                      <p className="text-4xl mb-4">🎤</p>
                      <h4 className="text-lg font-bold mb-2">
                        No interview history yet
                      </h4>
                      <p className="text-gray-400 text-sm">
                        Complete a mock interview to see your interview reports
                        here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {interviewHistory.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white/10 border border-white/10 rounded-2xl p-5"
                        >
                          <div className="flex justify-between items-start gap-3 mb-3">
                            <div>
                              <p className="font-semibold">
                                {item.target_role}
                              </p>

                              <p className="text-sm text-gray-400">
                                {item.round_type}
                              </p>
                            </div>

                            <span className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 text-sm whitespace-nowrap">
                              {item.overall_score !== null &&
                              item.overall_score !== undefined
                                ? `${item.overall_score}/10`
                                : "Pending"}
                            </span>
                          </div>

                          {item.final_summary ? (
                            <p className="text-gray-300 text-sm leading-relaxed mb-4 line-clamp-3">
                              {item.final_summary}
                            </p>
                          ) : (
                            <p className="text-gray-500 text-sm mb-4">
                              Interview started but final summary is not
                              available yet.
                            </p>
                          )}

                          <div className="flex justify-between items-center gap-3">
                            <p className="text-xs text-gray-500">
                              {item.created_at}
                            </p>

                            <button
                              onClick={() => fetchInterviewDetails(item.id)}
                              className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-sm font-semibold transition"
                            >
                              View Details
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Dashboard;