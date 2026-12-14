from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from analyzer import analyze_code

app = FastAPI(title="DevPulse AI Code Reviewer API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class AnalyzeRequest(BaseModel):
    code: str
    language: str = "python"


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "devpulse-ai-reviewer"}


@app.post("/api/analyze")
def analyze(payload: AnalyzeRequest):
    return analyze_code(payload.code, payload.language)
