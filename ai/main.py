import os
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from routes.conversion import router as conversion_router
app = FastAPI(
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)

INTERNAL_KEY = os.getenv("AI_INTERNAL_SERVICE_KEY")

if not INTERNAL_KEY:
    raise RuntimeError("Missing: AI_INTERNAL_SERVICE_KEY")

@app.middleware("http")
async def checkInternals(request:Request, call_next):
    if request.url.path == "/internal/health":
        return await call_next(request)
    providedKey = request.headers.get("X-Internal-Service-Key")
    if providedKey != INTERNAL_KEY:
        return JSONResponse(
            status_code=401,
            content={"error": "Unauthorized"}
        )
    return await call_next(request)

@app.get("/internal/health")
async def health():
    return {"status": "healthy"}

app.include_router(conversion_router)