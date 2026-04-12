"""Chapter State Extractor - 提炼章节完成后的结构化状态"""

import re
from typing import Any, Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from .base_agent import BaseAgent, AgentOutput


class ChapterStateExtractor(BaseAgent):
    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="ChapterStateExtractor",
            role="章后状态提炼器",
            goal="将已完成章节提炼为下一章可继承的结构化状态",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        chapter_text = str(
            input_data.get("chapter_text") or input_data.get("chapterText") or ""
        ).strip()
        chapter_number = input_data.get("chapter_number") or input_data.get(
            "chapterNumber"
        )

        if not chapter_text:
            return AgentOutput(
                success=False, error="Missing required field: chapter_text"
            )

        try:
            model_config = input_data.get("model_config") or input_data.get(
                "modelConfig"
            )
            if model_config:
                self.set_model_config(model_config)

            llm = self.create_llm(temperature=0.3, max_tokens=1800)
            response = await llm.ainvoke(
                [
                    SystemMessage(
                        content="""你是一位小说章节状态提炼器。
请基于已完成章节正文，提炼出给下一章使用的结构化状态。

输出必须严格使用下面格式：
摘要：<1-3句，说明本章真正完成了什么推进>
关键事件：事件1；事件2；事件3

要求：
1. 摘要必须是“已经发生”的结果，不要写计划语气。
2. 关键事件聚焦剧情推进、角色处境变化、重要线索与世界状态变化。
3. 不要照抄原文长句，尽量压缩成后续可复用的状态描述。
4. 如果章节里出现悬念、身份变化、受伤、关系变化，也要归入关键事件。"""
                    ),
                    HumanMessage(
                        content=f"第{chapter_number or '未知'}章正文如下：\n\n{chapter_text}"
                    ),
                ]
            )

            content = self.extract_text_content(response)
            token_usage = self.extract_token_usage(response)
            chapter_state = self._parse_state(content, chapter_text)

            return AgentOutput(
                success=True,
                data={"chapter_state": chapter_state},
                quality_score=82,
                token_usage=token_usage,
                metadata=self.build_execution_metadata(
                    extra_metadata={
                        "model": self.model,
                        "chapterNumber": chapter_number,
                        "extractor": "chapter_state_extractor_v1",
                    }
                ),
            )
        except Exception as exc:
            return AgentOutput(
                success=False,
                error=f"Failed to extract chapter state: {str(exc)}",
            )

    def validate(self, output: AgentOutput) -> bool:
        if not output.success or not output.data:
            return False

        state = output.data.get("chapter_state")
        if not isinstance(state, dict):
            return False

        summary = state.get("summary")
        key_events = state.get("key_events")
        return (
            isinstance(summary, str)
            and bool(summary.strip())
            and isinstance(key_events, list)
        )

    def get_fallback_strategy(self) -> str:
        return "simplify"

    def _parse_state(self, content: str, chapter_text: str) -> Dict[str, Any]:
        summary_match = re.search(
            r"摘要[:：]\s*(.*?)(?=\n关键事件[:：]|\Z)", content, re.S
        )
        events_match = re.search(r"关键事件[:：]\s*(.*?)(?=\Z)", content, re.S)

        summary = (
            summary_match.group(1).strip()
            if summary_match
            else self._fallback_summary(chapter_text)
        )
        key_events = self._split_key_events(
            events_match.group(1) if events_match else ""
        )

        return {
            "summary": summary,
            "key_events": key_events,
        }

    def _fallback_summary(self, chapter_text: str) -> str:
        normalized = re.sub(r"\s+", " ", chapter_text).strip()
        if not normalized:
            return "本章状态待补充。"
        return normalized[:120]

    def _split_key_events(self, events_text: str) -> List[str]:
        cleaned = events_text.replace("\n", "；").strip()
        if not cleaned:
            return ["待补充关键事件"]

        items = [
            re.sub(r"^[\-•·\d.、\s]+", "", item).strip()
            for item in re.split(r"[；;，,、]", cleaned)
        ]
        normalized = [item for item in items if item]
        return normalized or ["待补充关键事件"]
