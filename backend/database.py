"""SQLite3 持久化层：管理游玩会话、多槽位存档（Q.SAVE / 1-12 / AUTO）以及跨周目全局解锁记录。"""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

DB_PATH = Path(__file__).resolve().parent / "galgame.db"


def utc_now_iso() -> str:
    """返回标准 UTC ISO-8601 时间戳（精确到秒）。"""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@contextmanager
def get_connection(db_path: Path = DB_PATH) -> Iterator[sqlite3.Connection]:
    """获取配置好 Row 工厂与外键约束的 SQLite3 连接。"""
    conn = sqlite3.connect(str(db_path), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _table_columns(conn: sqlite3.Connection, table_name: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    return {str(r["name"]) for r in rows}


def init_db(db_path: Path = DB_PATH) -> None:
    """初始化 sessions、saves 与 global_unlocks 三张核心数据表，并安全迁移旧库字段。"""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                current_node_id TEXT NOT NULL,
                affection INTEGER NOT NULL DEFAULT 35,
                mentor_affection INTEGER NOT NULL DEFAULT 10,
                evidence INTEGER NOT NULL DEFAULT 0,
                flags_json TEXT NOT NULL DEFAULT '{}',
                visited_nodes_json TEXT NOT NULL DEFAULT '[]',
                unlocked_cgs_json TEXT NOT NULL DEFAULT '[]',
                history_json TEXT NOT NULL DEFAULT '[]',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS saves (
                slot_id INTEGER PRIMARY KEY,
                saved_at TEXT NOT NULL,
                chapter_title TEXT NOT NULL,
                preview_text TEXT NOT NULL,
                thumb_url TEXT NOT NULL,
                affection INTEGER NOT NULL DEFAULT 35,
                mentor_affection INTEGER NOT NULL DEFAULT 10,
                evidence INTEGER NOT NULL DEFAULT 0,
                state_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS global_unlocks (
                key TEXT PRIMARY KEY,
                kind TEXT NOT NULL CHECK (kind IN ('node', 'cg', 'ending'))
            );
            """
        )

        # 安全迁移 v1 数据库缺失字段
        session_cols = _table_columns(conn, "sessions")
        if "mentor_affection" not in session_cols:
            conn.execute(
                "ALTER TABLE sessions ADD COLUMN mentor_affection INTEGER NOT NULL DEFAULT 10"
            )
        if "flags_json" not in session_cols:
            conn.execute(
                "ALTER TABLE sessions ADD COLUMN flags_json TEXT NOT NULL DEFAULT '{}'"
            )

        save_cols = _table_columns(conn, "saves")
        if "mentor_affection" not in save_cols:
            conn.execute(
                "ALTER TABLE saves ADD COLUMN mentor_affection INTEGER NOT NULL DEFAULT 10"
            )


def save_session(
    session_id: str,
    current_node_id: str,
    affection: int,
    evidence: int,
    visited_nodes: list[str],
    unlocked_cgs: list[str],
    history: list[dict[str, Any]],
    mentor_affection: int = 10,
    flags: dict[str, Any] | None = None,
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    """插入或更新游玩会话记录。"""
    updated_at = utc_now_iso()
    flags_obj = dict(flags or {})
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO sessions (
                session_id, current_node_id, affection, mentor_affection, evidence,
                flags_json, visited_nodes_json, unlocked_cgs_json, history_json, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                current_node_id = excluded.current_node_id,
                affection = excluded.affection,
                mentor_affection = excluded.mentor_affection,
                evidence = excluded.evidence,
                flags_json = excluded.flags_json,
                visited_nodes_json = excluded.visited_nodes_json,
                unlocked_cgs_json = excluded.unlocked_cgs_json,
                history_json = excluded.history_json,
                updated_at = excluded.updated_at
            """,
            (
                session_id,
                current_node_id,
                affection,
                mentor_affection,
                evidence,
                json.dumps(flags_obj, ensure_ascii=False),
                json.dumps(visited_nodes, ensure_ascii=False),
                json.dumps(unlocked_cgs, ensure_ascii=False),
                json.dumps(history, ensure_ascii=False),
                updated_at,
            ),
        )
    return {
        "session_id": session_id,
        "current_node_id": current_node_id,
        "affection": affection,
        "mentor_affection": mentor_affection,
        "evidence": evidence,
        "flags": flags_obj,
        "visited_nodes": visited_nodes,
        "unlocked_cgs": unlocked_cgs,
        "history": history,
        "updated_at": updated_at,
    }


def get_session(session_id: str, db_path: Path = DB_PATH) -> dict[str, Any] | None:
    """根据 session_id 查询当前游玩状态。"""
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM sessions WHERE session_id = ?", (session_id,)
        ).fetchone()
    if row is None:
        return None
    row_keys = row.keys()
    mentor_val = int(row["mentor_affection"]) if "mentor_affection" in row_keys else 10
    raw_flags = row["flags_json"] if "flags_json" in row_keys else "{}"
    try:
        flags = json.loads(raw_flags or "{}")
    except json.JSONDecodeError:
        flags = {}
    return {
        "session_id": row["session_id"],
        "current_node_id": row["current_node_id"],
        "affection": int(row["affection"]),
        "mentor_affection": mentor_val,
        "evidence": int(row["evidence"]),
        "flags": flags if isinstance(flags, dict) else {},
        "visited_nodes": json.loads(row["visited_nodes_json"]),
        "unlocked_cgs": json.loads(row["unlocked_cgs_json"]),
        "history": json.loads(row["history_json"]),
        "updated_at": row["updated_at"],
    }


def upsert_save_slot(
    slot_id: int,
    chapter_title: str,
    preview_text: str,
    thumb_url: str,
    affection: int,
    evidence: int,
    state: dict[str, Any],
    mentor_affection: int = 10,
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    """写入或覆盖指定槽位存档（0=Q.SAVE，1..12=普通档，99=AUTO）。"""
    saved_at = utc_now_iso()
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO saves (
                slot_id, saved_at, chapter_title, preview_text,
                thumb_url, affection, mentor_affection, evidence, state_json
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(slot_id) DO UPDATE SET
                saved_at = excluded.saved_at,
                chapter_title = excluded.chapter_title,
                preview_text = excluded.preview_text,
                thumb_url = excluded.thumb_url,
                affection = excluded.affection,
                mentor_affection = excluded.mentor_affection,
                evidence = excluded.evidence,
                state_json = excluded.state_json
            """,
            (
                slot_id,
                saved_at,
                chapter_title,
                preview_text,
                thumb_url,
                affection,
                mentor_affection,
                evidence,
                json.dumps(state, ensure_ascii=False),
            ),
        )
    return {
        "slot_id": slot_id,
        "saved_at": saved_at,
        "chapter_title": chapter_title,
        "preview_text": preview_text,
        "thumb_url": thumb_url,
        "affection": affection,
        "mentor_affection": mentor_affection,
        "evidence": evidence,
        "state": state,
    }


def get_save_slot(slot_id: int, db_path: Path = DB_PATH) -> dict[str, Any] | None:
    """读取单个存档槽位。"""
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM saves WHERE slot_id = ?", (slot_id,)
        ).fetchone()
    if row is None:
        return None
    row_keys = row.keys()
    mentor_val = int(row["mentor_affection"]) if "mentor_affection" in row_keys else 10
    return {
        "slot_id": int(row["slot_id"]),
        "saved_at": row["saved_at"],
        "chapter_title": row["chapter_title"],
        "preview_text": row["preview_text"],
        "thumb_url": row["thumb_url"],
        "affection": int(row["affection"]),
        "mentor_affection": mentor_val,
        "evidence": int(row["evidence"]),
        "state": json.loads(row["state_json"]),
    }


def list_all_saves(db_path: Path = DB_PATH) -> list[dict[str, Any]]:
    """列出所有已写入的存档记录。"""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT slot_id, saved_at, chapter_title, preview_text, thumb_url,
                   affection, mentor_affection, evidence
            FROM saves
            ORDER BY slot_id ASC
            """
        ).fetchall()
    return [
        {
            "slot_id": int(r["slot_id"]),
            "saved_at": r["saved_at"],
            "chapter_title": r["chapter_title"],
            "preview_text": r["preview_text"],
            "thumb_url": r["thumb_url"],
            "affection": int(r["affection"]),
            "mentor_affection": int(r["mentor_affection"]),
            "evidence": int(r["evidence"]),
        }
        for r in rows
    ]


def delete_save_slot(slot_id: int, db_path: Path = DB_PATH) -> bool:
    """删除指定存档槽位，返回是否确实删除了一条记录。"""
    with get_connection(db_path) as conn:
        cursor = conn.execute("DELETE FROM saves WHERE slot_id = ?", (slot_id,))
    return cursor.rowcount > 0


def add_global_unlocks(
    items: list[tuple[str, str]], db_path: Path = DB_PATH
) -> None:
    """批量写入跨周目全局解锁记录（node / cg / ending）。"""
    if not items:
        return
    with get_connection(db_path) as conn:
        conn.executemany(
            """
            INSERT INTO global_unlocks (key, kind)
            VALUES (?, ?)
            ON CONFLICT(key) DO NOTHING
            """,
            items,
        )


def get_global_unlocks(
    kind: str | None = None, db_path: Path = DB_PATH
) -> list[str]:
    """查询全局已解锁 key 列表，可按 kind 过滤。"""
    with get_connection(db_path) as conn:
        if kind is None:
            rows = conn.execute("SELECT key FROM global_unlocks").fetchall()
        else:
            rows = conn.execute(
                "SELECT key FROM global_unlocks WHERE kind = ?", (kind,)
            ).fetchall()
    return [str(r["key"]) for r in rows]
