"""Volume Outline Agent - Generates volume-level planning for novels"""

import re
from typing import Any, Dict

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

from .base_agent import BaseAgent, AgentOutput


class VolumeOutlineAgent(BaseAgent):
    """
    Agent responsible for volume-level planning.

    Responsibilities:
    - Divide novel into volumes
    - Plan volume-level story arcs
    - Ensure balanced pacing across volumes

    Output:
    - Volume count
    - Volume outlines
    - Story arc for each volume
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="VolumeOutlineAgent",
            role="卷级规划师",
            goal="将小说大纲划分为多个卷，规划每卷的故事弧线和节奏",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Generate volume-level outline.

        Args:
            input_data: {
                "outline": str,  # Main novel outline
                "target_word_count": int,  # Total target word count
                "genre": str  # Novel genre
            }

        Returns:
            AgentOutput with volume planning data
        """
        try:
            outline = input_data.get("outline")
            target_word_count = input_data.get("target_word_count", 1200000)
            genre = input_data.get("genre", "玄幻")

            if not outline:
                return AgentOutput(
                    success=False, error="Missing required field: outline"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            result = await self._generate_volumes(
                llm, outline, target_word_count, genre
            )

            volume_count = result.get("volume_count", 0)
            volumes = result.get("volumes", [])
            words_per_volume = target_word_count // max(volume_count, 1)

            return AgentOutput(
                success=True,
                data={
                    "volume_count": volume_count,
                    "volumes": volumes,
                    "total_word_count": target_word_count,
                },
                quality_score=result.get("quality_score", 80),
                token_usage=result.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "words_per_volume": words_per_volume,
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to generate volume outline: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the volume outline output.

        Checks:
        - Success status
        - Volume data present
        - At least one volume
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "volume_count" not in data or "volumes" not in data:
            return False

        if data["volume_count"] < 1:
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for volume planning"""
        return "simplify"  # Use simpler volume structure

    def _create_llm(self) -> ChatOpenAI:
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

    async def _generate_volumes(
        self,
        llm: ChatOpenAI,
        outline: str,
        target_word_count: int,
        genre: str,
    ) -> Dict[str, Any]:
        system_prompt = f"""你是一位专业的{genre}小说卷级规划师。
你的任务是分析整本小说大纲，并将其拆分为适合连载与阅读节奏的多个卷。

请严格遵循以下要求：
1. 先整体分析故事主线、阶段性冲突、角色成长和世界观推进。
2. 将故事划分为若干卷，保证每卷都有明确的阶段目标、核心矛盾和情绪递进。
3. 对每一卷都提供：卷名、摘要（详细故事弧）、字数建议。
4. 划分时要兼顾节奏推进、高潮分布、伏笔回收和{genre}类型惯例。
5. 输出必须清晰结构化，尽量使用以下格式：

【第1卷】卷名
摘要：...
字数：...
故事弧线：...

【第2卷】卷名
摘要：...
字数：...
故事弧线：...

注意：
- 总字数目标约为{target_word_count}字。
- 每卷摘要要具体，不要只写一句空泛描述。
- 允许根据故事复杂度决定卷数，但卷数必须合理。"""

        user_prompt = f"""小说类型：{genre}
目标总字数：{target_word_count}字

小说大纲如下：
{outline}

请基于以上内容完成卷级规划，并输出结构化结果。"""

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

        raw_content = response.content
        if isinstance(raw_content, str):
            content = raw_content
        elif isinstance(raw_content, list):
            content = "\n".join(
                item.get("text", str(item)) if isinstance(item, dict) else str(item)
                for item in raw_content
            )
        else:
            content = str(raw_content)

        volumes = self._parse_volumes(content, target_word_count)

        return {
            "volumes": volumes,
            "volume_count": len(volumes),
            "token_usage": token_usage,
            "quality_score": 80,
        }

    def _parse_volumes(
        self, content: str, target_word_count: int
    ) -> list[Dict[str, Any]]:
        header_pattern = re.compile(
            r"^\s*【?\s*第\s*(?:[0-9一二三四五六七八九十百千万两零〇]+)\s*卷\s*】?\s*(.*)$",
            re.MULTILINE,
        )
        matches = list(header_pattern.finditer(content))

        if not matches:
            return [
                {
                    "volume_number": 1,
                    "title": "第1卷",
                    "word_count": target_word_count,
                    "summary": content.strip()
                    or "卷级规划生成失败，使用整体摘要作为单卷规划。",
                }
            ]

        parsed_volumes = []
        raw_word_counts = []

        for index, match in enumerate(matches, start=1):
            start = match.start()
            end = matches[index].start() if index < len(matches) else len(content)
            block = content[start:end].strip()
            lines = [line.strip() for line in block.splitlines() if line.strip()]
            if not lines:
                continue

            header_line = lines[0]
            header_title = match.group(1).strip("：: -—")
            title = header_title or f"第{index}卷"
            summary_parts = []
            parsed_word_count = None

            for line in lines[1:]:
                normalized_line = line.lstrip("-•* ")
                if normalized_line.startswith(("标题：", "标题:", "卷名：", "卷名:")):
                    title = (
                        normalized_line.split("：", 1)[1].strip()
                        if "：" in normalized_line
                        else normalized_line.split(":", 1)[1].strip()
                    )
                    continue

                if any(
                    keyword in normalized_line
                    for keyword in (
                        "字数：",
                        "字数:",
                        "建议字数：",
                        "建议字数:",
                        "预计字数：",
                        "预计字数:",
                    )
                ):
                    parsed_word_count = self._extract_word_count(normalized_line)
                    continue

                if normalized_line.startswith(
                    (
                        "摘要：",
                        "摘要:",
                        "故事弧线：",
                        "故事弧线:",
                        "内容概要：",
                        "内容概要:",
                        "主线：",
                        "主线:",
                    )
                ):
                    summary_parts.append(
                        normalized_line.split("：", 1)[1].strip()
                        if "：" in normalized_line
                        else normalized_line.split(":", 1)[1].strip()
                    )
                    continue

                if normalized_line != header_line:
                    summary_parts.append(normalized_line)

            summary = "\n".join(part for part in summary_parts if part).strip()
            if not summary:
                summary = block

            parsed_volumes.append(
                {
                    "volume_number": index,
                    "title": title or f"第{index}卷",
                    "word_count": 0,
                    "summary": summary,
                }
            )
            raw_word_counts.append(parsed_word_count or 0)

        if not parsed_volumes:
            return [
                {
                    "volume_number": 1,
                    "title": "第1卷",
                    "word_count": target_word_count,
                    "summary": content.strip()
                    or "卷级规划生成失败，使用整体摘要作为单卷规划。",
                }
            ]

        normalized_word_counts = self._normalize_word_counts(
            raw_word_counts, target_word_count
        )
        for volume, word_count in zip(parsed_volumes, normalized_word_counts):
            volume["word_count"] = word_count

        return parsed_volumes

    def _extract_word_count(self, text: str) -> int:
        match = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*(万)?\s*字?", text)
        if not match:
            return 0

        value = float(match.group(1))
        if match.group(2):
            value *= 10000

        return int(value)

    def _normalize_word_counts(
        self, raw_word_counts: list[int], target_word_count: int
    ) -> list[int]:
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
