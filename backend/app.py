from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import pdfplumber

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "uploads")

if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

# Skills database
SKILLS_DB = [
    "Python",
    "Java",
    "C++",
    "HTML",
    "CSS",
    "JavaScript",
    "React",
    "Node.js",
    "Flask",
    "MySQL",
    "MongoDB",
    "Git",
    "GitHub",
    "AWS",
    "Linux",
    "Power BI",
    "Machine Learning",
    "Deep Learning",
    "Data Structures",
    "SQL",
    "NumPy",
    "Pandas",
    "Matplotlib"
]


@app.route("/")
def home():
    return jsonify({
        "message": "HireWise Backend Running"
    })


@app.route("/upload-resume", methods=["POST"])
def upload_resume():

    if "resume" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    file = request.files["resume"]

    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400

    try:
        file_path = os.path.join(UPLOAD_FOLDER, file.filename)
        file.save(file_path)

        text = ""

        with pdfplumber.open(file_path) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"

        # Detect skills
        detected_skills = []

        for skill in SKILLS_DB:
            if skill.lower() in text.lower():
                detected_skills.append(skill)

        return jsonify({
            "message": "Resume uploaded successfully",
            "skills": detected_skills,
            "resume_text": text[:1000]
        })

    except Exception as e:
        return jsonify({
            "error": str(e)
        }), 500


if __name__ == "__main__":
    app.run(debug=True)