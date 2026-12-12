from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers import (
    accounts,
    admin,
    assistant,
    auth,
    campus,
    community,
    events,
    feedback,
    helper,
    navigator,
    notifications,
    queries,
    resources,
    support_map,
    wellbeing,
)
from .seed import seed_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_database(force_reset=False)
    yield


app = FastAPI(
    title="CampusBridge API",
    description="CampusBridge — Zero-Judgment Student Query & Smart Routing Portal (Track 1 Prototype)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(accounts.router)
app.include_router(queries.router)
app.include_router(assistant.router)
app.include_router(resources.router)
app.include_router(community.router)
app.include_router(wellbeing.router)
app.include_router(support_map.router)
app.include_router(helper.router)
app.include_router(navigator.router)
app.include_router(campus.router)
app.include_router(events.router)
app.include_router(feedback.router)
app.include_router(notifications.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "CampusBridge API",
        "mode": "Prototype Demo (SQLite + Grounded Triage Engine)",
    }
