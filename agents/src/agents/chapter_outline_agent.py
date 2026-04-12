"""Chapter Outline Agent - Generates chapter-level planning for volumes"""

import math
import re
from typing import Any, Dict, List

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

from .base_agent import BaseAgent, AgentOutput


class ChapterOutlineAgent(BaseAgent):
    OPENING_STYLE_SEQUENCE = [
        "action_hook",
        "dialogue_hook",
        "mood_image",
        "mystery_reveal",
        "aftermath_hook",
    ]
    OPENING_STYLE_RECENT_AVOIDANCE = 2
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
            requested_chapter_count = self._normalize_positive_int(
                input_data.get("chapter_count")
            )
            chapter_word_count_min = self._normalize_positive_int(
                input_data.get("chapter_word_count_min")
            )
            chapter_word_count_max = self._normalize_positive_int(
                input_data.get("chapter_word_count_max")
            )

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
                llm,
                volume_outline,
                volume_number,
                word_count,
                requested_chapter_count,
                chapter_word_count_min,
                chapter_word_count_max,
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
                    "chapter_word_count_min": result.get("chapter_word_count_min"),
                    "chapter_word_count_max": result.get("chapter_word_count_max"),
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
        return self.create_llm(temperature=0.7)

    async def _generate_chapters(
        self,
        llm: ChatOpenAI,
        volume_outline: Dict[str, Any],
        volume_number: int,
        word_count: int,
        requested_chapter_count: int | None,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> Dict[str, Any]:
        outline_text = self._format_volume_outline(volume_outline)
        range_instruction = self._build_range_instruction(
            chapter_word_count_min, chapter_word_count_max
        )
        chapter_count_instruction = (
            f"本卷必须规划 {requested_chapter_count} 章，不能多也不能少。"
            if requested_chapter_count
            else "请自行判断合理章节数。"
        )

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
6. 如果给定了单章字数范围，必须让每章建议字数落在该范围内。
7. 如果明确给定本卷章节数，必须严格按要求输出对应数量的章节。
"""

        user_prompt = f"""请为第{volume_number}卷规划章节。

卷纲内容：
{outline_text}

本卷目标总字数：{word_count}字。
{range_instruction}
{chapter_count_instruction}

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

        chapters = self._parse_structured_chapters(
            content,
            word_count,
            requested_chapter_count,
            chapter_word_count_min,
            chapter_word_count_max,
        )
        if not chapters:
            chapters = self._fallback_parse_chapters(
                content,
                word_count,
                requested_chapter_count,
                chapter_word_count_min,
                chapter_word_count_max,
            )

        chapters = self._align_chapter_count(
            chapters,
            requested_chapter_count,
            word_count,
            chapter_word_count_min,
            chapter_word_count_max,
        )
        chapters = self._apply_opening_style_variation(chapters)

        effective_min, effective_max = self._resolve_effective_range(
            word_count,
            len(chapters),
            chapter_word_count_min,
            chapter_word_count_max,
        )

        return {
            "chapters": chapters,
            "chapter_count": len(chapters),
            "token_usage": token_usage,
            "chapter_word_count_min": effective_min,
            "chapter_word_count_max": effective_max,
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
        self,
        content: str,
        total_word_count: int,
        requested_chapter_count: int | None,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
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
            word_count_match = re.search(r"字数[:：]\s*(.*?)(?=\n|\Z)", block)

            summary = (
                summary_match.group(1).strip()
                if summary_match
                else f"第{chapter_number}章情节推进待细化"
            )
            key_events = self._split_key_events(
                events_match.group(1) if events_match else ""
            )
            chapter_word_count = (
                self._extract_word_count(
                    word_count_match.group(1) if word_count_match else ""
                )
                or default_word_count
            )

            chapters.append(
                {
                    "chapter_number": chapter_number,
                    "title": title,
                    "word_count": chapter_word_count,
                    "summary": summary,
                    "key_events": key_events,
                    "opening_style": self._resolve_opening_style(
                        chapter_number,
                        summary,
                        key_events,
                    ),
                }
            )

        return self._normalize_chapter_word_counts(
            chapters,
            total_word_count,
            chapter_word_count_min,
            chapter_word_count_max,
        )

    def _fallback_parse_chapters(
        self,
        content: str,
        total_word_count: int,
        requested_chapter_count: int | None,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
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

        if requested_chapter_count and requested_chapter_count > 0:
            if len(raw_sections) < requested_chapter_count:
                raw_sections.extend(
                    ["本章情节待补充。"] * (requested_chapter_count - len(raw_sections))
                )
            else:
                raw_sections = raw_sections[:requested_chapter_count]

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
                    "opening_style": self._resolve_opening_style(
                        index,
                        summary,
                        ["待补充关键事件"],
                    ),
                }
            )

        return self._normalize_chapter_word_counts(
            chapters,
            total_word_count,
            chapter_word_count_min,
            chapter_word_count_max,
        )

    def _align_chapter_count(
        self,
        chapters: List[Dict[str, Any]],
        requested_chapter_count: int | None,
        total_word_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> List[Dict[str, Any]]:
        if not requested_chapter_count or requested_chapter_count <= 0:
            return chapters

        normalized = list(chapters[:requested_chapter_count])
        while len(normalized) < requested_chapter_count:
            chapter_number = len(normalized) + 1
            normalized.append(
                {
                    "chapter_number": chapter_number,
                    "title": f"第{chapter_number}章",
                    "word_count": 0,
                    "summary": f"第{chapter_number}章情节推进待细化",
                    "key_events": ["待补充关键事件"],
                    "opening_style": self._resolve_opening_style(
                        chapter_number,
                        f"第{chapter_number}章情节推进待细化",
                        ["待补充关键事件"],
                    ),
                }
            )

        return self._normalize_chapter_word_counts(
            normalized,
            total_word_count,
            chapter_word_count_min,
            chapter_word_count_max,
        )

    def _extract_word_count(self, text: str) -> int:
        match = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*(万)?\s*字?", text.replace(",", ""))
        if not match:
            return 0

        value = float(match.group(1))
        if match.group(2):
            value *= 10000

        return int(value)

    def _normalize_positive_int(self, value: Any) -> int | None:
        try:
            normalized = int(value)
        except (TypeError, ValueError):
            return None

        return normalized if normalized > 0 else None

    def _build_range_instruction(
        self, chapter_word_count_min: int | None, chapter_word_count_max: int | None
    ) -> str:
        if chapter_word_count_min and chapter_word_count_max:
            return (
                f"单章建议字数范围：{chapter_word_count_min}-{chapter_word_count_max}字，"
                "请不要超出该区间。"
            )
        if chapter_word_count_min:
            return f"单章建议字数下限：至少{chapter_word_count_min}字。"
        if chapter_word_count_max:
            return f"单章建议字数上限：不超过{chapter_word_count_max}字。"
        return ""

    def _resolve_effective_range(
        self,
        total_word_count: int,
        chapter_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> tuple[int | None, int | None]:
        if chapter_count <= 0:
            return chapter_word_count_min, chapter_word_count_max

        effective_min = chapter_word_count_min
        effective_max = chapter_word_count_max

        if (
            effective_min is not None
            and effective_min * chapter_count > total_word_count
        ):
            effective_min = max(1, total_word_count // chapter_count)

        if (
            effective_max is not None
            and effective_max * chapter_count < total_word_count
        ):
            effective_max = max(
                effective_min or 1,
                math.ceil(total_word_count / chapter_count),
            )

        if (
            effective_min is not None
            and effective_max is not None
            and effective_min > effective_max
        ):
            effective_min = effective_max

        return effective_min, effective_max

    def _normalize_chapter_word_counts(
        self,
        chapters: List[Dict[str, Any]],
        total_word_count: int,
        chapter_word_count_min: int | None,
        chapter_word_count_max: int | None,
    ) -> List[Dict[str, Any]]:
        if not chapters:
            return []

        effective_min, effective_max = self._resolve_effective_range(
            total_word_count,
            len(chapters),
            chapter_word_count_min,
            chapter_word_count_max,
        )
        raw_word_counts = [
            max(int(chapter.get("word_count", 0) or 0), 0) for chapter in chapters
        ]
        normalized_word_counts = self._normalize_word_counts(
            raw_word_counts, total_word_count
        )

        for chapter, normalized_word_count in zip(chapters, normalized_word_counts):
            bounded_word_count = normalized_word_count
            if effective_min is not None:
                bounded_word_count = max(effective_min, bounded_word_count)
            if effective_max is not None:
                bounded_word_count = min(effective_max, bounded_word_count)
            chapter["word_count"] = bounded_word_count

        delta = total_word_count - sum(
            int(chapter["word_count"]) for chapter in chapters
        )
        index = 0
        while delta != 0 and chapters:
            chapter = chapters[index % len(chapters)]
            current_word_count = int(chapter["word_count"])
            if delta > 0:
                if effective_max is None or current_word_count < effective_max:
                    chapter["word_count"] = current_word_count + 1
                    delta -= 1
            else:
                if current_word_count > max(effective_min or 1, 1):
                    chapter["word_count"] = current_word_count - 1
                    delta += 1
            index += 1
            if index > len(chapters) * max(total_word_count, 1):
                break

        return chapters

    def _normalize_word_counts(
        self, raw_word_counts: List[int], target_word_count: int
    ) -> List[int]:
        count = len(raw_word_counts)
        if count == 0:
            return []

        positive_counts = [value for value in raw_word_counts if value > 0]
        if not positive_counts:
            base = target_word_count // count
            remainder = target_word_count % count
            return [base + (1 if index < remainder else 0) for index in range(count)]

        fallback_value = max(sum(positive_counts) // len(positive_counts), 1)
        weighted_counts = [
            value if value > 0 else fallback_value for value in raw_word_counts
        ]
        weighted_total = sum(weighted_counts)
        normalized = [
            max(1, int(target_word_count * value / weighted_total))
            for value in weighted_counts
        ]

        delta = target_word_count - sum(normalized)
        step = 1 if delta > 0 else -1
        index = 0
        while delta != 0 and normalized:
            target_index = index % len(normalized)
            if step > 0 or normalized[target_index] > 1:
                normalized[target_index] += step
                delta -= step
            index += 1

        return normalized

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

    def _apply_opening_style_variation(
        self, chapters: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        if not chapters:
            return chapters

        recent_styles: List[str] = []
        all_styles = list(self.OPENING_STYLE_SEQUENCE)

        for chapter in chapters:
            chapter_number = int(chapter.get("chapter_number", 1) or 1)
            preferred_style = str(
                chapter.get("opening_style")
                or self.OPENING_STYLE_SEQUENCE[
                    (max(chapter_number, 1) - 1) % len(self.OPENING_STYLE_SEQUENCE)
                ]
            )
            chapter_sequence_style = self.OPENING_STYLE_SEQUENCE[
                (max(chapter_number, 1) - 1) % len(self.OPENING_STYLE_SEQUENCE)
            ]
            candidate_styles = self._unique_styles(
                [
                    preferred_style,
                    chapter_sequence_style,
                    *all_styles,
                ]
            )
            recent_window = recent_styles[-self.OPENING_STYLE_RECENT_AVOIDANCE :]

            selected_style = next(
                (
                    candidate
                    for candidate in candidate_styles
                    if candidate not in recent_window
                ),
                None,
            )
            if not selected_style:
                selected_style = next(
                    (
                        candidate
                        for candidate in candidate_styles
                        if not recent_styles or candidate != recent_styles[-1]
                    ),
                    preferred_style,
                )

            chapter["opening_style"] = selected_style
            recent_styles.append(selected_style)

        return chapters

    def _unique_styles(self, styles: List[str]) -> List[str]:
        unique_styles: List[str] = []
        for style in styles:
            normalized = str(style).strip()
            if not normalized or normalized in unique_styles:
                continue
            unique_styles.append(normalized)
        return unique_styles

    def _resolve_opening_style(
        self,
        chapter_number: int,
        summary: str,
        key_events: List[str],
    ) -> str:
        joined = f"{summary} {'；'.join(key_events)}"
        if any(
            keyword in joined
            for keyword in [
                "争执",
                "质问",
                "对话",
                "谈判",
                "审讯",
                "对峙",
                "喝问",
                "盘问",
            ]
        ):
            return "dialogue_hook"
        if any(
            keyword in joined
            for keyword in [
                "追逐",
                "袭击",
                "坠落",
                "爆炸",
                "闯入",
                "逃离",
                "追杀",
                "逃窜",
                "走火入魔",
                "强行",
                "纵身",
            ]
        ):
            return "action_hook"
        if any(
            keyword in joined
            for keyword in [
                "余波",
                "之后",
                "残局",
                "代价",
                "后果",
                "侥幸",
                "未死",
                "幸存",
            ]
        ):
            return "aftermath_hook"
        if any(
            keyword in joined
            for keyword in ["发现", "异象", "秘密", "线索", "真相", "谜团"]
        ):
            return "mystery_reveal"

        return self.OPENING_STYLE_SEQUENCE[
            (max(chapter_number, 1) - 1) % len(self.OPENING_STYLE_SEQUENCE)
        ]
