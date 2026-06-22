import os
import google.generativeai as genai
import json
import re
from dotenv import load_dotenv

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

model = genai.GenerativeModel("models/gemini-2.5-flash")

# ================= JSON HELPERS =================

def clean_json_response(raw_text):
    if not raw_text:
        raise ValueError("Empty Gemini response")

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


def gemini_json_call(prompt):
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

    print("\n===== GEMINI RAW RESPONSE =====")
    print(raw_text)
    print("================================\n")

    return clean_json_response(raw_text)


def ensure_list(value):
    if isinstance(value, list):
        return value

    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            if isinstance(parsed, list):
                return parsed
        except:
            pass
        return [value]

    return []


def safe_score(value, default=0):
    try:
        value = float(value)

        if value < 0:
            return 0

        if value > 10:
            return 10

        return int(round(value))
    except:
        return default


def get_question_count(round_type):
    if round_type == "Technical Round":
        return 8

    if round_type == "Managerial Round":
        return 5

    if round_type == "HR Round":
        return 5

    if round_type == "Full Interview":
        return 18

    return 8


def normalize_text(value):
    if value is None:
        return ""

    if isinstance(value, list):
        return " ".join(str(item) for item in value)

    if isinstance(value, dict):
        return json.dumps(value)

    return str(value)


def parse_skills(skills):
    if not skills:
        return []

    if isinstance(skills, list):
        return [str(skill).strip() for skill in skills if str(skill).strip()]

    if isinstance(skills, str):
        try:
            parsed = json.loads(skills)
            if isinstance(parsed, list):
                return [str(skill).strip() for skill in parsed if str(skill).strip()]
        except:
            pass

        return [
            skill.strip()
            for skill in re.split(r",|\n|\|", skills)
            if skill.strip()
        ]

    return []


def contains_any(text, keywords):
    text = text.lower()
    return any(keyword.lower() in text for keyword in keywords)


def question_obj(round_name, question, difficulty, focus):
    return {
        "round": round_name,
        "question": question,
        "difficulty": difficulty,
        "focus": focus
    }


def ensure_question_count(questions, count):
    if len(questions) >= count:
        return questions[:count]

    default_pool = [
        question_obj(
            "HR Round",
            "Tell me about yourself.",
            "Easy",
            "Introduction"
        ),
        question_obj(
            "HR Round",
            "Why are you interested in this role?",
            "Easy",
            "Role Interest"
        ),
        question_obj(
            "Technical Round",
            "Explain one project from your resume that you are most confident about.",
            "Medium",
            "Project Explanation"
        ),
        question_obj(
            "Managerial Round",
            "Tell me about a time you worked in a team and handled responsibilities.",
            "Medium",
            "Teamwork"
        )
    ]

    index = 0
    while len(questions) < count:
        questions.append(default_pool[index % len(default_pool)])
        index += 1

    return questions


# ================= LOCAL FALLBACK QUESTION GENERATOR =================

def local_fallback_questions(resume_text, skills, target_role, round_type):
    resume_text = normalize_text(resume_text)
    resume_lower = resume_text.lower()
    skill_list = parse_skills(skills)

    top_skills = skill_list[:4]
    skill_phrase = ", ".join(top_skills) if top_skills else "your technical skills"

    technical_questions = [
        question_obj(
            "Technical Round",
            f"Explain one project from your resume that is most relevant to the {target_role} role.",
            "Medium",
            "Project Explanation"
        ),
        question_obj(
            "Technical Round",
            f"How have you used {skill_phrase} in your academic or project work?",
            "Medium",
            "Skills Application"
        ),
        question_obj(
            "Technical Round",
            "Explain how you handled data preprocessing, cleaning, or transformation in one of your projects.",
            "Medium",
            "Data Preprocessing"
        ),
        question_obj(
            "Technical Round",
            "How would you choose a suitable machine learning model for a prediction problem?",
            "Medium",
            "Model Selection"
        ),
        question_obj(
            "Technical Round",
            "How would you evaluate the performance of a machine learning or data-driven system?",
            "Medium",
            "Model Evaluation"
        ),
        question_obj(
            "Technical Round",
            "When would you choose MySQL over MongoDB, and when would you choose MongoDB over MySQL?",
            "Medium",
            "Databases"
        ),
        question_obj(
            "Technical Round",
            "How would you deploy an AI or web-based project so that users can access it online?",
            "Hard",
            "Deployment"
        ),
        question_obj(
            "Technical Round",
            "Explain a technical challenge you faced in one of your projects and how you solved it.",
            "Medium",
            "Problem Solving"
        )
    ]

    managerial_questions = []

    if contains_any(resume_lower, ["180dc", "180 degrees", "student consultant", "consulting"]):
        managerial_questions.append(
            question_obj(
                "Managerial Round",
                "As a former Student Consultant, describe a time when you had to manage client expectations or conflicting priorities in a project.",
                "Medium",
                "Stakeholder Management"
            )
        )

    if contains_any(resume_lower, ["uvce vachana", "vachana", "president", "club"]):
        managerial_questions.append(
            question_obj(
                "Managerial Round",
                "As a club leader or president, describe a significant challenge you faced while motivating or managing your team.",
                "Medium",
                "Leadership"
            )
        )

    managerial_questions.extend([
        question_obj(
            "Managerial Round",
            "Tell me about a time you worked in a team and handled responsibilities.",
            "Medium",
            "Teamwork"
        ),
        question_obj(
            "Managerial Round",
            "How do you manage deadlines when working on multiple tasks or projects?",
            "Medium",
            "Time Management"
        ),
        question_obj(
            "Managerial Round",
            "How would you handle a conflict or disagreement within a team?",
            "Medium",
            "Conflict Handling"
        ),
        question_obj(
            "Managerial Round",
            "How do you make decisions when you do not have complete information?",
            "Hard",
            "Decision Making"
        )
    ])

    hr_questions = [
        question_obj(
            "HR Round",
            "Tell me about yourself.",
            "Easy",
            "Introduction"
        ),
        question_obj(
            "HR Round",
            f"Why are you interested in the {target_role} role?",
            "Easy",
            "Role Interest"
        ),
        question_obj(
            "HR Round",
            "What are your strengths and weaknesses?",
            "Easy",
            "Self Awareness"
        ),
        question_obj(
            "HR Round",
            "Where do you see yourself in the next few years?",
            "Easy",
            "Career Goals"
        ),
        question_obj(
            "HR Round",
            "Why should we select you for this role?",
            "Medium",
            "Confidence and Fit"
        )
    ]

    if round_type == "Technical Round":
        return ensure_question_count(technical_questions, 8)

    if round_type == "Managerial Round":
        return ensure_question_count(managerial_questions, 5)

    if round_type == "HR Round":
        return ensure_question_count(hr_questions, 5)

    if round_type == "Full Interview":
        return (
            ensure_question_count(technical_questions, 8)
            + ensure_question_count(managerial_questions, 5)
            + ensure_question_count(hr_questions, 5)
        )

    return ensure_question_count(technical_questions, 8)


# ================= QUESTION TYPE DETECTION =================

def is_consulting_question(question_lower):
    return contains_any(
        question_lower,
        [
            "180dc",
            "180 degrees",
            "student consultant",
            "consultant",
            "client",
            "stakeholder",
            "conflicting priorities",
            "expectations",
            "consulting"
        ]
    )


def is_club_leadership_question(question_lower):
    return contains_any(
        question_lower,
        [
            "uvce vachana",
            "vachana",
            "club president",
            "as president",
            "club leader"
        ]
    )


def is_leadership_question(question_lower):
    return contains_any(
        question_lower,
        [
            "leader",
            "leadership",
            "team",
            "motivating",
            "motivate",
            "challenge",
            "conflict",
            "responsibility",
            "managed",
            "managing",
            "coordination",
            "decision",
            "deadline",
            "communication"
        ]
    )


def is_technical_question(question_lower):
    return contains_any(
        question_lower,
        [
            "python",
            "sql",
            "machine learning",
            "model",
            "database",
            "algorithm",
            "deploy",
            "cloud",
            "aws",
            "preprocessing",
            "mysql",
            "mongodb",
            "tensorflow",
            "neural",
            "data structure",
            "api",
            "flask",
            "react",
            "pandas",
            "numpy"
        ]
    )


# ================= LOCAL FALLBACK ANSWER EVALUATOR =================

def local_fallback_evaluation(question, answer, target_role, round_type):
    answer_lower = answer.lower()
    question_lower = question.lower()
    word_count = len(answer.split())

    consulting_question = is_consulting_question(question_lower)
    club_question = is_club_leadership_question(question_lower)
    leadership_question = is_leadership_question(question_lower)
    technical_question = is_technical_question(question_lower)

    score = 2

    if word_count >= 25:
        score += 2

    if word_count >= 60:
        score += 2

    if word_count >= 100:
        score += 1

    important_keywords = [
        "project", "python", "sql", "mysql", "mongodb", "machine learning",
        "ai", "data", "analysis", "model", "database", "flask", "react",
        "team", "leadership", "problem", "solution", "experience",
        "responsibility", "communication", "deadline", "challenge",
        "organized", "managed", "motivated", "coordination", "members",
        "event", "planning", "ownership", "decision", "improved",
        "client", "stakeholder", "priority", "expectation"
    ]

    keyword_hits = sum(1 for word in important_keywords if word in answer_lower)

    if keyword_hits >= 2:
        score += 1

    if keyword_hits >= 5:
        score += 1

    structure_words = [
        "first", "then", "for example", "because", "overall",
        "during", "through", "therefore", "also", "to handle this",
        "in the end", "as a result", "finally", "this helped",
        "i learned"
    ]

    structure_hits = sum(1 for word in structure_words if word in answer_lower)

    if structure_hits >= 2:
        score += 1

    role_words = target_role.lower().replace("/", " ").split()
    role_hits = sum(1 for word in role_words if word in answer_lower)

    if technical_question and role_hits >= 1:
        score += 1

    weak_phrases = [
        "i don't know", "not sure", "no idea", "nothing", "i have no"
    ]

    if any(phrase in answer_lower for phrase in weak_phrases):
        score = min(score, 3)

    if word_count < 15:
        score = min(score, 4)

    score = max(1, min(score, 10))

    strengths = []
    improvements = []

    if word_count >= 60:
        strengths.append("The answer is detailed and gives enough context.")
    else:
        improvements.append("Add more explanation instead of keeping the answer too short.")

    if consulting_question:
        if contains_any(answer_lower, ["client", "stakeholder", "expectation", "priority", "timeline"]):
            strengths.append("The answer addresses stakeholder expectations and priority management.")
        else:
            improvements.append("Mention how you understood stakeholder expectations and prioritized tasks.")

        if contains_any(answer_lower, ["communication", "update", "discussion", "aligned", "clarified"]):
            strengths.append("The answer highlights communication and alignment.")
        else:
            improvements.append("Add how you communicated progress or clarified expectations.")

        if contains_any(answer_lower, ["result", "outcome", "delivered", "successful", "timeline"]):
            strengths.append("The answer includes a clear outcome.")
        else:
            improvements.append("End with the final outcome or impact of your actions.")

        feedback = (
            "Your answer is good because it explains responsibility, communication, and project coordination. "
            "To make it stronger, include the exact stakeholder expectation, how you prioritized the work, and the final result."
        )

    elif club_question:
        if contains_any(answer_lower, ["team", "members", "communication", "responsibility", "motivated", "leadership", "president"]):
            strengths.append("The answer clearly highlights leadership and team management experience.")
        else:
            improvements.append("Add more details about how you handled the team and motivated members.")

        if contains_any(answer_lower, ["challenge", "deadline", "inactive", "conflict", "pressure", "coordination", "academics", "exams"]):
            strengths.append("The answer explains a realistic challenge and how you handled it.")
        else:
            improvements.append("Mention one specific challenge more clearly.")

        if contains_any(answer_lower, ["learned", "improved", "result", "successfully", "end", "able to"]):
            strengths.append("The answer includes learning or outcome, which makes it stronger.")
        else:
            improvements.append("End with the result or learning from the experience.")

        feedback = (
            "Your answer is strong because it explains a real leadership challenge, shows how you handled team responsibilities, "
            "and highlights communication, ownership, and motivation. To improve further, add a more measurable result or impact."
        )

    elif leadership_question:
        if contains_any(answer_lower, ["team", "members", "communication", "responsibility", "managed", "coordination"]):
            strengths.append("The answer shows teamwork and responsibility.")
        else:
            improvements.append("Add more details about your role in the team.")

        if contains_any(answer_lower, ["challenge", "conflict", "deadline", "priority", "decision"]):
            strengths.append("The answer explains a practical challenge.")
        else:
            improvements.append("Mention the actual challenge more specifically.")

        if contains_any(answer_lower, ["result", "outcome", "learned", "improved", "completed"]):
            strengths.append("The answer includes an outcome or learning.")
        else:
            improvements.append("Conclude with the result or learning from the situation.")

        feedback = (
            "Your answer is clear and shows leadership or teamwork ability. "
            "To improve it, use a stronger Situation-Action-Result structure and include the final outcome."
        )

    elif technical_question:
        if keyword_hits >= 3:
            strengths.append("The answer includes relevant technical or project-related keywords.")
        else:
            improvements.append("Include more technical tools, concepts, or project examples.")

        if role_hits >= 1:
            strengths.append("The answer connects well to the target role.")
        else:
            improvements.append(f"Connect the answer more clearly to the {target_role} role.")

        if "example" in answer_lower or "project" in answer_lower:
            strengths.append("The answer uses project-based explanation.")
        else:
            improvements.append("Add a real project example to make the answer stronger.")

        feedback = (
            "Your answer is understandable and covers the technical question to some extent. "
            "To improve it, add specific tools, implementation details, challenges faced, and project outcomes."
        )

    else:
        if structure_hits >= 2:
            strengths.append("The answer is structured and easy to follow.")
        else:
            improvements.append("Use a clearer structure such as Situation, Action, and Result.")

        if role_hits >= 1:
            strengths.append("The answer connects to the target role.")
        else:
            improvements.append(f"Connect the answer more clearly to the {target_role} role when relevant.")

        feedback = (
            "Your answer is clear and covers the question well. "
            "To improve it further, make it more specific, structured, and supported with examples or outcomes."
        )

    if not strengths:
        strengths.append("The answer was submitted clearly.")

    if not improvements:
        improvements.append("Add measurable outcomes or specific impact to make the answer stronger.")

    suggested_answer = generate_local_suggested_answer(
        question=question,
        target_role=target_role,
        round_type=round_type
    )

    return {
        "score": score,
        "feedback": feedback,
        "strengths": strengths[:3],
        "improvements": improvements[:3],
        "suggested_answer": suggested_answer
    }


# ================= LOCAL FALLBACK SUGGESTED ANSWERS =================

def generate_local_suggested_answer(question, target_role, round_type):
    q = question.lower()

    if "tell me about yourself" in q:
        return (
            f"I am a motivated student with a strong interest in technology, problem-solving, and the {target_role} role. "
            f"I have worked on academic and personal projects where I applied programming, databases, data handling, and application development concepts. "
            f"Through these projects, I learned how to understand requirements, build practical solutions, test them, and improve them based on feedback. "
            f"Apart from technical learning, I have also developed teamwork, communication, and leadership skills through college activities. "
            f"I am eager to gain industry exposure, learn from real-world projects, and contribute meaningfully to the team."
        )

    if "why are you interested" in q:
        return (
            f"I am interested in the {target_role} role because it matches my interest in learning, problem-solving, and applying technical concepts to real-world work. "
            f"This role would allow me to strengthen my practical skills, work with real data or applications, and understand how industry-level solutions are built. "
            f"I am also eager to learn from experienced professionals and contribute with sincerity, curiosity, and consistency."
        )

    if "strength" in q and "weakness" in q:
        return (
            "One of my strengths is that I am a quick learner and I try to understand a problem clearly before solving it. "
            "I am also responsible and comfortable working in a team. "
            "One weakness I am working on is that sometimes I spend extra time perfecting small details. "
            "I am improving this by setting priorities, managing time better, and focusing first on completing the main functionality before refining the smaller parts."
        )

    if "where do you see yourself" in q or "next few years" in q:
        return (
            "In the next few years, I see myself growing into a skilled technology professional with strong hands-on experience in real-world projects. "
            "My immediate goal is to gain industry exposure through internships and improve my skills in development, data handling, problem-solving, and deployment. "
            "In the long term, I want to contribute to impactful solutions, take ownership of my work, and continuously improve both my technical and professional skills."
        )

    if "why should we select you" in q or "why should we hire you" in q:
        return (
            f"You should select me for this role because I am eager to learn, consistent, and genuinely interested in the {target_role} field. "
            f"I have hands-on project experience where I applied programming, databases, and problem-solving skills. "
            f"I may still be learning, but I am ready to take responsibility, understand requirements, and improve through feedback. "
            f"Along with technical skills, I also bring teamwork, communication, and leadership experience, which will help me contribute effectively."
        )

    if is_consulting_question(q):
        return (
            "As a student consultant, one challenge I faced was balancing client expectations with the time required for proper research and analysis. "
            "The client expected quick and practical recommendations, while the team needed to ensure that the solution was realistic and well-supported. "
            "To handle this, we clarified the client’s main expectations, broke the project into smaller deliverables, and prioritized tasks based on urgency and impact. "
            "We also maintained regular communication through progress updates so that expectations stayed aligned. "
            "Within the team, responsibilities were divided based on each member’s strengths, and short check-ins helped us track progress. "
            "As a result, we were able to deliver a structured and practical solution within the timeline. "
            "This taught me the importance of communication, prioritization, stakeholder management, and teamwork."
        )

    if is_club_leadership_question(q):
        return (
            "As a club leader, one significant challenge I faced was maintaining team motivation and consistency during event planning. "
            "Since members had academics, exams, and personal commitments, it was difficult to ensure equal participation and timely completion of tasks. "
            "To handle this, I divided responsibilities based on each member’s strengths and created smaller teams for content, marketing, technical support, and event coordination. "
            "I also followed up regularly, encouraged inactive members personally, and appreciated small contributions to keep the team motivated. "
            "As a result, the work became more organized and the team was able to complete responsibilities more smoothly. "
            "This experience taught me that leadership is about communication, empathy, ownership, and helping people work together toward a common goal."
        )

    if "conflict" in q or "disagreement" in q:
        return (
            "If there is a conflict or disagreement within a team, I would first try to understand both sides calmly instead of reacting immediately. "
            "I believe most conflicts happen because of communication gaps or unclear expectations. "
            "So I would encourage an open discussion, identify the actual issue, and help the team focus on the common goal. "
            "If needed, I would suggest a practical compromise that keeps the work moving forward. "
            "This approach helps maintain a positive team environment and ensures the task is completed smoothly."
        )

    if "deadline" in q or "multiple tasks" in q or "time management" in q:
        return (
            "When I have multiple tasks or deadlines, I first list all the tasks and identify which ones are urgent and important. "
            "Then I break larger tasks into smaller steps and set realistic timelines for each part. "
            "I try to complete the main functionality or most important work first, and then improve the smaller details later. "
            "I also communicate early if there is any delay or dependency. "
            "This helps me stay organized, reduce pressure, and complete work on time."
        )

    if "decision" in q or "complete information" in q:
        return (
            "When I need to make a decision without complete information, I first gather the most important facts available. "
            "Then I identify the possible options, risks, and impact of each choice. "
            "If time permits, I discuss with team members or mentors to get different perspectives. "
            "After that, I choose the option that is practical, low-risk, and aligned with the main goal. "
            "I also stay open to adjusting the decision if new information becomes available."
        )

    if "worked in a team" in q or "team" in q:
        return (
            "In one team experience, I learned the importance of communication and clear responsibility division. "
            "When working on a project or event, I made sure the task was divided based on each person’s strengths, and we maintained regular updates to track progress. "
            "If any member faced difficulty, we discussed it together and adjusted the workload when needed. "
            "This helped us avoid confusion and complete the work more smoothly. "
            "The experience taught me that teamwork is about coordination, trust, communication, and supporting each other toward a common goal."
        )

    if "mysql" in q or "mongodb" in q:
        return (
            "MySQL is suitable when the data is structured and relationships are important, such as users, authentication details, orders, scores, and reports. "
            "MongoDB is better when the data is flexible or unstructured, such as chat history, user queries, AI responses, and JSON-like documents. "
            "In an AI project, I would use MySQL for structured records and MongoDB for flexible AI-generated or text-based data."
        )

    if "deploy" in q or "cloud" in q or "aws" in q:
        return (
            "To deploy an AI project, I would first save the trained model and preprocessing steps, then expose them through a Flask or FastAPI backend. "
            "The application can be hosted on a cloud platform using services for compute, storage, database, and monitoring. "
            "I would use GitHub for version control and environment variables for secret keys. "
            "Important considerations include scalability, security, monitoring, latency, and cost management."
        )

    if "preprocessing" in q or "pandas" in q or "numpy" in q:
        return (
            "For data preprocessing, I would first load and explore the dataset using Pandas, check missing values, duplicates, data types, and class distribution. "
            "Then I would clean the data, encode categorical values, separate features and target variables, and use NumPy for numerical operations and array handling. "
            "After preprocessing, I would split the data into training and testing sets and train suitable models while comparing metrics like accuracy, precision, recall, and F1-score."
        )

    if "deep learning" in q or "neural network" in q or "tensorflow" in q:
        return (
            "I would choose deep learning when the data is large, complex, and unstructured, such as images, text, audio, or signals. "
            "For example, medical images or large-scale text feedback can benefit from neural networks because they can learn complex patterns automatically. "
            "However, if the dataset is small and structured, traditional machine learning models are usually better because they are faster, easier to train, and more interpretable. "
            "The trade-off is that deep learning needs more data, more computation, and is harder to explain."
        )

    if "data structure" in q or "dsa" in q or "algorithm" in q:
        return (
            "Data Structures and Algorithms are important during data preprocessing and model preparation because large datasets need efficient searching, grouping, and transformation. "
            "For example, using a set or dictionary to remove duplicates or count word frequencies is much faster than repeatedly searching through a list. "
            "In Python, using efficient structures and NumPy vectorized operations can reduce time and memory usage. "
            "So DSA helps make AI pipelines faster, cleaner, and more scalable."
        )

    if "sql query" in q or "join" in q or "retrieve" in q:
        return (
            "I would use SQL joins to combine related tables and then filter the result using the required conditions. "
            "For example, if I need records related to a specific user, artist, product, or year, I would join the main table with related tables using foreign keys and use a WHERE condition for filtering. "
            "This approach keeps the query structured, avoids duplicate data, and retrieves only the required information."
        )

    if "machine learning algorithm" in q or "model" in q:
        return (
            "For a prediction problem, I would first understand the dataset, target variable, and problem type. "
            "I would start with traditional models like Logistic Regression, Decision Tree, Random Forest, or SVM as baselines. "
            "Then I would compare their performance using suitable metrics such as accuracy, precision, recall, and F1-score. "
            "For sensitive domains like healthcare, recall is especially important because missing a possible positive case can be risky."
        )

    if "project" in q:
        return (
            "One project from my resume that I am confident about involved solving a practical problem using programming, databases, and application development. "
            "I started by understanding the problem requirements, designed the workflow, implemented the main features, and tested the output with different cases. "
            "During the project, I learned how to debug issues, manage data, improve user experience, and connect backend logic with the frontend or database. "
            "This project helped me improve both my technical skills and my problem-solving approach."
        )

    return (
        f"A strong answer should directly address the question, connect it to the {target_role} role when relevant, and include a real example. "
        f"I would explain the situation, mention the action I took, describe my contribution, and conclude with the outcome or learning. "
        f"This makes the answer clear, structured, and interview-ready."
    )


# ================= QUESTION GENERATION =================

def generate_interview_questions(resume_text, skills, target_role, round_type):
    question_count = get_question_count(round_type)

    prompt = f"""
You are an expert AI mock interviewer.

Generate personalized interview questions using the following information.

Resume Content:
{resume_text}

Extracted Skills:
{skills}

Target Role:
{target_role}

Interview Round:
{round_type}

Rules:
- Generate exactly {question_count} questions.
- Questions must be personalized based on resume, skills, projects, leadership experience, and target role.
- Avoid repeated questions.
- Avoid generic questions unless it is an HR round.
- Difficulty must be Easy, Medium, or Hard.
- Focus should describe the topic of the question.

Round Rules:
- Technical Round: Ask about skills, projects, programming, databases, AI/ML, web development, deployment, and role-based technical depth.
- Managerial Round: Ask about leadership, teamwork, ownership, responsibilities, decision-making, conflict handling, communication, stakeholder management, and project management.
- HR Round: Ask about self-introduction, goals, strengths, weaknesses, confidence, and company fit.
- Full Interview: Generate 8 Technical questions, 5 Managerial questions, and 5 HR questions.

Return only valid JSON in this exact format:

{{
  "questions": [
    {{
      "round": "Technical Round",
      "question": "Question text here",
      "difficulty": "Medium",
      "focus": "Project / Skill / HR / Leadership"
    }}
  ]
}}
"""

    try:
        result = gemini_json_call(prompt)
        questions = result.get("questions", [])

        if not isinstance(questions, list) or len(questions) == 0:
            raise ValueError("Gemini returned no questions")

        return questions[:question_count]

    except Exception as e:
        print("Gemini question generation failed. Using local fallback questions.")
        print("Reason:", e)

        fallback_questions = local_fallback_questions(
            resume_text=resume_text,
            skills=skills,
            target_role=target_role,
            round_type=round_type
        )

        return fallback_questions[:question_count]


# ================= ANSWER EVALUATION =================

def evaluate_interview_answer(question, answer, target_role, round_type):
    prompt = f"""
You are an expert interview evaluator.

Evaluate the student's interview answer.

Target Role:
{target_role}

Interview Round:
{round_type}

Question:
{question}

Student Answer:
{answer}

Evaluation Rules:
- Score must be between 0 and 10.
- Evaluate based on relevance, clarity, confidence, structure, technical correctness, leadership quality, and completeness.
- Give practical and constructive feedback.
- Strengths should mention what the student did well.
- Improvements should mention what can be improved.
- Suggested answer should be professional and interview-ready.
- Do not use markdown.
- Do not include code fences.
- Return only valid JSON.

Return JSON only in this exact format:

{{
  "score": 0,
  "feedback": "Short feedback here",
  "strengths": [
    "Strength 1",
    "Strength 2"
  ],
  "improvements": [
    "Improvement 1",
    "Improvement 2"
  ],
  "suggested_answer": "A better sample interview answer here"
}}
"""

    try:
        result = gemini_json_call(prompt)

        return {
            "score": safe_score(result.get("score", 0)),
            "feedback": result.get("feedback", "Feedback not available."),
            "strengths": ensure_list(result.get("strengths", [])),
            "improvements": ensure_list(result.get("improvements", [])),
            "suggested_answer": result.get("suggested_answer", "Suggested answer not available.")
        }

    except Exception as e:
        print("Gemini evaluation failed. Using local fallback evaluator.")
        print("Reason:", e)

        return local_fallback_evaluation(
            question=question,
            answer=answer,
            target_role=target_role,
            round_type=round_type
        )


# ================= LOCAL FALLBACK FINAL SUMMARY =================

def local_final_summary(answer_records, target_role, round_type):
    scores = []

    for item in answer_records:
        try:
            scores.append(float(item.get("score", 0)))
        except:
            pass

    average_score = round(sum(scores) / len(scores), 1) if scores else 0

    if average_score >= 8:
        performance = "strong"
    elif average_score >= 6:
        performance = "good"
    elif average_score >= 4:
        performance = "average"
    else:
        performance = "needs improvement"

    return {
        "overall_score": average_score,
        "final_summary": (
            f"You completed the {round_type} for the {target_role} role. "
            f"Your overall performance is {performance}. Your answers show effort and understanding, "
            f"but they can become stronger by adding more structure, specific examples, and measurable outcomes."
        ),
        "final_suggestions": [
            "Use the STAR method for behavioral and managerial answers.",
            "Add specific examples from your projects or leadership experiences.",
            "Mention tools, responsibilities, actions, and outcomes clearly.",
            "Keep answers structured, confident, and role-focused."
        ],
        "strong_areas": [
            "Completed the interview session",
            "Attempted the questions clearly",
            "Showed willingness to explain experiences"
        ],
        "weak_areas": [
            "Needs more specific examples",
            "Can improve answer structure",
            "Should connect answers more strongly to the target role where relevant"
        ]
    }


# ================= FINAL INTERVIEW SUMMARY =================

def generate_final_interview_summary(answer_records, target_role, round_type):
    total_score = 0

    for item in answer_records:
        try:
            total_score += float(item.get("score", 0))
        except:
            pass

    average_score = round(total_score / len(answer_records), 1) if answer_records else 0

    prompt = f"""
You are an expert interview coach.

Create a final interview performance summary.

Target Role:
{target_role}

Interview Round:
{round_type}

Average Score:
{average_score}/10

Interview Answer Records:
{json.dumps(answer_records, indent=2)}

Rules:
- overall_score must be between 0 and 10.
- final_summary should be clear and professional.
- final_suggestions should contain 3 to 5 practical tips.
- strong_areas should mention what the student did well.
- weak_areas should mention what needs improvement.
- Do not use markdown.
- Do not include code fences.
- Return only valid JSON.

Return JSON only in this exact format:

{{
  "overall_score": 0,
  "final_summary": "Brief overall summary",
  "final_suggestions": [
    "Suggestion 1",
    "Suggestion 2"
  ],
  "strong_areas": [
    "Strong area 1",
    "Strong area 2"
  ],
  "weak_areas": [
    "Weak area 1",
    "Weak area 2"
  ]
}}
"""

    try:
        result = gemini_json_call(prompt)

        return {
            "overall_score": safe_score(result.get("overall_score", average_score), average_score),
            "final_summary": result.get("final_summary", "Final summary not available."),
            "final_suggestions": ensure_list(result.get("final_suggestions", [])),
            "strong_areas": ensure_list(result.get("strong_areas", [])),
            "weak_areas": ensure_list(result.get("weak_areas", []))
        }

    except Exception as e:
        print("Gemini final summary failed. Using local fallback summary.")
        print("Reason:", e)

        return local_final_summary(answer_records, target_role, round_type)