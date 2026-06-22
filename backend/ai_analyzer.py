import os
import json
import re
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

model = genai.GenerativeModel("models/gemini-2.5-flash")


def analyze_resume(resume_text):

    prompt = f"""
You are an expert ATS Resume Analyzer.

Analyze the following resume carefully.

Resume:
{resume_text}

Return ONLY valid JSON.

Format:

{{
  "score": 0,
  "ats_score": 0,
  "skills": [],
  "recommended_roles": [],
  "career_roadmap": [],
  "strengths": [],
  "improvements": []
}}

Rules:

- Resume score must be between 0 and 100.
- ATS score must be between 0 and 100.
- ATS scores above 95 should be extremely rare.
- Most resumes should score between 60 and 90.
- Extract technical and professional skills.
- Recommend top 5 suitable job roles based on the resume.
- Generate a career roadmap with exactly 5 stages.
- Roadmap should start from the candidate's current level and progress logically.
- Give exactly 3 strengths.
- Give exactly 3 improvements.
- Return ONLY JSON.

Example:

{{
  "score": 82,
  "ats_score": 78,
  "skills": ["Python","Machine Learning","SQL"],
  "recommended_roles": [
    "AI Engineer",
    "Machine Learning Engineer",
    "Data Scientist",
    "Python Developer",
    "Backend Developer"
  ],
  "career_roadmap": [
    "Student",
    "AI/ML Intern",
    "Junior AI Engineer",
    "AI Engineer",
    "Senior AI Engineer"
  ],
  "strengths": [
    "Strong Python skills",
    "Good project experience",
    "Relevant AI knowledge"
  ],
  "improvements": [
    "Add measurable achievements",
    "Improve ATS keywords",
    "Include certifications"
  ]
}}
"""

    try:

        response = model.generate_content(prompt)

        raw_text = response.text.strip()

        print("\n===== GEMINI RESPONSE =====\n")
        print(raw_text)
        print("\n===========================\n")

        # Remove markdown wrapping
        raw_text = re.sub(r"```json", "", raw_text)
        raw_text = re.sub(r"```", "", raw_text)

        ai_result = json.loads(raw_text)

        return {
            "score": ai_result.get("score", 75),
            "ats_score": ai_result.get("ats_score", 70),
            "skills": ai_result.get("skills", []),
            "recommended_roles": ai_result.get(
                "recommended_roles", []
            ),
            "career_roadmap": ai_result.get(
                "career_roadmap", []
            ),
            "strengths": ai_result.get(
                "strengths", []
            ),
            "improvements": ai_result.get(
                "improvements", []
            ),
        }

    except Exception as e:

        print("AI Error:", e)

        return {
            "score": 75,
            "ats_score": 70,
            "skills": [],
            "recommended_roles": [],
            "career_roadmap": [
                "Student",
                "Intern",
                "Junior Professional",
                "Professional",
                "Senior Professional"
            ],
            "strengths": [
                "AI analysis unavailable"
            ],
            "improvements": [
                "Please verify Gemini API configuration"
            ],
        }