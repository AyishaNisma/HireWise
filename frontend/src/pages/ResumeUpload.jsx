import { useState } from "react";
import axios from "axios";

function ResumeUpload() {
  const [file, setFile] = useState(null);
  const [resumeText, setResumeText] = useState("");
  const [skills, setSkills] = useState([]);

  const handleUpload = async () => {
    if (!file) {
      alert("Please select a PDF");
      return;
    }

    const formData = new FormData();
    formData.append("resume", file);

    try {
      const response = await axios.post(
        "http://127.0.0.1:5000/upload-resume",
        formData
      );

      setResumeText(response.data.resume_text);
      setSkills(response.data.skills);

    } catch (error) {
      console.error(error);
      alert("Upload failed");
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center p-8">

      <h1 className="text-4xl font-bold mb-6 text-blue-700">
        HireWise Resume Analyzer
      </h1>

      <div className="bg-white shadow-lg rounded-xl p-6 w-full max-w-3xl">

        <input
          type="file"
          accept=".pdf"
          onChange={(e) => setFile(e.target.files[0])}
          className="mb-4"
        />

        <button
          onClick={handleUpload}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg"
        >
          Upload Resume
        </button>

        {skills.length > 0 && (
          <div className="mt-6">
            <h2 className="text-2xl font-semibold mb-3">
              Detected Skills
            </h2>

            <div className="flex flex-wrap gap-2">
              {skills.map((skill, index) => (
                <span
                  key={index}
                  className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {resumeText && (
          <div className="mt-8">
            <h2 className="text-2xl font-semibold mb-3">
              Extracted Resume Text
            </h2>

            <div className="bg-gray-50 p-4 rounded-lg border max-h-96 overflow-auto">
              <p className="whitespace-pre-wrap">
                {resumeText}
              </p>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

export default ResumeUpload;