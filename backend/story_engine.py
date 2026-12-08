"""《澄怀阁夜雨》核心剧情状态机、流程导航、存档与画廊引擎。"""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any

try:
    from . import database as db
    from .script_data import FLOWCHART_CHAPTERS, GAME_META, NODES
except ImportError:  # pragma: no cover
    import database as db
    from script_data import FLOWCHART_CHAPTERS, GAME_META, NODES

VALID_SLOT_IDS: set[int] = {0, *range(1, 13), 99}
MAX_AFFECTION = 100
MAX_MENTOR_AFFECTION = 100
MAX_EVIDENCE = 5
INITIAL_AFFECTION = 35
INITIAL_MENTOR_AFFECTION = 10
INITIAL_EVIDENCE = 0
MAX_HISTORY_LEN = 200

TRUE_UNLOCK_ENDINGS: set[str] = {
    "end_xumingchi_secret",
    "end_xumingchi_true",
    "true_end",
}


class EngineError(Exception):
    """引擎业务异常基类。"""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class SessionNotFoundError(EngineError):
    def __init__(self, session_id: str) -> None:
        super().__init__(f"会话不存在或已过期: {session_id}", status_code=404)


class NodeNotFoundError(EngineError):
    def __init__(self, node_id: str) -> None:
        super().__init__(f"剧情节点不存在: {node_id}", status_code=404)


class NodeLockedError(EngineError):
    def __init__(self, node_id: str) -> None:
        super().__init__(f"节点尚未解锁，请先在剧情中抵达: {node_id}", status_code=403)


class InvalidChoiceError(EngineError):
    def __init__(self, detail: str) -> None:
        super().__init__(detail, status_code=400)


class SaveSlotError(EngineError):
    def __init__(self, detail: str, status_code: int = 400) -> None:
        super().__init__(detail, status_code=status_code)


def _build_milestone_map() -> dict[str, dict[str, Any]]:
    mapping: dict[str, dict[str, Any]] = {}
    for ch in FLOWCHART_CHAPTERS:
        for item in ch["nodes"]:
            mapping[item["node_id"]] = item
    return mapping


MILESTONE_MAP = _build_milestone_map()
CG_TITLE_MAP = {cg["id"]: cg["title"] for cg in GAME_META["cgs"]}


def _clamp(value: int, low: int, high: int) -> int:
    return max(low, min(high, value))


def _dedupe_preserve(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def _slot_label(slot_id: int) -> str:
    if slot_id == 0:
        return "Q.SAVE"
    if slot_id == 99:
        return "AUTO"
    return f"SLOT {slot_id:02d}"


def _make_history_entry(
    node: dict[str, Any], choice_text: str | None = None
) -> dict[str, Any]:
    return {
        "node_id": node["id"],
        "chapter_id": node["chapter_id"],
        "chapter_title": node["chapter_title"],
        "speaker": node["speaker"],
        "speaker_id": node.get("speaker_id"),
        "text": node["text"],
        "choice_text": choice_text,
    }


def _make_preview_text(node: dict[str, Any]) -> str:
    speaker = node.get("speaker") or ""
    text = node.get("text") or ""
    raw = f"{speaker}：{text}" if speaker else text
    return raw[:56] + ("…" if len(raw) > 56 else "")


def _evaluate_branch_rule(
    branch_rule: dict[str, Any],
    affection: int,
    mentor_affection: int,
    evidence: int,
    flags: dict[str, Any],
) -> str:
    rule_type = branch_rule.get("type", "threshold")
    if rule_type == "multi_ending":
        if flags.get("accepted_mentor_invite"):
            return branch_rule.get("mentor_next_id", "end_lihanshu_01")
        if mentor_affection >= 45 and mentor_affection > affection:
            return branch_rule.get("mentor_next_id", "end_lihanshu_01")
        if evidence < 4:
            return branch_rule.get("bad_next_id", "end_bad_mist_01")
        if affection >= 82 and mentor_affection <= 22:
            return branch_rule.get("secret_next_id", "end_xumingchi_secret_01")
        if affection >= 62 and affection >= mentor_affection:
            return branch_rule.get("true_next_id", "end_xumingchi_true_01")
        if affection >= 35:
            return branch_rule.get("partner_next_id", "end_qiuqiuqiu_01")
        return branch_rule.get("cold_next_id", "end_cold_distance_01")

    min_aff = int(branch_rule.get("min_affection", 62))
    min_ev = int(branch_rule.get("min_evidence", 4))
    if affection >= min_aff and evidence >= min_ev:
        return branch_rule["true_next_id"]
    return branch_rule["fallback_next_id"]


def _resolve_node_toast(
    node: dict[str, Any],
    *,
    first_visit_in_session: bool,
    evidence_gained_by_choice: bool,
) -> str | None:
    """只允许返回证物收录或特殊CG解锁的非剧透提示，严禁任何好感/心动数值提示。"""
    cg_id = node.get("unlock_cg")
    raw_toast = node.get("toast") or ""
    if cg_id:
        if raw_toast.startswith("解锁特殊CG："):
            return raw_toast
        cg_title = CG_TITLE_MAP.get(cg_id, cg_id)
        return f"解锁特殊CG：{cg_title}"
    has_evidence_gain = first_visit_in_session and (
        int(node.get("evidence_gain", 0)) > 0 or evidence_gained_by_choice
    )
    if has_evidence_gain and raw_toast.startswith("收录证物："):
        return raw_toast
    return None


class StoryEngine:
    """《澄怀阁夜雨》视觉小说后端状态机（v2 第一人称双师姐/导师修罗场版）。"""

    def __init__(self, db_path: Path = db.DB_PATH) -> None:
        self.db_path = db_path
        db.init_db(self.db_path)
        # 确保起点 ch1_01 始终在全局中标记为可访问
        db.add_global_unlocks([("ch1_01", "node")], db_path=self.db_path)

    # ------------------------------------------------------------------
    # 内部构造与同步工具
    # ------------------------------------------------------------------
    def _merged_cgs(self, session_cgs: list[str]) -> list[str]:
        global_cgs = db.get_global_unlocks(kind="cg", db_path=self.db_path)
        return _dedupe_preserve([*global_cgs, *session_cgs])

    def _build_play_payload(
        self,
        session: dict[str, Any],
        toast: str | None = None,
    ) -> dict[str, Any]:
        node_id = session["current_node_id"]
        node = NODES.get(node_id)
        if node is None:
            raise NodeNotFoundError(node_id)

        merged_cgs = self._merged_cgs(session["unlocked_cgs"])

        return {
            "session_id": session["session_id"],
            "state": {
                "current_node_id": node_id,
                "chapter_id": node["chapter_id"],
                "chapter_title": node["chapter_title"],
                "affection": session["affection"],
                "max_affection": MAX_AFFECTION,
                "mentor_affection": session.get(
                    "mentor_affection", INITIAL_MENTOR_AFFECTION
                ),
                "max_mentor_affection": MAX_MENTOR_AFFECTION,
                "evidence": session["evidence"],
                "max_evidence": MAX_EVIDENCE,
                "flags": session.get("flags", {}),
                "visited_nodes": session["visited_nodes"],
                "unlocked_cgs": merged_cgs,
                "history": session["history"],
            },
            "node": node,
            "toast": toast,
        }

    def _record_node_unlocks(self, node: dict[str, Any]) -> None:
        unlocks: list[tuple[str, str]] = [(node["id"], "node")]
        if node.get("unlock_cg"):
            unlocks.append((node["unlock_cg"], "cg"))
        ending = node.get("ending")
        if ending:
            unlocks.append((ending["id"], "ending"))
            bonus_node = ending.get("bonus_node_id")
            if bonus_node and bonus_node in NODES:
                unlocks.append((bonus_node, "node"))
        db.add_global_unlocks(unlocks, db_path=self.db_path)

    # ------------------------------------------------------------------
    # 对外 API 业务方法
    # ------------------------------------------------------------------
    def get_meta(self) -> dict[str, Any]:
        """获取游戏元数据、角色档案、CG 列表及全局解锁概况。"""
        unlocked_cgs = db.get_global_unlocks(kind="cg", db_path=self.db_path)
        unlocked_endings = db.get_global_unlocks(kind="ending", db_path=self.db_path)
        return {
            **GAME_META,
            "total_nodes": len(NODES),
            "unlocked_cgs": unlocked_cgs,
            "unlocked_endings": unlocked_endings,
        }

    def new_game(self) -> dict[str, Any]:
        """开启一段新游玩会话，起点固定在 ch1_01。"""
        session_id = uuid.uuid4().hex
        start_node = NODES["ch1_01"]
        self._record_node_unlocks(start_node)

        unlocked_cgs = db.get_global_unlocks(kind="cg", db_path=self.db_path)
        session = db.save_session(
            session_id=session_id,
            current_node_id="ch1_01",
            affection=INITIAL_AFFECTION,
            mentor_affection=INITIAL_MENTOR_AFFECTION,
            evidence=INITIAL_EVIDENCE,
            flags={},
            visited_nodes=["ch1_01"],
            unlocked_cgs=unlocked_cgs,
            history=[_make_history_entry(start_node)],
            db_path=self.db_path,
        )
        return self._build_play_payload(session)

    def advance(
        self, session_id: str, choice_id: str | None = None
    ) -> dict[str, Any]:
        """推进到下一个剧情节点或响应玩家的盲选抉择。"""
        session = db.get_session(session_id, db_path=self.db_path)
        if session is None:
            raise SessionNotFoundError(session_id)

        prev_node = NODES.get(session["current_node_id"])
        if prev_node is None:
            raise NodeNotFoundError(session["current_node_id"])

        affection = int(session["affection"])
        mentor_affection = int(
            session.get("mentor_affection", INITIAL_MENTOR_AFFECTION)
        )
        evidence = int(session["evidence"])
        flags: dict[str, Any] = dict(session.get("flags") or {})
        visited_nodes: list[str] = list(session["visited_nodes"])
        unlocked_cgs: list[str] = list(session["unlocked_cgs"])
        history: list[dict[str, Any]] = list(session["history"])

        choices = prev_node.get("choices") or []
        branch_rule = prev_node.get("branch_rule")
        chosen_text: str | None = None
        evidence_gained_by_choice = False

        if choices:
            if not choice_id:
                raise InvalidChoiceError("当前节点需要选择一项分支（choice_id 不能为空）")
            selected = next((c for c in choices if c["id"] == choice_id), None)
            if selected is None:
                raise InvalidChoiceError(f"无效的选项 ID: {choice_id}")
            next_id = selected["next_id"]
            first_visit_target = next_id not in visited_nodes

            affection = _clamp(
                affection + int(selected.get("affection_delta", 0)),
                0,
                MAX_AFFECTION,
            )
            mentor_affection = _clamp(
                mentor_affection + int(selected.get("mentor_affection_delta", 0)),
                0,
                MAX_MENTOR_AFFECTION,
            )
            ev_delta = int(selected.get("evidence_delta", 0))
            if ev_delta != 0 and first_visit_target:
                evidence = _clamp(evidence + ev_delta, 0, MAX_EVIDENCE)
                if ev_delta > 0:
                    evidence_gained_by_choice = True

            if selected.get("set_flags"):
                flags.update(selected["set_flags"])

            chosen_text = selected["text"]
            if history:
                history[-1] = {**history[-1], "choice_text": chosen_text}
        elif branch_rule:
            next_id = _evaluate_branch_rule(
                branch_rule, affection, mentor_affection, evidence, flags
            )
        elif prev_node.get("next_id"):
            next_id = prev_node["next_id"]
        else:
            # 已抵达结局终点
            return self._build_play_payload(
                session,
                toast="已抵达本路线终点，可在流程图探索其他分支或重新开始",
            )

        next_node = NODES.get(next_id)
        if next_node is None:
            raise NodeNotFoundError(next_id)

        first_visit_in_session = next_id not in visited_nodes
        if first_visit_in_session and int(next_node.get("evidence_gain", 0)) > 0:
            evidence = _clamp(
                evidence + int(next_node["evidence_gain"]), 0, MAX_EVIDENCE
            )

        if first_visit_in_session and next_node.get("set_flags"):
            flags.update(next_node["set_flags"])

        if first_visit_in_session:
            visited_nodes.append(next_id)

        newly_unlocked_cg = False
        cg_id = next_node.get("unlock_cg")
        if cg_id and cg_id not in unlocked_cgs:
            unlocked_cgs.append(cg_id)
            newly_unlocked_cg = True

        self._record_node_unlocks(next_node)
        unlocked_cgs = self._merged_cgs(unlocked_cgs)

        history.append(_make_history_entry(next_node))
        if len(history) > MAX_HISTORY_LEN:
            history = history[-MAX_HISTORY_LEN:]

        updated_session = db.save_session(
            session_id=session_id,
            current_node_id=next_id,
            affection=affection,
            mentor_affection=mentor_affection,
            evidence=evidence,
            flags=flags,
            visited_nodes=visited_nodes,
            unlocked_cgs=unlocked_cgs,
            history=history,
            db_path=self.db_path,
        )

        # 自动存档规则：跨章、做出选择、解锁 CG 或抵达结局时自动写入槽位 99
        chapter_changed = prev_node["chapter_id"] != next_node["chapter_id"]
        made_choice = choice_id is not None
        reached_ending = next_node.get("ending") is not None
        if chapter_changed or made_choice or newly_unlocked_cg or reached_ending:
            self.save_slot(99, session_id)

        toast = _resolve_node_toast(
            next_node,
            first_visit_in_session=first_visit_in_session,
            evidence_gained_by_choice=evidence_gained_by_choice,
        )
        return self._build_play_payload(updated_session, toast=toast)

    def jump_to_node(self, session_id: str | None, node_id: str) -> dict[str, Any]:
        """从流程图跳转到任意已访问节点或第一章起点 ch1_01。"""
        target_node = NODES.get(node_id)
        if target_node is None:
            raise NodeNotFoundError(node_id)

        if session_id:
            session = db.get_session(session_id, db_path=self.db_path)
            if session is None:
                new_payload = self.new_game()
                session = db.get_session(
                    new_payload["session_id"], db_path=self.db_path
                )
                assert session is not None
                session_id = session["session_id"]
        else:
            new_payload = self.new_game()
            session = db.get_session(
                new_payload["session_id"], db_path=self.db_path
            )
            assert session is not None
            session_id = session["session_id"]

        global_nodes = set(db.get_global_unlocks(kind="node", db_path=self.db_path))
        global_endings = set(
            db.get_global_unlocks(kind="ending", db_path=self.db_path)
        )
        visited_set = set(session["visited_nodes"])

        is_allowed = (
            node_id == "ch1_01"
            or node_id in visited_set
            or node_id in global_nodes
            or (node_id == "sweet_extra_01" and bool(TRUE_UNLOCK_ENDINGS & global_endings))
        )
        if not is_allowed:
            raise NodeLockedError(node_id)

        visited_nodes = list(session["visited_nodes"])
        if node_id not in visited_nodes:
            visited_nodes.append(node_id)

        history = list(session["history"])
        milestone = MILESTONE_MAP.get(node_id)
        flags = dict(session.get("flags") or {})

        if node_id == "ch1_01":
            affection = INITIAL_AFFECTION
            mentor_affection = INITIAL_MENTOR_AFFECTION
            evidence = INITIAL_EVIDENCE
            flags = {}
            history = [_make_history_entry(target_node)]
        else:
            if milestone is not None:
                affection = _clamp(
                    int(milestone.get("default_affection", INITIAL_AFFECTION)),
                    0,
                    MAX_AFFECTION,
                )
                mentor_affection = _clamp(
                    int(
                        milestone.get(
                            "default_mentor_affection", INITIAL_MENTOR_AFFECTION
                        )
                    ),
                    0,
                    MAX_MENTOR_AFFECTION,
                )
                evidence = _clamp(
                    int(milestone.get("default_evidence", INITIAL_EVIDENCE)),
                    0,
                    MAX_EVIDENCE,
                )
                if milestone.get("default_flags") is not None:
                    flags = dict(milestone["default_flags"])
            else:
                affection = int(session["affection"])
                mentor_affection = int(
                    session.get("mentor_affection", INITIAL_MENTOR_AFFECTION)
                )
                evidence = int(session["evidence"])
            history.append(_make_history_entry(target_node))
            if len(history) > MAX_HISTORY_LEN:
                history = history[-MAX_HISTORY_LEN:]

        unlocked_cgs = list(session["unlocked_cgs"])
        if target_node.get("unlock_cg") and target_node["unlock_cg"] not in unlocked_cgs:
            unlocked_cgs.append(target_node["unlock_cg"])

        self._record_node_unlocks(target_node)
        unlocked_cgs = self._merged_cgs(unlocked_cgs)

        updated_session = db.save_session(
            session_id=session_id,
            current_node_id=node_id,
            affection=affection,
            mentor_affection=mentor_affection,
            evidence=evidence,
            flags=flags,
            visited_nodes=visited_nodes,
            unlocked_cgs=unlocked_cgs,
            history=history,
            db_path=self.db_path,
        )
        return self._build_play_payload(
            updated_session,
            toast=f"已跳转至：{target_node['chapter_title']}",
        )

    def get_flowchart(self, session_id: str | None = None) -> dict[str, Any]:
        """获取千恋万花式流程图章节结构及各里程碑解锁状态。"""
        global_nodes = set(db.get_global_unlocks(kind="node", db_path=self.db_path))
        global_endings = set(
            db.get_global_unlocks(kind="ending", db_path=self.db_path)
        )

        session_visited: set[str] = set()
        current_node_id: str | None = None
        if session_id:
            session = db.get_session(session_id, db_path=self.db_path)
            if session is not None:
                session_visited = set(session["visited_nodes"])
                current_node_id = session["current_node_id"]

        all_unlocked = global_nodes | session_visited | {"ch1_01"}
        if TRUE_UNLOCK_ENDINGS & global_endings:
            all_unlocked.add("sweet_extra_01")

        chapters_out: list[dict[str, Any]] = []
        for ch in FLOWCHART_CHAPTERS:
            nodes_out: list[dict[str, Any]] = []
            for item in ch["nodes"]:
                nid = item["node_id"]
                unlocked = nid in all_unlocked
                nodes_out.append(
                    {
                        **item,
                        "unlocked": unlocked,
                        "visited": unlocked,
                        "is_current": nid == current_node_id,
                        "current": nid == current_node_id,
                    }
                )
            chapters_out.append(
                {
                    "id": ch["chapter_id"],
                    "title": ch["chapter_title"],
                    "milestones": nodes_out,
                    "chapter_id": ch["chapter_id"],
                    "chapter_title": ch["chapter_title"],
                    "nodes": nodes_out,
                }
            )

        return {
            "chapters": chapters_out,
            "unlocked_endings": sorted(global_endings),
            "total_nodes": len(NODES),
            "visited_count": len((global_nodes | session_visited) & set(NODES.keys())),
        }

    # ------------------------------------------------------------------
    # 存档管理（0=Q.SAVE, 1..12=普通, 99=AUTO）
    # ------------------------------------------------------------------
    def list_saves(self) -> dict[str, Any]:
        """列出全套 14 个槽位状态（Q.SAVE=0、普通 1..12、AUTO=99）。"""
        rows_by_id = {
            r["slot_id"]: r for r in db.list_all_saves(db_path=self.db_path)
        }
        ordered_ids = [0, *range(1, 13), 99]
        slots: list[dict[str, Any]] = []
        for sid in ordered_ids:
            row = rows_by_id.get(sid)
            if row is not None:
                slots.append(
                    {
                        "slot_id": sid,
                        "label": _slot_label(sid),
                        "exists": True,
                        "saved_at": row["saved_at"],
                        "chapter_title": row["chapter_title"],
                        "preview_text": row["preview_text"],
                        "thumb_url": row["thumb_url"],
                        "affection": row["affection"],
                        "mentor_affection": row.get(
                            "mentor_affection", INITIAL_MENTOR_AFFECTION
                        ),
                        "evidence": row["evidence"],
                    }
                )
            else:
                slots.append(
                    {
                        "slot_id": sid,
                        "label": _slot_label(sid),
                        "exists": False,
                        "saved_at": None,
                        "chapter_title": "",
                        "preview_text": "空存档槽位",
                        "thumb_url": "",
                        "affection": 0,
                        "mentor_affection": 0,
                        "evidence": 0,
                    }
                )
        return {"slots": slots}

    def save_slot(self, slot_id: int, session_id: str) -> dict[str, Any]:
        """将当前会话快照保存至指定存档槽位。"""
        if slot_id not in VALID_SLOT_IDS:
            raise SaveSlotError(f"非法的存档槽位编号: {slot_id}")

        session = db.get_session(session_id, db_path=self.db_path)
        if session is None:
            raise SessionNotFoundError(session_id)

        node = NODES.get(session["current_node_id"])
        if node is None:
            raise NodeNotFoundError(session["current_node_id"])

        thumb_url = node.get("cg") or node["bg"]
        preview_text = _make_preview_text(node)
        mentor_aff = int(session.get("mentor_affection", INITIAL_MENTOR_AFFECTION))
        flags = dict(session.get("flags") or {})
        state_snapshot = {
            "current_node_id": session["current_node_id"],
            "affection": session["affection"],
            "mentor_affection": mentor_aff,
            "evidence": session["evidence"],
            "flags": flags,
            "visited_nodes": session["visited_nodes"],
            "unlocked_cgs": self._merged_cgs(session["unlocked_cgs"]),
            "history": session["history"],
        }

        saved = db.upsert_save_slot(
            slot_id=slot_id,
            chapter_title=node["chapter_title"],
            preview_text=preview_text,
            thumb_url=thumb_url,
            affection=session["affection"],
            mentor_affection=mentor_aff,
            evidence=session["evidence"],
            state=state_snapshot,
            db_path=self.db_path,
        )
        return {
            "ok": True,
            "slot_id": saved["slot_id"],
            "label": _slot_label(slot_id),
            "saved_at": saved["saved_at"],
            "chapter_title": saved["chapter_title"],
            "preview_text": saved["preview_text"],
            "thumb_url": saved["thumb_url"],
            "affection": saved["affection"],
            "mentor_affection": saved["mentor_affection"],
            "evidence": saved["evidence"],
        }

    def load_slot(self, slot_id: int) -> dict[str, Any]:
        """从指定槽位读取快照并恢复为一个活跃会话，返回完整 PlayPayload。"""
        if slot_id not in VALID_SLOT_IDS:
            raise SaveSlotError(f"非法的存档槽位编号: {slot_id}")

        saved = db.get_save_slot(slot_id, db_path=self.db_path)
        if saved is None:
            raise SaveSlotError(f"存档槽位 {slot_id} 为空", status_code=404)

        state = saved["state"]
        node_id = state["current_node_id"]
        if node_id not in NODES:
            # 兼容迁移 v1 存档中已重构的节点 ID，避免旧库读取报错
            prefix = node_id.split("_", 1)[0]
            fallback_map = {
                "ch1": "ch1_01",
                "ch2": "ch2_01",
                "ch3": "ch3_01",
                "ch4": "ch4_01",
                "ch5": "ch5_01",
                "ch6": "ch6_01",
                "true": "end_xumingchi_true_01",
                "normal": "end_qiuqiuqiu_01",
                "sweet": "sweet_extra_01",
            }
            node_id = fallback_map.get(prefix, "ch1_01")
            if node_id not in NODES:
                raise NodeNotFoundError(state["current_node_id"])

        session_id = uuid.uuid4().hex
        visited_nodes = list(state.get("visited_nodes") or [node_id])
        unlocked_cgs = self._merged_cgs(list(state.get("unlocked_cgs") or []))

        # 将存档内的访问节点也并入全局解锁记录
        db.add_global_unlocks(
            [(nid, "node") for nid in visited_nodes if nid in NODES],
            db_path=self.db_path,
        )

        session = db.save_session(
            session_id=session_id,
            current_node_id=node_id,
            affection=_clamp(
                int(state.get("affection", INITIAL_AFFECTION)), 0, MAX_AFFECTION
            ),
            mentor_affection=_clamp(
                int(state.get("mentor_affection", INITIAL_MENTOR_AFFECTION)),
                0,
                MAX_MENTOR_AFFECTION,
            ),
            evidence=_clamp(
                int(state.get("evidence", INITIAL_EVIDENCE)), 0, MAX_EVIDENCE
            ),
            flags=dict(state.get("flags") or {}),
            visited_nodes=visited_nodes,
            unlocked_cgs=unlocked_cgs,
            history=list(state.get("history") or []),
            db_path=self.db_path,
        )
        return self._build_play_payload(
            session,
            toast=f"已读取 {_slot_label(slot_id)}：{saved['chapter_title']}",
        )

    def delete_slot(self, slot_id: int) -> dict[str, Any]:
        """删除指定槽位存档。"""
        if slot_id not in VALID_SLOT_IDS:
            raise SaveSlotError(f"非法的存档槽位编号: {slot_id}")
        deleted = db.delete_save_slot(slot_id, db_path=self.db_path)
        return {
            "ok": True,
            "slot_id": slot_id,
            "deleted": deleted,
        }

    # ------------------------------------------------------------------
    # CG 与结局画廊
    # ------------------------------------------------------------------
    def get_gallery(self) -> dict[str, Any]:
        """获取跨周目 CG 画廊与结局成就解锁状态。"""
        unlocked_cgs = set(db.get_global_unlocks(kind="cg", db_path=self.db_path))
        unlocked_endings = set(
            db.get_global_unlocks(kind="ending", db_path=self.db_path)
        )

        cgs_out = [
            {
                **cg,
                "unlocked": cg["id"] in unlocked_cgs,
            }
            for cg in GAME_META["cgs"]
        ]
        endings_out = [
            {
                **end,
                "unlocked": end["id"] in unlocked_endings,
            }
            for end in GAME_META["endings"]
        ]

        return {
            "unlocked_cgs": sorted(unlocked_cgs),
            "cgs": cgs_out,
            "characters": GAME_META["characters"],
            "unlocked_cg_count": sum(1 for c in cgs_out if c["unlocked"]),
            "total_cg_count": len(cgs_out),
            "endings": endings_out,
            "unlocked_ending_count": sum(1 for e in endings_out if e["unlocked"]),
            "total_ending_count": len(endings_out),
        }
