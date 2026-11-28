from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from .config import settings
from .routers import auth, categories, dashboard, products, transactions, users

API_PREFIX = "/api/v1"


@asynccontextmanager
async def lifespan(app: FastAPI):
    from .seed import seed_if_empty

    if settings.seed_demo:
        await seed_if_empty()
    yield


app = FastAPI(
    title="StokKu Pro API",
    version="1.0.0",
    description=(
        "API inventori, snapshot HPP, dan laporan untuk StokKu Pro. "
        "Semua endpoint di bawah prefix /api/v1."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    return JSONResponse(
        status_code=409,
        content={
            "detail": "Data melanggar aturan integritas. Periksa kembali isian Anda."
        },
    )


@app.get("/health", tags=["meta"])
async def health():
    return {"status": "ok"}


for module in (auth, categories, products, transactions, users, dashboard):
    app.include_router(module.router, prefix=API_PREFIX)
