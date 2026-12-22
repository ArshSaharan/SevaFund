import uvicorn
import os

from dotenv import load_dotenv

# Local development only: reloads on every change, shows the API's documentation and lets the Angular dev server call it.
# For a real server see docs/production_deployment.md.
if __name__ == "__main__":
    load_dotenv()
    if os.environ.setdefault("APP_ENV", "development").strip().lower() != "development":
        raise SystemExit("run.py is for development only. See docs/production_deployment.md for how to start a real server.")
    os.environ.setdefault("CORS_ALLOWED_ORIGINS", "http://localhost:4200,http://127.0.0.1:4200")
    port = int(os.getenv("PORT", 8000))
    print(f"🚀 Starting Crowdfunding AI Backend server on http://localhost:{port}")
    print(f"📖 Interactive Swagger API Docs: http://localhost:{port}/docs")
    uvicorn.run("app.main:app", host="127.0.0.1", port=port, reload=True)
