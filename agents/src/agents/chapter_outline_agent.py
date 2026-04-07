"""Chapter Outline Agent - Generates chapter-level planning for volumes"""

import re
from typing import Any, Dict, List

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

from .base_agent import BaseAgent, AgentOutput


class ChapterOutlineAgent(BaseAgent):
    """
    Agent responsible for chapter-level planning.

    Responsibilities:
    - Divide volumes into chapters
    - Plan chapter-level plot points
    - Ensure smooth transitions between chapters

    Output:
    - Chapter count
    - Chapter outlines
    - Key events for each chapter
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="ChapterOutlineAgent",
            role="章节规划师",
            goal="将每卷划分为章节，规划章节情节和关键事件",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Generate chapter-level outline.

        Args:
            input_data: {
                "volume_outline": dict,  # Volume outline data
                "volume_number": int,  # Which volume to plan
                "word_count": int  # Volume word count
            }

        Returns:
            AgentOutput with chapter planning data
        """
        try:
            volume_outline = input_data.get("volume_outline")
            volume_number = input_data.get("volume_number", 1)
            word_count = input_data.get("word_count", 300000)

            if not volume_outline:
                return AgentOutput(
                    success=False, error="Missing required field: volume_outline"
                )

            genre = input_data.get("genre", "玄幻")

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            result = await self._generate_chapters(
                llm, volume_outline, volume_number, word_count
            )

            chapter_count = result["chapter_count"]
            words_per_chapter = (
                word_count // chapter_count if chapter_count else word_count
            )

            return AgentOutput(
                success=True,
                data={
                    "volume_number": volume_number,
                    "chapter_count": chapter_count,
                    "chapters": result["chapters"],
                    "total_word_count": word_count,
                },
                quality_score=85,
                token_usage=result.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "words_per_chapter": words_per_chapter,
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to generate chapter outline: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the chapter outline output.

        Checks:
        - Success status
        - Chapter data present
        - At least one chapter
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "chapter_count" not in data or "chapters" not in data:
            return False

        if data["chapter_count"] < 1:
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for chapter planning"""
        return "simplify"  # Use simpler chapter structure

    def _create_llm(self) -> ChatOpenAI:
        """Create LangChain LLM instance with validation"""
        config = self.get_model_config()
        if not config.get("api_key"):
            raise ValueError(
                "API key not configured. Please configure the model in Settings UI before starting workflow."
            )
        if not config.get("base_url"):
            raise ValueError(
                "API endpoint not configured. Please configure the model in Settings UI before starting workflow."
            )
        if not config.get("model"):
            raise ValueError(
                "Model name not configured. Please configure the model in Settings UI before starting workflow."
            )
        return ChatOpenAI(
            model=self.model,
            openai_api_key=config["api_key"],
            openai_api_base=config["base_url"],
            temperature=0.7,
        )

    async def _generate_chapters(
        self,
        llm: ChatOpenAI,
        volume_outline: Dict[str, Any],
        volume_number: int,
        word_count: int,
    ) -> Dict[str, Any]:
        outline_text = self._format_volume_outline(volume_outline)

        system_prompt = """你是一位专业的章节规划师。
你的任务是根据卷纲，为整卷设计合理的章节结构与情节推进。

请严格遵循以下要求：
1. 基于卷纲内容，将本卷拆分为合适数量的章节。
2. 对每一章都给出：标题、详细摘要、关键事件列表、建议字数。
3. 注意章节之间的承接、转场、悬念设置与节奏变化。
4. 章节安排要服务于整卷主线，兼顾铺垫、冲突升级、转折与收束。
5. 输出必须尽量使用如下结构重复列出每一章：
【第X章】标题
摘要: ...
关键事件: 事件1；事件2；事件3
字数: 15000
"""

        user_prompt = f"""请为第{volume_number}卷规划章节。

卷纲内容：
{outline_text}

本卷目标总字数：{word_count}字。

请输出完整章节规划，确保章节数量合理、单章字数分配自然，并突出关键冲突、转折与卷末悬念。"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)

        token_usage = 0
        if hasattr(response, "response_metadata"):
            token_usage = response.response_metadata.get("token_usage", {}).get(
                "total_tokens", 0
            )

        content = response.content
        if isinstance(content, list):
            content = "\n".join(
                item if isinstance(item, str) else str(item) for item in content
            )
        else:
            content = str(content)

        chapters = self._parse_structured_chapters(content, word_count)
        if not chapters:
            chapters = self._fallback_parse_chapters(content, word_count)

        return {
            "chapters": chapters,
            "chapter_count": len(chapters),
            "token_usage": token_usage,
        }

    def _format_volume_outline(self, volume_outline: Dict[str, Any]) -> str:
        if not isinstance(volume_outline, dict):
            return str(volume_outline)

        sections: List[str] = []
        for key, value in volume_outline.items():
            if isinstance(value, list):
                formatted_value = "；".join(str(item) for item in value)
            elif isinstance(value, dict):
                formatted_value = "；".join(
                    f"{sub_key}: {sub_value}" for sub_key, sub_value in value.items()
                )
            else:
                formatted_value = str(value)
            sections.append(f"{key}: {formatted_value}")
        return "\n".join(sections)

    def _parse_structured_chapters(
        self, content: str, total_word_count: int
    ) -> List[Dict[str, Any]]:
        pattern = re.compile(
            r"【第\s*(\d+)\s*章】\s*(.*?)\s*"
            r"(?=【第\s*\d+\s*章】|\Z)",
            re.S,
        )
        matches = list(pattern.finditer(content))
        if not matches:
            return []

        default_word_count = max(total_word_count // len(matches), 1)
        chapters: List[Dict[str, Any]] = []

        for index, match in enumerate(matches, start=1):
            chapter_number = int(match.group(1)) if match.group(1).isdigit() else index
            block = match.group(0)
            title = match.group(2).splitlines()[0].strip() or f"第{chapter_number}章"

            summary_match = re.search(
                r"摘要[:：]\s*(.*?)(?=\n(?:关键事件|字数)[:：]|\Z)",
                block,
                re.S,
            )
            events_match = re.search(
                r"关键事件[:：]\s*(.*?)(?=\n字数[:：]|\Z)", block, re.S
            )
            word_count_match = re.search(r"字数[:：]\s*(\d+)", block)

            summary = (
                summary_match.group(1).strip()
                if summary_match
                else f"第{chapter_number}章情节推进待细化"
            )
            key_events = self._split_key_events(
                events_match.group(1) if events_match else ""
            )
            chapter_word_count = (
                int(word_count_match.group(1))
                if word_count_match
                else default_word_count
            )

            chapters.append(
                {
                    "chapter_number": chapter_number,
                    "title": title,
                    "word_count": chapter_word_count,
                    "summary": summary,
                    "key_events": key_events,
                }
            )

        return chapters

    def _fallback_parse_chapters(
        self, content: str, total_word_count: int
    ) -> List[Dict[str, Any]]:
        raw_sections = [
            section.strip()
            for section in re.split(r"\n\s*\n+", content)
            if section.strip()
        ]

        if not raw_sections:
            raw_sections = (
                [content.strip()] if content.strip() else ["本章情节待补充。"]
            )

        chapters: List[Dict[str, Any]] = []
        base_word_count = max(total_word_count // len(raw_sections), 1)
        remainder = max(total_word_count - base_word_count * len(raw_sections), 0)

        for index, section in enumerate(raw_sections, start=1):
            summary = re.sub(r"\s+", " ", section).strip()
            chapter_word_count = base_word_count + (
                remainder if index == len(raw_sections) else 0
            )
            chapters.append(
                {
                    "chapter_number": index,
                    "title": f"第{index}章",
                    "word_count": chapter_word_count,
                    "summary": summary,
                    "key_events": ["待补充关键事件"],
                }
            )

        return chapters

    def _split_key_events(self, events_text: str) -> List[str]:
        cleaned = events_text.replace("\n", "；").strip()
        if not cleaned:
            return ["待补充关键事件"]

        items = [
            re.sub(r"^[\-•·\d.、\s]+", "", item).strip()
            for item in re.split(r"[；;，,、]", cleaned)
        ]
        items = [item for item in items if item]
        return items or ["待补充关键事件"]
