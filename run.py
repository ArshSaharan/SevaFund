import uvicorn
import os

from dotenv import load_dotenv

# Local development only: reloads on every change and lets the Angular dev server call the API.
# A deployment starts app.main:app itself and sets CORS_ALLOWED_ORIGINS if the site has another domain.
if __name__ == "__main__":
    load_dotenv()
    os.environ.setdefault("CORS_ALLOWED_ORIGINS", "http://localhost:4200,http://127.0.0.1:4200")
    port = int(os.getenv("PORT", 8000))
    print(f"🚀 Starting Crowdfunding AI Backend server on http://localhost:{port}")
    print(f"📖 Interactive Swagger API Docs: http://localhost:{port}/docs")
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=True)
