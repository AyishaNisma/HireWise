# HireWise - AI Mock Interview & Resume Analyzer

HireWise is an AI-based career preparation platform that helps students analyze their resumes, extract skills, generate mock interview questions, evaluate answers, predict placement readiness, and download performance reports.

## Features

* User Registration and Login
* Resume Upload and Analysis
* Automatic Skill Extraction from Resume
* AI-Based Mock Interview Question Generation
* Answer Evaluation with Score and Feedback
* Placement Readiness Prediction
* Interview and Placement History
* PDF Report Download
* Clean Dashboard-Based UI

## Tech Stack

### Frontend

* React.js
* Vite
* CSS
* Axios
* React Router

### Backend

* Flask
* Python
* MySQL
* Gemini AI API
* PDF Text Extraction
* Report Generation

### Database

* MySQL

## Project Modules

### 1. User Authentication

Users can register and log in securely. Each user has their own dashboard and history.

### 2. Resume Analyzer

Users can upload their resume, and the system extracts important skills and analyzes the resume content.

### 3. Mock Interview

Based on the resume and skills, the system generates interview questions for the user.

### 4. Answer Evaluation

Users can answer interview questions, and the system evaluates the answer by giving score, feedback, and suggestions for improvement.

### 5. Placement Predictor

The system predicts the user's placement readiness based on resume, skills, interview performance, and other factors.

### 6. PDF Report

Users can download a complete report containing resume analysis, interview evaluation, and placement prediction.

## Screenshots

### Login Page

![Login Page](screenshots/login.png)

### Register Page

![Register Page](screenshots/register.png)

### Dashboard

![Dashboard](screenshots/dashboard.png)

### Resume Analyzer

![Resume Analyzer](screenshots/resume-analyzer.png)

### Mock Interview

![Mock Interview](screenshots/mock-interview.png)

### Answer Evaluation

![Answer Evaluation](screenshots/answer-evaluation.png)

### Placement Predictor

![Placement Predictor](screenshots/placement-predictor.png)

### PDF Report

![PDF Report](screenshots/pdf-report.png)

## How to Run the Project

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/HireWise.git
cd HireWise
```

### 2. Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

The backend will run on:

```bash
http://127.0.0.1:5000
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend will run on:

```bash
http://localhost:5173
```

## Environment Variables

Create a `.env` file inside the backend folder and add your API keys and database details.

```env
GEMINI_API_KEY=your_gemini_api_key
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=hirewise
```

## Database

Create a MySQL database named:

```sql
CREATE DATABASE hirewise;
```

Then create the required tables for users, resume analysis, interview answers, placement prediction, and reports.

## Folder Structure

```text
HireWise/
│
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   ├── uploads/
│   └── reports/
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.js
│
├── screenshots/
│   ├── login.png
│   ├── register.png
│   ├── dashboard.png
│   ├── resume-analyzer.png
│   ├── mock-interview.png
│   ├── answer-evaluation.png
│   ├── placement-predictor.png
│   └── pdf-report.png
│
└── README.md
```

## Future Enhancements

* Add role-based interview question generation
* Add more detailed ATS score analysis
* Improve placement prediction accuracy
* Add admin dashboard
* Add multilingual support
* Deploy the project online

## Author

**Ayisha Nisma**
B.Tech in Artificial Intelligence & Machine Learning
University of Visvesvaraya College of Engineering, Bengaluru

## Project Status

Completed core modules and tested successfully.
