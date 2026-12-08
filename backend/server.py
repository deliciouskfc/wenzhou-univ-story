"""《澄怀阁夜雨》Galgame FastAPI 应用入口。

提供游戏推进、流程图导航、多槽位存档、画廊与元数据 REST API，
并在所有 /api/* 路由之后挂载 ../frontend 静态资源服务。
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

try:
    from .story_engine import EngineError, StoryEngine
except ImportError:  # pragma: no cover
    from story_engine import EngineError, StoryEngine


class AdvanceRequest(BaseModel):
    session_id: str = Field(..., description="当前游玩会话 ID")
    choice_id: str | None = Field(default=None, description="选项分支 ID（若有选项则必填）")


class JumpRequest(BaseModel):
    session_id: str | None = Field(default=None, description="当前游玩会话 ID（可空以新开会话跳转）")
    node_id: str = Field(..., description="目标流程图节点 ID")


class SaveSlotRequest(BaseModel):
    session_id: str = Field(..., description="待存档的游玩会话 ID")


app = FastAPI(
    title="澄怀阁夜雨 · Galgame Backend v2",
    description="第一人称《千恋万花》风味文州大学浪漫推理视觉小说 FastAPI + SQLite3 后端",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = StoryEngine()


def _handle_engine_call(func: Any, *args: Any, **kwargs: Any) -> Any:
    try:
        return func(*args, **kwargs)
    except EngineError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# ==============================================================================
# /api/* 业务路由
# ==============================================================================
@app.get("/api/meta")
def api_get_meta() -> dict[str, Any]:
    return _handle_engine_call(engine.get_meta)


@app.post("/api/game/new")
def api_new_game() -> dict[str, Any]:
    return _handle_engine_call(engine.new_game)


@app.post("/api/game/advance")
def api_advance_game(payload: AdvanceRequest) -> dict[str, Any]:
    return _handle_engine_call(
        engine.advance, payload.session_id, payload.choice_id
    )


@app.post("/api/game/jump")
def api_jump_node(payload: JumpRequest) -> dict[str, Any]:
    return _handle_engine_call(
        engine.jump_to_node, payload.session_id, payload.node_id
    )


@app.get("/api/flowchart")
def api_get_flowchart(
    session_id: str | None = Query(default=None, description="可选会话 ID，用于标记当前节点")
) -> dict[str, Any]:
    return _handle_engine_call(engine.get_flowchart, session_id)


@app.get("/api/saves")
def api_list_saves() -> dict[str, Any]:
    return _handle_engine_call(engine.list_saves)


@app.post("/api/saves/{slot_id}")
def api_save_slot(slot_id: int, payload: SaveSlotRequest) -> dict[str, Any]:
    return _handle_engine_call(engine.save_slot, slot_id, payload.session_id)


@app.post("/api/saves/{slot_id}/load")
def api_load_slot(slot_id: int) -> dict[str, Any]:
    return _handle_engine_call(engine.load_slot, slot_id)


@app.delete("/api/saves/{slot_id}")
def api_delete_slot(slot_id: int) -> dict[str, Any]:
    return _handle_engine_call(engine.delete_slot, slot_id)


@app.get("/api/gallery")
def api_get_gallery() -> dict[str, Any]:
    return _handle_engine_call(engine.get_gallery)


# ==============================================================================
# 静态前端挂载（在所有 /api/* 路由之后注册）
# ==============================================================================
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND_DIR.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=str(FRONTEND_DIR), html=True),
        name="frontend",
    )
