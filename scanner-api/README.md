# WeaveStudio Pro - Fabric Scanner & Image Analysis Microservice

This microservice provides high-speed fabric image analysis, color extraction, weave point detection, and artwork quantization using FastAPI, OpenCV, and NumPy.

## Requirements
- Python 3.10+
- Dependencies listed in `requirements.txt`

## Quick Start

1. Create and activate a virtual environment:
```bash
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Run the microservice:
```bash
uvicorn main:app --reload --port 8000
```

The API will be available at `http://localhost:8000`.
- API Docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/api/health`

*Note: WeaveStudio Pro frontend also includes a full client-side HTML5 Canvas analyzer fallback, so fabric scanning and artwork quantization work out-of-the-box without requiring this microservice to be running.*
