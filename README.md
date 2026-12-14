# DevPulse AI — Intelligent Code & PR Reviewer

A full-stack static AST & security PR analyzer built with **React + Vite + Tailwind CSS** and a **Python + FastAPI** backend engine.

## Live Demo
- **Live Web App**: https://kirtan061.github.io/devpulse-ai-reviewer/

## Features
- Detects hardcoded secrets, SQL injection vectors, `shell=True`, dynamic `eval`/`dangerouslySetInnerHTML`, bare `except:`, and deep nesting
- Computes real-time **PR Health Score (0–100)** and Maintainability Grade (`A+` to `D`)
- Includes realistic PR presets plus custom live code editing
- One-click **Export Markdown PR Review** comment generator

## Local Development
```bash
# Frontend
cd frontend
npm install
npm run dev

# Backend (FastAPI)
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
```
