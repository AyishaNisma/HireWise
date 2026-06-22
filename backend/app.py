import os
import re
import json
from datetime import date, datetime

from flask import Flask, request, jsonify
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename

try:
    import fitz  # PyMuPDF
except Exception:
    fitz = None

try:
    import google.generativeai as genai
except Exception:
    genai = None

try:
    from db import get_db_connection
except Exception:
    import mysql.connector

    def get_db_connection():
        return mysql.connector.connect(
            host="127.0.0.1",
            user="root",
            password="",
            database="hirewise",
            port=3306
        )

try:
    from ai_interviewer import (
        generate_interview_questions,
        evaluate_interview_answer,
        generate_final_interview_summary,
        GEMINI_API_KEY as AI_INTERVIEWER_GEMINI_KEY
    )
except Exception as import_error:
    print("ai_interviewer import failed:", import_error)
    AI_INTERVIEWER_GEMINI_KEY = ""

    def generate_interview_questions(resume_text, skills, target_role, round_type):
        return [
            {
                "round": round_type,
                "question": "Explain one project from your resume that is most relevant to this role.",
                "difficulty": "Medium",
                "focus": "Project Explanation"
            }
        ]

    def evaluate_interview_answer(question, answer, target_role, round_type):
        return {
            "score": 6,
            "feedback": "Answer evaluated using fallback because AI interviewer module was unavailable.",
            "strengths": ["The answer was attempted clearly."],
            "improvements": ["Add more specific examples and outcomes."],
            "suggested_answer": "A strong answer should use a clear situation, action, and result structure."
        }

    def generate_final_interview_summary(answer_records, target_role, round_type):
        return {
            "overall_score": 6,
            "final_summary": "Interview completed using fallback summary.",
            "final_suggestions": ["Practice structured answers with specific examples."],
            "strong_areas": ["Attempted all questions"],
            "weak_areas": ["Needs more detail"]
        }


app = Flask(__name__)
CORS(app)

UPLOAD_FOLDER = os.path.join(os.getcwd(), "uploads")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024


# ================= COMMON HELPERS =================

def serialize_value(value):
    if isinstance(value, (datetime, date)):
        return str(value)
    return value


def serialize_row(row):
    if not row:
        return row
    return {key: serialize_value(value) for key, value in row.items()}


def serialize_rows(rows):
    return [serialize_row(row) for row in rows]


def safe_int_value(value, default=0):
    try:
        if value is None:
            return default
        return int(float(value))
    except Exception:
        return default


def safe_float_value(value, default=0):
    try:
        if value is None:
            return default
        return float(value)
    except Exception:
        return default


def clamp_score(value, minimum=0, maximum=100):
    try:
        value = int(round(float(value)))
        return max(minimum, min(value, maximum))
    except Exception:
        return minimum


def parse_json_list(value):
    if value is None:
        return []

    if isinstance(value, list):
        return value

    if isinstance(value, tuple):
        return list(value)

    if isinstance(value, dict):
        return [json.dumps(value, ensure_ascii=False)]

    if isinstance(value, str):
        value = value.strip()

        if not value:
            return []

        try:
            parsed = json.loads(value)
            if isinstance(parsed, list):
                return parsed
            if isinstance(parsed, dict):
                return [json.dumps(parsed, ensure_ascii=False)]
        except Exception:
            pass

        if "," in value:
            return [item.strip() for item in value.split(",") if item.strip()]

        return [value]

    return []


def ensure_string_list(value):
    items = parse_json_list(value)
    cleaned = []

    for item in items:
        if isinstance(item, dict):
            cleaned.append(json.dumps(item, ensure_ascii=False))
        else:
            text = str(item).strip()
            if text:
                cleaned.append(text)

    return cleaned


def truncate_text(text, limit=7000):
    if not text:
        return ""

    text = str(text)

    if len(text) <= limit:
        return text

    return text[:limit] + "\n...[truncated for AI prompt]"


def get_table_columns(cursor, table_name):
    cursor.execute(f"SHOW COLUMNS FROM {table_name}")
    columns = cursor.fetchall()

    result = set()

    for column in columns:
        if isinstance(column, dict):
            result.add(column.get("Field"))
        else:
            result.add(column[0])

    return result


def insert_row(cursor, table_name, data):
    columns = get_table_columns(cursor, table_name)

    filtered = {
        key: value
        for key, value in data.items()
        if key in columns
    }

    if not filtered:
        raise ValueError(f"No matching columns found for table {table_name}")

    col_names = list(filtered.keys())
    placeholders = ", ".join(["%s"] * len(col_names))
    col_sql = ", ".join(col_names)

    sql = f"INSERT INTO {table_name} ({col_sql}) VALUES ({placeholders})"
    values = [filtered[col] for col in col_names]

    cursor.execute(sql, values)
    return cursor.lastrowid


def update_row(cursor, table_name, data, where_clause, where_values):
    columns = get_table_columns(cursor, table_name)

    filtered = {
        key: value
        for key, value in data.items()
        if key in columns
    }

    if not filtered:
        return

    set_sql = ", ".join([f"{key} = %s" for key in filtered.keys()])
    values = list(filtered.values()) + list(where_values)

    sql = f"UPDATE {table_name} SET {set_sql} WHERE {where_clause}"
    cursor.execute(sql, values)


def clean_ai_json_response(raw_text):
    if not raw_text:
        raise ValueError("Empty AI response")

    raw_text = raw_text.strip()
    raw_text = raw_text.replace("```json", "")
    raw_text = raw_text.replace("```JSON", "")
    raw_text = raw_text.replace("```", "")
    raw_text = raw_text.strip()

    match = re.search(r"\{.*\}", raw_text, re.DOTALL)

    if match:
        raw_text = match.group(0)

    raw_text = re.sub(r",\s*}", "}", raw_text)
    raw_text = re.sub(r",\s*]", "]", raw_text)

    return json.loads(raw_text)


def get_gemini_api_key():
    api_key = os.getenv("GEMINI_API_KEY", "").strip()

    if api_key:
        return api_key

    if AI_INTERVIEWER_GEMINI_KEY:
        return str(AI_INTERVIEWER_GEMINI_KEY).strip()

    return ""


def gemini_json_call(prompt, log_title="GEMINI RAW RESPONSE"):
    if genai is None:
        raise ValueError("google-generativeai package is not installed.")

    api_key = get_gemini_api_key()

    if not api_key or "PASTE" in api_key.upper():
        raise ValueError("Gemini API key is not configured.")

    genai.configure(api_key=api_key)

    model = genai.GenerativeModel("models/gemini-2.5-flash")

    try:
        response = model.generate_content(
            prompt,
            generation_config={
                "temperature": 0.2,
                "response_mime_type": "application/json"
            }
        )
    except TypeError:
        response = model.generate_content(prompt)

    if not response or not hasattr(response, "text"):
        raise ValueError("No valid response from Gemini")

    raw_text = response.text.strip()

    print(f"\n===== {log_title} =====")
    print(raw_text)
    print("=" * (len(log_title) + 12) + "\n")

    return clean_ai_json_response(raw_text)


# ================= BASIC ROUTES =================

@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "success": True,
        "message": "HireWise backend is running."
    }), 200


# ================= AUTH ROUTES =================

def verify_password(input_password, stored_password):
    if stored_password is None:
        return False

    stored_password = str(stored_password)

    try:
        if check_password_hash(stored_password, input_password):
            return True
    except Exception:
        pass

    return input_password == stored_password


def public_user(user):
    user = serialize_row(user)

    return {
        "id": user.get("id"),
        "name": user.get("name") or user.get("username") or "Student",
        "username": user.get("username") or user.get("name") or "Student",
        "email": user.get("email"),
        "phone": user.get("phone", ""),
        "created_at": user.get("created_at", "")
    }


@app.route("/register", methods=["POST"])
def register():
    conn = None
    cursor = None

    try:
        data = request.get_json() or {}

        name = data.get("name") or data.get("username")
        email = data.get("email")
        phone = data.get("phone", "")
        password = data.get("password")

        if not name or not email or not password:
            return jsonify({
                "success": False,
                "message": "Name, email, and password are required."
            }), 400

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
        existing_user = cursor.fetchone()

        if existing_user:
            return jsonify({
                "success": False,
                "message": "User already exists with this email."
            }), 409

        hashed_password = generate_password_hash(password)

        user_id = insert_row(cursor, "users", {
            "name": name,
            "username": name,
            "email": email,
            "phone": phone,
            "password": hashed_password,
            "password_hash": hashed_password
        })

        conn.commit()

        cursor.execute("SELECT * FROM users WHERE id = %s", (user_id,))
        new_user = cursor.fetchone()

        return jsonify({
            "success": True,
            "message": "Registration successful.",
            "user": public_user(new_user)
        }), 201

    except Exception as e:
        print("Register error:", e)

        return jsonify({
            "success": False,
            "message": "Registration failed.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@app.route("/login", methods=["POST"])
def login():
    conn = None
    cursor = None

    try:
        data = request.get_json() or {}

        email = data.get("email")
        password = data.get("password")

        if not email or not password:
            return jsonify({
                "success": False,
                "message": "Email and password are required."
            }), 400

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
        user = cursor.fetchone()

        if not user:
            return jsonify({
                "success": False,
                "message": "Invalid email or password."
            }), 401

        stored_password = user.get("password") or user.get("password_hash")

        if not verify_password(password, stored_password):
            return jsonify({
                "success": False,
                "message": "Invalid email or password."
            }), 401

        return jsonify({
            "success": True,
            "message": "Login successful.",
            "user": public_user(user)
        }), 200

    except Exception as e:
        print("Login error:", e)

        return jsonify({
            "success": False,
            "message": "Login failed.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


# ================= RESUME ANALYZER =================

def extract_text_from_pdf(file_path):
    if fitz is None:
        raise ValueError("PyMuPDF is not installed. Install it using: pip install PyMuPDF")

    text = ""

    with fitz.open(file_path) as pdf:
        for page in pdf:
            text += page.get_text()

    return text.strip()


def local_resume_fallback_analysis(resume_text):
    skill_keywords = [
        "Python", "C++", "Java", "JavaScript", "HTML", "CSS", "React", "Node.js",
        "Flask", "FastAPI", "SQL", "MySQL", "MongoDB", "Git", "GitHub", "AWS",
        "Linux", "Machine Learning", "AI", "Deep Learning", "TensorFlow",
        "Scikit-learn", "Pandas", "NumPy", "Matplotlib", "Power BI", "Excel",
        "Streamlit", "NLP", "DSA", "OOP", "DBMS"
    ]

    resume_lower = resume_text.lower()
    skills = []

    for skill in skill_keywords:
        if skill.lower() in resume_lower:
            skills.append(skill)

    resume_score = clamp_score(55 + len(skills) * 2, 0, 90)
    ats_score = clamp_score(50 + len(skills) * 2, 0, 88)

    return {
        "ai_used": False,
        "resume_score": resume_score,
        "ats_score": ats_score,
        "skills": skills,
        "recommended_roles": [
            "AI/ML Intern",
            "Software Development Intern",
            "Data Analyst Intern"
        ],
        "strengths": [
            "The resume contains relevant technical skills.",
            "The resume shows academic/project preparation."
        ],
        "improvements": [
            "Add measurable project outcomes.",
            "Include role-specific keywords from job descriptions.",
            "Make project descriptions more impact-oriented."
        ],
        "roadmap": [
            "Improve resume keywords.",
            "Practice mock interviews.",
            "Build and deploy one strong project."
        ],
        "summary": "Fallback resume analysis generated because Gemini AI was unavailable."
    }


def normalize_resume_ai_result(result):
    resume_score = clamp_score(
        result.get("resume_score")
        or result.get("score")
        or result.get("overall_score")
        or 0,
        0,
        100
    )

    ats_score = clamp_score(
        result.get("ats_score")
        or result.get("atsScore")
        or 0,
        0,
        100
    )

    skills = ensure_string_list(result.get("skills"))
    recommended_roles = ensure_string_list(
        result.get("recommended_roles") or result.get("roles")
    )
    strengths = ensure_string_list(result.get("strengths"))
    improvements = ensure_string_list(
        result.get("improvements") or result.get("improvement_tips")
    )
    roadmap = ensure_string_list(result.get("roadmap"))

    if not recommended_roles:
        recommended_roles = ["AI/ML Intern", "Software Development Intern"]

    if not strengths:
        strengths = ["The resume shows relevant preparation."]

    if not improvements:
        improvements = ["Add more measurable achievements and role-specific keywords."]

    if not roadmap:
        roadmap = ["Improve resume content.", "Practice interviews.", "Build stronger projects."]

    return {
        "ai_used": True,
        "resume_score": resume_score,
        "ats_score": ats_score,
        "skills": skills,
        "recommended_roles": recommended_roles,
        "strengths": strengths,
        "improvements": improvements,
        "roadmap": roadmap,
        "summary": result.get("summary") or "AI resume analysis completed."
    }


def analyze_resume_with_ai(resume_text):
    prompt = f"""
You are HireWise AI Resume Analyzer.

Analyze the resume text and return a professional placement-focused resume analysis.

Rules:
- Use only the resume text provided.
- Extract skills from the resume.
- Give a resume_score from 0 to 100.
- Give an ats_score from 0 to 100.
- Recommend suitable roles.
- Give strengths, improvements, and roadmap.
- Return only valid JSON.
- Do not use markdown.
- Do not include code fences.

Resume Text:
{truncate_text(resume_text, 10000)}

Return JSON only in this exact format:
{{
  "resume_score": 0,
  "ats_score": 0,
  "skills": ["Skill 1", "Skill 2"],
  "recommended_roles": ["Role 1", "Role 2"],
  "strengths": ["Strength 1", "Strength 2"],
  "improvements": ["Improvement 1", "Improvement 2"],
  "roadmap": ["Step 1", "Step 2"],
  "summary": "Short resume summary"
}}
"""

    try:
        result = gemini_json_call(prompt, "GEMINI RESUME RAW RESPONSE")
        return normalize_resume_ai_result(result)

    except Exception as e:
        print("Gemini resume analysis failed. Using fallback.")
        print("Reason:", e)
        return local_resume_fallback_analysis(resume_text)


@app.route("/upload-resume", methods=["POST"])
@app.route("/resume-upload", methods=["POST"])
def upload_resume():
    conn = None
    cursor = None

    try:
        user_id = (
            request.form.get("user_id")
            or request.form.get("userId")
            or request.form.get("id")
        )

        file = (
            request.files.get("resume")
            or request.files.get("file")
            or request.files.get("pdf")
        )

        if not user_id:
            return jsonify({
                "success": False,
                "message": "User ID is required."
            }), 400

        if not file:
            return jsonify({
                "success": False,
                "message": "Resume file is required."
            }), 400

        filename = secure_filename(file.filename or "resume.pdf")
        file_path = os.path.join(app.config["UPLOAD_FOLDER"], filename)
        file.save(file_path)

        resume_text = extract_text_from_pdf(file_path)

        if not resume_text:
            return jsonify({
                "success": False,
                "message": "Could not extract text from the resume."
            }), 400

        analysis = analyze_resume_with_ai(resume_text)

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        resume_id = insert_row(cursor, "resume_history", {
            "user_id": user_id,
            "file_name": filename,
            "resume_text": resume_text,
            "score": analysis["resume_score"],
            "resume_score": analysis["resume_score"],
            "overall_score": analysis["resume_score"],
            "ats_score": analysis["ats_score"],
            "skills": json.dumps(analysis["skills"], ensure_ascii=False),
            "recommended_roles": json.dumps(analysis["recommended_roles"], ensure_ascii=False),
            "roles": json.dumps(analysis["recommended_roles"], ensure_ascii=False),
            "strengths": json.dumps(analysis["strengths"], ensure_ascii=False),
            "improvements": json.dumps(analysis["improvements"], ensure_ascii=False),
            "improvement_tips": json.dumps(analysis["improvements"], ensure_ascii=False),
            "roadmap": json.dumps(analysis["roadmap"], ensure_ascii=False),
            "summary": analysis["summary"],
            "ai_used": 1 if analysis.get("ai_used") else 0
        })

        conn.commit()

        return jsonify({
            "success": True,
            "message": "Resume analyzed successfully.",
            "resume_id": resume_id,
            "resume_text": resume_text,
            "analysis": analysis,
            "score": analysis["resume_score"],
            "resume_score": analysis["resume_score"],
            "ats_score": analysis["ats_score"],
            "skills": analysis["skills"],
            "recommended_roles": analysis["recommended_roles"],
            "strengths": analysis["strengths"],
            "improvements": analysis["improvements"],
            "roadmap": analysis["roadmap"],
            "ai_used": analysis.get("ai_used", False)
        }), 200

    except Exception as e:
        print("Resume upload error:", e)

        return jsonify({
            "success": False,
            "message": "Resume analysis failed.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@app.route("/resume-history/<int:user_id>", methods=["GET"])
def resume_history(user_id):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT *
            FROM resume_history
            WHERE user_id = %s
            ORDER BY created_at DESC, id DESC
        """, (user_id,))

        history = cursor.fetchall()

        return jsonify({
            "success": True,
            "history": serialize_rows(history)
        }), 200

    except Exception as e:
        print("Resume history error:", e)

        return jsonify({
            "success": False,
            "message": "Failed to fetch resume history.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


# ================= MOCK INTERVIEW =================

def get_latest_resume_for_user(cursor, user_id):
    cursor.execute("""
        SELECT *
        FROM resume_history
        WHERE user_id = %s
        ORDER BY created_at DESC, id DESC
        LIMIT 1
    """, (user_id,))

    return cursor.fetchone()


def normalize_question(question):
    if isinstance(question, dict):
        return question.get("question") or question.get("text") or json.dumps(question)
    return str(question)


@app.route("/generate-interview", methods=["POST"])
@app.route("/generate-interview-questions", methods=["POST"])
def generate_interview():
    conn = None
    cursor = None

    try:
        data = request.get_json() or {}

        user_id = data.get("user_id") or data.get("userId")
        target_role = data.get("target_role") or data.get("targetRole") or "AI/ML Intern"
        round_type = data.get("round_type") or data.get("roundType") or "Technical Round"

        if not user_id:
            return jsonify({
                "success": False,
                "message": "User ID is required."
            }), 400

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        resume = get_latest_resume_for_user(cursor, user_id)

        if not resume:
            return jsonify({
                "success": False,
                "message": "Please analyze your resume before starting a mock interview."
            }), 404

        resume_text = resume.get("resume_text", "")
        skills = parse_json_list(resume.get("skills"))

        questions = generate_interview_questions(
            resume_text=resume_text,
            skills=skills,
            target_role=target_role,
            round_type=round_type
        )

        interview_id = insert_row(cursor, "interview_history", {
            "user_id": user_id,
            "target_role": target_role,
            "round_type": round_type,
            "questions": json.dumps(questions, ensure_ascii=False),
            "overall_score": None,
            "final_summary": None,
            "final_suggestions": None
        })

        conn.commit()

        return jsonify({
            "success": True,
            "message": "Interview questions generated successfully.",
            "interview_id": interview_id,
            "questions": questions
        }), 200

    except Exception as e:
        print("Generate interview error:", e)

        return jsonify({
            "success": False,
            "message": "Failed to generate interview questions.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@app.route("/evaluate-answer", methods=["POST"])
def evaluate_answer():
    conn = None
    cursor = None

    try:
        data = request.get_json() or {}

        interview_id = data.get("interview_id") or data.get("interviewId")
        question = data.get("question") or data.get("question_text") or data.get("questionText")
        answer = data.get("answer") or data.get("user_answer") or data.get("userAnswer")
        target_role = data.get("target_role") or data.get("targetRole")
        round_type = data.get("round_type") or data.get("roundType")

        question = normalize_question(question)

        if not interview_id:
            return jsonify({
                "success": False,
                "message": "Interview ID is required."
            }), 400

        if not question or not answer:
            return jsonify({
                "success": False,
                "message": "Question and answer are required."
            }), 400

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT * FROM interview_history WHERE id = %s", (interview_id,))
        interview = cursor.fetchone()

        if interview:
            target_role = target_role or interview.get("target_role") or "AI/ML Intern"
            round_type = round_type or interview.get("round_type") or "Technical Round"

        target_role = target_role or "AI/ML Intern"
        round_type = round_type or "Technical Round"

        evaluation = evaluate_interview_answer(
            question=question,
            answer=answer,
            target_role=target_role,
            round_type=round_type
        )

        score = safe_float_value(evaluation.get("score"), 0)

        answer_id = insert_row(cursor, "interview_answers", {
            "interview_id": interview_id,
            "question": question,
            "question_text": question,
            "answer": answer,
            "user_answer": answer,
            "score": score,
            "feedback": evaluation.get("feedback"),
            "strengths": json.dumps(evaluation.get("strengths", []), ensure_ascii=False),
            "improvements": json.dumps(evaluation.get("improvements", []), ensure_ascii=False),
            "suggested_answer": evaluation.get("suggested_answer")
        })

        conn.commit()

        return jsonify({
            "success": True,
            "message": "Answer evaluated successfully.",
            "answer_id": answer_id,
            "score": score,
            "feedback": evaluation.get("feedback"),
            "strengths": evaluation.get("strengths", []),
            "improvements": evaluation.get("improvements", []),
            "suggested_answer": evaluation.get("suggested_answer")
        }), 200

    except Exception as e:
        print("Evaluate answer error:", e)

        return jsonify({
            "success": False,
            "message": "Failed to evaluate answer.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


def build_interview_answer_records(answer_rows):
    records = []

    for row in answer_rows:
        question = (
            row.get("question")
            or row.get("question_text")
            or row.get("questionText")
            or ""
        )

        answer = (
            row.get("answer")
            or row.get("user_answer")
            or row.get("userAnswer")
            or ""
        )

        records.append({
            "question": question,
            "answer": answer,
            "score": row.get("score"),
            "feedback": row.get("feedback"),
            "suggested_answer": row.get("suggested_answer")
        })

    return records


@app.route("/finish-interview", methods=["POST"])
def finish_interview():
    conn = None
    cursor = None

    try:
        data = request.get_json() or {}
        interview_id = data.get("interview_id") or data.get("interviewId")

        if not interview_id:
            return jsonify({
                "success": False,
                "message": "Interview ID is required."
            }), 400

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT * FROM interview_history WHERE id = %s", (interview_id,))
        interview = cursor.fetchone()

        if not interview:
            return jsonify({
                "success": False,
                "message": "Interview not found."
            }), 404

        cursor.execute("""
            SELECT *
            FROM interview_answers
            WHERE interview_id = %s
            ORDER BY id ASC
        """, (interview_id,))

        answer_rows = cursor.fetchall()
        answer_records = build_interview_answer_records(answer_rows)

        if not answer_records:
            return jsonify({
                "success": False,
                "message": "No answers found for this interview."
            }), 400

        summary = generate_final_interview_summary(
            answer_records=answer_records,
            target_role=interview.get("target_role") or "AI/ML Intern",
            round_type=interview.get("round_type") or "Technical Round"
        )

        overall_score = safe_float_value(summary.get("overall_score"), 0)

        update_row(cursor, "interview_history", {
            "overall_score": overall_score,
            "final_summary": summary.get("final_summary"),
            "final_suggestions": json.dumps(summary.get("final_suggestions", []), ensure_ascii=False),
            "strong_areas": json.dumps(summary.get("strong_areas", []), ensure_ascii=False),
            "weak_areas": json.dumps(summary.get("weak_areas", []), ensure_ascii=False)
        }, "id = %s", [interview_id])

        conn.commit()

        return jsonify({
            "success": True,
            "message": "Interview completed successfully.",
            "overall_score": overall_score,
            "final_summary": summary.get("final_summary"),
            "final_suggestions": summary.get("final_suggestions", []),
            "strong_areas": summary.get("strong_areas", []),
            "weak_areas": summary.get("weak_areas", [])
        }), 200

    except Exception as e:
        print("Finish interview error:", e)

        return jsonify({
            "success": False,
            "message": "Failed to finish interview.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@app.route("/interview-history/<int:user_id>", methods=["GET"])
def interview_history(user_id):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT *
            FROM interview_history
            WHERE user_id = %s
            ORDER BY created_at DESC, id DESC
        """, (user_id,))

        history = cursor.fetchall()

        return jsonify({
            "success": True,
            "history": serialize_rows(history)
        }), 200

    except Exception as e:
        print("Interview history error:", e)

        return jsonify({
            "success": False,
            "message": "Failed to fetch interview history.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@app.route("/interview-details/<int:interview_id>", methods=["GET"])
def interview_details(interview_id):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT * FROM interview_history WHERE id = %s", (interview_id,))
        interview = cursor.fetchone()

        if not interview:
            return jsonify({
                "success": False,
                "message": "Interview not found."
            }), 404

        cursor.execute("""
            SELECT *
            FROM interview_answers
            WHERE interview_id = %s
            ORDER BY id ASC
        """, (interview_id,))

        answers = cursor.fetchall()

        return jsonify({
            "success": True,
            "interview": serialize_row(interview),
            "answers": serialize_rows(answers)
        }), 200

    except Exception as e:
        print("Interview details error:", e)

        return jsonify({
            "success": False,
            "message": "Failed to fetch interview details.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


# ================= AI-BASED PLACEMENT PREDICTOR =================

def get_readiness_level(score):
    score = safe_int_value(score, 0)

    if score >= 85:
        return "Excellent - Placement Ready"
    elif score >= 70:
        return "Good - Almost Ready"
    elif score >= 55:
        return "Average - Needs Improvement"
    else:
        return "Needs Improvement - Not Ready Yet"


def normalize_ai_prediction(ai_result, fallback_score):
    placement_score = clamp_score(
        ai_result.get("placement_score", fallback_score),
        0,
        100
    )

    readiness_level = (
        ai_result.get("readiness_level")
        or get_readiness_level(placement_score)
    )

    prediction_summary = (
        ai_result.get("prediction_summary")
        or ai_result.get("summary")
        or "AI placement readiness analysis completed."
    )

    strengths = ensure_string_list(ai_result.get("strengths"))
    improvements = ensure_string_list(ai_result.get("improvements"))
    suggestions = ensure_string_list(ai_result.get("suggestions"))
    role_fit = ensure_string_list(ai_result.get("role_fit"))
    risk_factors = ensure_string_list(ai_result.get("risk_factors"))

    if not strengths:
        strengths = ["The candidate shows relevant preparation for placement readiness."]

    if not improvements:
        improvements = [
            "The candidate should continue improving resume quality, interview structure, and role-specific preparation."
        ]

    if not suggestions:
        suggestions = [
            "Continue practicing mock interviews and update the resume based on target job descriptions."
        ]

    if not role_fit:
        role_fit = [
            "Suitable roles can be identified based on resume skills, project experience, and interview performance."
        ]

    if not risk_factors:
        risk_factors = [
            "No major risk factors identified, but continuous improvement is recommended."
        ]

    return {
        "ai_used": True,
        "placement_score": placement_score,
        "readiness_level": readiness_level,
        "prediction_summary": prediction_summary,
        "strengths": strengths,
        "improvements": improvements,
        "suggestions": suggestions,
        "role_fit": role_fit,
        "risk_factors": risk_factors
    }


def fallback_placement_prediction(resume_score, ats_score, interview_score, skills):
    interview_score_percent = safe_float_value(interview_score, 0) * 10
    skill_score = min(len(skills) * 10, 100)

    placement_score = round(
        (resume_score * 0.35)
        + (ats_score * 0.25)
        + (interview_score_percent * 0.30)
        + (skill_score * 0.10)
    )

    placement_score = clamp_score(placement_score, 0, 100)

    strengths = []
    improvements = []
    suggestions = []
    risk_factors = []

    if resume_score >= 75:
        strengths.append("Your resume score is strong and shows good profile quality.")
    else:
        improvements.append(
            "Improve your resume by adding stronger project descriptions, measurable outcomes, and role-specific keywords."
        )

    if ats_score >= 75:
        strengths.append("Your ATS score is good, which means your resume has relevant keywords.")
    else:
        improvements.append(
            "Your ATS score can be improved by adding more role-specific keywords from job descriptions."
        )

    if interview_score >= 7:
        strengths.append("Your mock interview performance is good.")
    elif interview_score > 0:
        improvements.append(
            "Your interview performance needs stronger structure, examples, and confidence."
        )
        suggestions.append("Practice answers using the STAR method: Situation, Task, Action, Result.")
    else:
        improvements.append("Mock interview score is not available yet.")
        suggestions.append("Complete at least one mock interview to improve placement prediction accuracy.")

    if len(skills) >= 8:
        strengths.append("You have a good number of technical skills listed.")
    else:
        improvements.append(
            "Your skills section can be strengthened with more role-relevant tools and technologies."
        )

    if not suggestions:
        suggestions.append("Continue practicing mock interviews and keep updating your resume regularly.")

    risk_factors.append(
        "This fallback result is rule-based because Gemini AI was unavailable or quota was exceeded."
    )

    return {
        "ai_used": False,
        "placement_score": placement_score,
        "readiness_level": get_readiness_level(placement_score),
        "prediction_summary": (
            "This placement readiness result was generated using the fallback scoring method because Gemini AI was unavailable. "
            "When Gemini quota is available, the system will generate a deeper AI-based prediction using resume and interview data."
        ),
        "strengths": strengths,
        "improvements": improvements,
        "suggestions": suggestions,
        "role_fit": [
            "Role fit analysis will be more personalized when Gemini AI is available."
        ],
        "risk_factors": risk_factors
    }


def create_ai_placement_prediction(candidate_data, fallback_score):
    prompt = f"""
You are HireWise AI Placement Predictor.

Analyze the candidate's latest resume analysis and latest mock interview performance.

Important:
- Do NOT simply average the scores.
- Use resume text, extracted skills, projects, ATS score, resume score, recommended roles, interview answers, interview feedback, and final interview summary.
- Predict placement readiness as a realistic readiness score from 0 to 100.
- This score means placement preparedness, not guaranteed job probability.
- Identify strengths, weaknesses, risk factors, and role fit.
- Suggestions must be personalized and practical.
- Be honest if interview performance is weak, resume is weak, or skill gaps exist.
- Return only valid JSON.
- Do not use markdown.
- Do not include code fences.

Candidate Data:
{json.dumps(candidate_data, indent=2, ensure_ascii=False)}

Return JSON only in this exact format:
{{
  "placement_score": 0,
  "readiness_level": "Excellent - Placement Ready / Good - Almost Ready / Average - Needs Improvement / Needs Improvement - Not Ready Yet",
  "prediction_summary": "Detailed AI summary of the candidate's placement readiness.",
  "strengths": ["Strength 1", "Strength 2"],
  "improvements": ["Improvement 1", "Improvement 2"],
  "suggestions": ["Suggestion 1", "Suggestion 2"],
  "role_fit": ["Role fit insight 1", "Role fit insight 2"],
  "risk_factors": ["Risk factor 1", "Risk factor 2"]
}}
"""

    ai_result = gemini_json_call(prompt, "GEMINI PLACEMENT RAW RESPONSE")
    return normalize_ai_prediction(ai_result, fallback_score)


def save_placement_history_record(
    cursor,
    user_id,
    placement_score,
    readiness_level,
    resume_score,
    ats_score,
    interview_score,
    prediction
):
    data = {
        "user_id": user_id,
        "placement_score": placement_score,
        "readiness_level": readiness_level,
        "resume_score": resume_score,
        "ats_score": ats_score,
        "interview_score": interview_score,
        "strengths": json.dumps(prediction.get("strengths", []), ensure_ascii=False),
        "improvements": json.dumps(prediction.get("improvements", []), ensure_ascii=False),
        "suggestions": json.dumps(prediction.get("suggestions", []), ensure_ascii=False),
        "prediction_summary": prediction.get("prediction_summary", ""),
        "role_fit": json.dumps(prediction.get("role_fit", []), ensure_ascii=False),
        "risk_factors": json.dumps(prediction.get("risk_factors", []), ensure_ascii=False),
        "ai_used": 1 if prediction.get("ai_used") else 0
    }

    return insert_row(cursor, "placement_history", data)


@app.route("/placement-predict/<int:user_id>", methods=["GET"])
def placement_predict(user_id):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT *
            FROM resume_history
            WHERE user_id = %s
            ORDER BY created_at DESC, id DESC
            LIMIT 1
        """, (user_id,))
        resume = cursor.fetchone()

        if not resume:
            return jsonify({
                "success": False,
                "message": "Please analyze your resume first before checking placement readiness."
            }), 404

        cursor.execute("""
            SELECT *
            FROM interview_history
            WHERE user_id = %s
            ORDER BY created_at DESC, id DESC
            LIMIT 1
        """, (user_id,))
        interview = cursor.fetchone()

        answer_rows = []

        if interview:
            try:
                cursor.execute("""
                    SELECT *
                    FROM interview_answers
                    WHERE interview_id = %s
                    ORDER BY id ASC
                """, (interview.get("id"),))
                answer_rows = cursor.fetchall()
            except Exception as answer_error:
                print("Could not fetch interview answers:", answer_error)
                answer_rows = []

        resume_score = safe_int_value(
            resume.get("resume_score")
            or resume.get("score")
            or resume.get("overall_score"),
            0
        )

        ats_score = safe_int_value(
            resume.get("ats_score")
            or resume.get("atsScore"),
            0
        )

        interview_score = 0

        if interview:
            interview_score = safe_float_value(interview.get("overall_score"), 0)

        skills = parse_json_list(resume.get("skills"))

        recommended_roles = parse_json_list(
            resume.get("recommended_roles")
            or resume.get("roles")
        )

        resume_strengths = parse_json_list(resume.get("strengths"))

        resume_improvements = parse_json_list(
            resume.get("improvements")
            or resume.get("improvement_tips")
        )

        answer_records = build_interview_answer_records(answer_rows)

        fallback_score = round(
            (resume_score * 0.35)
            + (ats_score * 0.25)
            + ((interview_score * 10) * 0.30)
            + (min(len(skills) * 10, 100) * 0.10)
        )

        fallback_score = clamp_score(fallback_score, 0, 100)

        candidate_data = {
            "user_id": user_id,
            "latest_resume_analysis": {
                "file_name": resume.get("file_name"),
                "resume_score": resume_score,
                "ats_score": ats_score,
                "skills": skills,
                "recommended_roles": recommended_roles,
                "resume_strengths": resume_strengths,
                "resume_improvements": resume_improvements,
                "resume_text": truncate_text(resume.get("resume_text"), 7000),
                "created_at": str(resume.get("created_at"))
            },
            "latest_mock_interview": {
                "available": True if interview else False,
                "target_role": interview.get("target_role") if interview else None,
                "round_type": interview.get("round_type") if interview else None,
                "overall_score": interview_score,
                "final_summary": interview.get("final_summary") if interview else None,
                "final_suggestions": parse_json_list(interview.get("final_suggestions")) if interview else [],
                "answers": answer_records[:20],
                "created_at": str(interview.get("created_at")) if interview else None
            }
        }

        try:
            prediction = create_ai_placement_prediction(
                candidate_data=candidate_data,
                fallback_score=fallback_score
            )

        except Exception as ai_error:
            print("Gemini AI placement prediction failed. Using fallback.")
            print("Reason:", ai_error)

            prediction = fallback_placement_prediction(
                resume_score=resume_score,
                ats_score=ats_score,
                interview_score=interview_score,
                skills=skills
            )

        placement_score = prediction["placement_score"]
        readiness_level = prediction["readiness_level"]

        save_placement_history_record(
            cursor=cursor,
            user_id=user_id,
            placement_score=placement_score,
            readiness_level=readiness_level,
            resume_score=resume_score,
            ats_score=ats_score,
            interview_score=interview_score,
            prediction=prediction
        )

        conn.commit()

        return jsonify({
            "success": True,
            "ai_used": prediction.get("ai_used", False),
            "placement_score": placement_score,
            "readiness_level": readiness_level,
            "resume_score": resume_score,
            "ats_score": ats_score,
            "interview_score": interview_score,
            "skills": skills,
            "prediction_summary": prediction.get("prediction_summary"),
            "strengths": prediction.get("strengths", []),
            "improvements": prediction.get("improvements", []),
            "suggestions": prediction.get("suggestions", []),
            "role_fit": prediction.get("role_fit", []),
            "risk_factors": prediction.get("risk_factors", [])
        }), 200

    except Exception as e:
        print("Placement prediction error:", e)

        return jsonify({
            "success": False,
            "message": "Placement prediction failed.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()


@app.route("/placement-history/<int:user_id>", methods=["GET"])
def placement_history(user_id):
    conn = None
    cursor = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT *
            FROM placement_history
            WHERE user_id = %s
            ORDER BY created_at DESC, id DESC
        """, (user_id,))

        history = cursor.fetchall()

        for item in history:
            item["strengths"] = parse_json_list(item.get("strengths"))
            item["improvements"] = parse_json_list(item.get("improvements"))
            item["suggestions"] = parse_json_list(item.get("suggestions"))

            if "role_fit" in item:
                item["role_fit"] = parse_json_list(item.get("role_fit"))

            if "risk_factors" in item:
                item["risk_factors"] = parse_json_list(item.get("risk_factors"))

            if "ai_used" in item:
                item["ai_used"] = bool(item.get("ai_used"))

            if "created_at" in item:
                item["created_at"] = str(item.get("created_at"))

        return jsonify({
            "success": True,
            "history": serialize_rows(history)
        }), 200

    except Exception as e:
        print("Placement history error:", e)

        return jsonify({
            "success": False,
            "message": "Failed to fetch placement history.",
            "error": str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()

        if conn:
            conn.close()


# ================= RUN APP =================

if __name__ == "__main__":
    app.run(debug=True, port=5000)