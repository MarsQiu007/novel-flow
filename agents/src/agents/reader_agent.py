"""Reader Agent - Evaluates novel from reader's perspective"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput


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
            model=model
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
            evaluation_aspects = input_data.get("evaluation_aspects", ["engagement", "readability", "emotion"])

            if not content:
                return AgentOutput(
                    success=False,
                    error="Missing required field: content"
                )

            # Placeholder logic - provide generic reader evaluation
            # In production, would use LLM for detailed analysis
            evaluation = {
                "engagement": 80,  # 吸引力
                "readability": 85,  # 可读性
                "emotion": 75,  # 情感共鸣
                "pacing": 78,  # 节奏感
                "genre_satisfaction": 82,  # 类型满足度
                "overall_score": 80
            }

            strengths = [
                "开篇吸引人，能快速抓住读者注意力",
                "情节发展节奏较为合理",
                "符合目标读者群体的阅读期待"
            ]

            weaknesses = [
                "部分段落描写可以更加生动",
                "情感张力可以进一步强化",
                "高潮部分的戏剧冲突可以更加激烈"
            ]

            suggestions = [
                "增强开篇冲突的吸引力",
                "优化中段节奏，避免拖沓",
                "强化高潮部分的戏剧张力",
                "增加情感共鸣点"
            ]

            return AgentOutput(
                success=True,
                data={
                    "evaluation": evaluation,
                    "strengths": strengths,
                    "weaknesses": weaknesses,
                    "suggestions": suggestions,
                    "target_audience": target_audience,
                    "genre": genre,
                    "overall_score": evaluation["overall_score"]
                },
                quality_score=80,
                metadata={
                    "model": self.model,
                    "content_length": len(content),
                    "evaluation_aspects": evaluation_aspects
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to evaluate from reader perspective: {str(e)}"
            )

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