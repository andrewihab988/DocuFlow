# DocuFlow AI

Generate **High-Level Design (HLD)** and **Low-Level Design (LLD)** documentation from business requirements and/or source code. DocuFlow uses Google Gemini to produce Markdown with embedded, editable **Mermaid** diagrams. Export documentation as **Word (.docx)** or download diagrams as **PNG**.

## Features

- AI-generated HLD & LLD Markdown from requirements or code
- Interactive Mermaid diagram editing (manual + AI-assisted)
- HLD / LLD / full-document views
- High-quality diagram PNG export and bulk ZIP download
- Word document export with embedded diagram images

## Project structure

```
DocuFlow/
├── app/                    # FastAPI backend
│   ├── main.py
│   ├── routers/            # API routes (docs, export)
│   ├── services/           # Gemini, diagrams, Word export
│   ├── models/             # Pydantic schemas
│   └── prompts/            # LLM system prompts
├── DocuFlow-frontend/      # React + Vite frontend
│   └── src/
├── requirements.txt
└── .env.example
```

## Prerequisites

- Python 3.11+
- Node.js 20+
- A [Google AI Studio](https://aistudio.google.com/) API key (Gemini)

## Setup

### 1. Backend

```bash
cd DocuFlow
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env and set GOOGLE_API_KEY=your-key-here

python -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend

```bash
cd DocuFlow-frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Vite dev server proxies `/api` to the backend on port 8000.

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GOOGLE_API_KEY` | Yes | Gemini API key |
| `GEMINI_MODEL` | No | Model name (default: `gemini-2.5-flash`) |

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/api/v1/generate-docs` | Generate documentation |
| `PUT` | `/api/v1/diagrams/{id}` | Update a diagram in the doc |
| `POST` | `/api/v1/diagrams/modify` | AI-modify a diagram |
| `POST` | `/api/v1/export/docx` | Export Markdown as Word |

## Production build

```bash
cd DocuFlow-frontend
npm run build
```

Serve the `dist/` folder with any static host and point `VITE_API_BASE_URL` at your deployed backend, or keep using the Vite proxy in development.
