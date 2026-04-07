"""Reader Agent - Evaluates novel from reader's perspective"""

import re
from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage


class ReaderAgent(BaseAgent):
    """
    Agent responsible for reader evaluation.

    Responsibilities:
    - Evaluate reader engagement
    - Assess readability and accessibility
    - Analyze emotional impact
    - Check genre convention satisfaction

    Output:
    - Reader experience score
    - Engagement analysis
    - Improvement suggestions
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="ReaderAgent",
            role="读者视角评估师",
            goal="从读者角度评估小说的可读性、吸引力和情感共鸣",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Evaluate content from reader's perspective.

        Args:
            input_data: {
                "content": str,  # Content to evaluate
                "genre": str,  # Novel genre
                "target_audience": str,  # Target reader group
                "evaluation_aspects": list  # Aspects to evaluate
            }

        Returns:
            AgentOutput with reader evaluation
        """
        try:
            content = input_data.get("content")
            genre = input_data.get("genre", "玄幻")
            target_audience = input_data.get("target_audience", "成年读者")
            evaluation_aspects = input_data.get(
                "evaluation_aspects", ["engagement", "readability", "emotion"]
            )

            if not content:
                return AgentOutput(
                    success=False, error="Missing required field: content"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            result = await self._evaluate_content(
                llm, content, genre, target_audience, evaluation_aspects
            )
            evaluation = result["evaluation"]
            strengths = result["strengths"]
            weaknesses = result["weaknesses"]
            suggestions = result["suggestions"]

            return AgentOutput(
                success=True,
                data={
                    "evaluation": evaluation,
                    "strengths": strengths,
                    "weaknesses": weaknesses,
                    "suggestions": suggestions,
                    "target_audience": target_audience,
                    "genre": genre,
                    "overall_score": evaluation["overall_score"],
                },
                quality_score=evaluation["overall_score"],
                token_usage=result.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "content_length": len(content),
                    "evaluation_aspects": evaluation_aspects,
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to evaluate from reader perspective: {str(e)}",
            )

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
            temperature=0.3,
            openai_api_key=config["api_key"],
            openai_api_base=config["base_url"],
        )

    async def _evaluate_content(
        self,
        llm: ChatOpenAI,
        content: str,
        genre: str,
        target_audience: str,
        evaluation_aspects: list,
    ) -> Dict[str, Any]:

        def clamp_score(value: int) -> int:
            return max(0, min(100, int(value)))

        def clean_item(text: str) -> str:
            cleaned = re.sub(
                r"^\s*(?:[-*•]|\d+[.、)]|[（(]?\d+[）)])\s*", "", text.strip()
            )
            return cleaned.strip(" -•*\t")

        def detect_section(line: str) -> str | None:
            normalized = line.strip().replace("：", ":")
            normalized = normalized.strip("【】[]#*- ")
            header = normalized.split(":", 1)[0].strip().lower()
            section_aliases = {
                "strengths": ["优点", "亮点", "长处", "strengths"],
                "weaknesses": ["不足", "缺点", "问题", "弱点", "weaknesses"],
                "suggestions": [
                    "建议",
                    "改进建议",
                    "优化建议",
                    "recommendations",
                    "suggestions",
                ],
            }
            for section, aliases in section_aliases.items():
                if header in aliases:
                    return section
            return None

        default_evaluation = {
            "engagement": 75,
            "readability": 75,
            "emotion": 75,
            "pacing": 75,
            "genre_satisfaction": 75,
            "overall_score": 75,
        }

        aspect_labels = {
            "engagement": "吸引力",
            "readability": "可读性",
            "emotion": "情感共鸣",
            "pacing": "节奏感",
            "genre_satisfaction": "类型满足度",
            "overall_score": "整体评分",
        }
        normalized_aspects = [
            str(aspect_labels.get(aspect, aspect)) for aspect in evaluation_aspects
        ]
        focus_aspects = (
            "、".join(normalized_aspects)
            if evaluation_aspects
            else "吸引力、可读性、情感共鸣"
        )

        content_excerpt = content[:5000]

        system_prompt = f"""你是一位专业的读者视角评估师和资深文学评论人，擅长从普通读者的真实阅读体验出发分析小说内容。

请站在“{target_audience}”的阅读立场，结合“{genre}”类型惯例，对内容进行客观、具体、可执行的评估。

请重点评估：{focus_aspects}。

你必须完成以下任务：
1. 从读者视角评价内容的吸引力、可读性、情感共鸣、节奏感、类型满足度、整体评分。
2. 每项评分必须为0-100的整数。
3. 总结最能打动读者的优点。
4. 指出最可能导致读者流失的问题。
5. 提供可执行、可落地的优化建议。
6. 评估时必须考虑目标读者预期与{genre}类型惯例。

请严格使用以下结构输出，不要添加多余前言：
【评分】
吸引力:X
可读性:X
情感共鸣:X
节奏感:X
类型满足度:X
整体评分:X

【优点】
1. ...
2. ...

【不足】
1. ...
2. ...

【建议】
1. ...
2. ..."""

        user_prompt = f"""请从读者角度评估以下小说内容。

类型：{genre}
目标读者：{target_audience}
重点评估维度：{focus_aspects}

待评估内容（如内容较长，已截取前5000字）：
{content_excerpt}"""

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
            response_text = raw_content
        elif isinstance(raw_content, list):
            content_parts = []
            for item in raw_content:
                if isinstance(item, str):
                    content_parts.append(item)
                elif isinstance(item, dict):
                    content_parts.append(
                        str(item.get("text") or item.get("content") or "")
                    )
            response_text = "\n".join(content_parts).strip()
        else:
            response_text = str(raw_content)

        score_patterns = {
            "engagement": ["吸引力", "参与感", "engagement"],
            "readability": ["可读性", "阅读流畅度", "readability"],
            "emotion": ["情感共鸣", "情绪感染力", "emotion"],
            "pacing": ["节奏感", "节奏", "pacing"],
            "genre_satisfaction": [
                "类型满足度",
                "类型契合度",
                "genre_satisfaction",
                "genre satisfaction",
            ],
            "overall_score": [
                "整体评分",
                "总体评分",
                "综合评分",
                "总评分",
                "总分",
                "overall_score",
                "overall score",
            ],
        }

        parsed_scores: Dict[str, int] = {}
        for key, labels in score_patterns.items():
            for label in labels:
                match = re.search(
                    rf"{re.escape(label)}\s*[:：]\s*(\d{{1,3}})",
                    response_text,
                    re.IGNORECASE,
                )
                if match:
                    parsed_scores[key] = clamp_score(int(match.group(1)))
                    break

        evaluation = default_evaluation.copy()
        if len(parsed_scores) == len(default_evaluation):
            evaluation = {
                key: clamp_score(parsed_scores[key]) for key in default_evaluation
            }

        sections = {
            "strengths": [],
            "weaknesses": [],
            "suggestions": [],
        }
        current_section = None
        for raw_line in response_text.splitlines():
            line = raw_line.strip()
            if not line:
                continue

            section_name = detect_section(line)
            if section_name:
                current_section = section_name
                continue

            if re.search(
                r"^(吸引力|可读性|情感共鸣|节奏感|类型满足度|整体评分|总体评分|综合评分|总评分|总分)\s*[:：]",
                line,
            ):
                continue

            if current_section in sections:
                item = clean_item(line)
                if item:
                    sections[current_section].append(item)

        fallback_lines = []
        for raw_line in response_text.splitlines():
            line = raw_line.strip()
            if not line or detect_section(line):
                continue
            if re.search(
                r"^(吸引力|可读性|情感共鸣|节奏感|类型满足度|整体评分|总体评分|综合评分|总评分|总分)\s*[:：]",
                line,
            ):
                continue
            item = clean_item(line)
            if item:
                fallback_lines.append(item)

        strengths = (
            sections["strengths"]
            or fallback_lines[:3]
            or ["整体具备一定阅读吸引力，但需要更明确的读者亮点分析。"]
        )
        weaknesses = (
            sections["weaknesses"]
            or fallback_lines[3:6]
            or fallback_lines[:3]
            or ["当前反馈中未能稳定提炼出明确短板，建议补充更具体的读者问题定位。"]
        )
        suggestions = (
            sections["suggestions"]
            or fallback_lines[6:9]
            or fallback_lines[:3]
            or ["建议结合目标读者反馈进一步细化剧情、情绪与节奏的优化方向。"]
        )

        return {
            "evaluation": evaluation,
            "strengths": strengths,
            "weaknesses": weaknesses,
            "suggestions": suggestions,
            "token_usage": token_usage,
        }

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the reader evaluation output.

        Checks:
        - Success status
        - Evaluation data present
        - Scores within valid range
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "evaluation" not in data or "overall_score" not in data:
            return False

        evaluation = data["evaluation"]
        for score in evaluation.values():
            if not (0 <= score <= 100):
                return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for reader evaluation"""
        return "skip"  # Skip reader evaluation if it fails
