"""Agent memory system"""

from __future__ import annotations

from copy import deepcopy
from typing import Any, Dict, List


def create_default_memory_snapshot(agent_name: str) -> Dict[str, Any]:
    """创建统一的记忆快照结构。"""
    return {
        "agent_name": agent_name,
        "working_memory": {},
        "episodic_memory": [],
        "long_term_memory": {},
        "improvement_history": [],
        "last_updated": None,
    }


def normalize_memory_snapshot(agent_name: str, snapshot: Any) -> Dict[str, Any]:
    """将外部输入归一化为可安全使用的记忆快照。"""
    normalized = create_default_memory_snapshot(agent_name)

    if not isinstance(snapshot, dict):
        return normalized

    normalized["agent_name"] = str(snapshot.get("agent_name") or agent_name)

    working_memory = snapshot.get("working_memory")
    if isinstance(working_memory, dict):
        normalized["working_memory"] = deepcopy(working_memory)

    episodic_memory = snapshot.get("episodic_memory")
    if isinstance(episodic_memory, list):
        normalized["episodic_memory"] = deepcopy(episodic_memory)

    long_term_memory = snapshot.get("long_term_memory")
    if isinstance(long_term_memory, dict):
        normalized["long_term_memory"] = deepcopy(long_term_memory)

    improvement_history = snapshot.get("improvement_history")
    if isinstance(improvement_history, list):
        normalized["improvement_history"] = deepcopy(improvement_history)

    normalized["last_updated"] = snapshot.get("last_updated")
    return normalized


def append_memory_event(memory_snapshot: Dict[str, Any], event: Dict[str, Any]) -> None:
    """向 episodic memory 追加事件。"""
    episodic_memory = memory_snapshot.setdefault("episodic_memory", [])
    if isinstance(episodic_memory, list):
        episodic_memory.append(deepcopy(event))


def append_improvement_note(
    memory_snapshot: Dict[str, Any], note: Dict[str, Any]
) -> None:
    """记录 agent 自我改进笔记。"""
    history = memory_snapshot.setdefault("improvement_history", [])
    if isinstance(history, list):
        history.append(deepcopy(note))


def summarize_memory(memory_snapshot: Dict[str, Any]) -> Dict[str, Any]:
    """返回轻量记忆摘要，供前后端展示。"""
    episodic_memory = memory_snapshot.get("episodic_memory")
    improvement_history = memory_snapshot.get("improvement_history")
    working_memory = memory_snapshot.get("working_memory")

    return {
        "summary": working_memory.get("summary")
        if isinstance(working_memory, dict)
        else None,
        "episodicCount": len(episodic_memory)
        if isinstance(episodic_memory, list)
        else 0,
        "improvementCount": len(improvement_history)
        if isinstance(improvement_history, list)
        else 0,
        "lastUpdated": memory_snapshot.get("last_updated"),
    }


__all__: List[str] = [
    "append_improvement_note",
    "append_memory_event",
    "create_default_memory_snapshot",
    "normalize_memory_snapshot",
    "summarize_memory",
]
