"""Style Consistency Agent - Ensures consistent writing style throughout novel"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput


class StyleConsistencyAgent(BaseAgent):
    """
    Agent responsible for style consistency.

    Responsibilities:
    - Analyze writing style patterns
    - Ensure consistent tone and voice
    - Maintain genre-appropriate style
    - Check language consistency

    Output:
    - Style analysis
    - Consistency report
    - Style guidelines
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="StyleConsistencyAgent",
            role="文风统一师",
            goal="确保全文写作风格一致，保持基调统一",
            model=model
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Analyze and ensure style consistency.

        Args:
            input_data: {
                "content": str,  # Content to analyze
                "genre": str,  # Novel genre
                "style_guide": str  # Optional style guide
            }

        Returns:
            AgentOutput with style consistency analysis
        """
        try:
            content = input_data.get("content")
            genre = input_data.get("genre", "玄幻")
            style_guide = input_data.get("style_guide", "")

            if not content:
                return AgentOutput(
                    success=False,
                    error="Missing required field: content"
                )

            # Placeholder logic - provide generic style analysis
            # In production, would use LLM for detailed analysis
            style_analysis = {
                "tone_consistency": 82,
                "voice_consistency": 78,
                "language_consistency": 85,
                "genre_appropriateness": 88,
                "overall_consistency": 83
            }

            recommendations = [
                "保持叙述视角一致性",
                "统一人物对话风格",
                "确保描写手法统一",
                "注意用词风格的连贯性"
            ]

            return AgentOutput(
                success=True,
                data={
                    "style_analysis": style_analysis,
                    "recommendations": recommendations,
                    "style_guide": style_guide or f"{genre}类型小说推荐文风指南",
                    "consistency_score": style_analysis["overall_consistency"]
                },
                quality_score=83,
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "content_length": len(content)
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to analyze style consistency: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the style consistency output.

        Checks:
        - Success status
        - Style analysis present
        - Consistency scores within valid range
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "style_analysis" not in data or "consistency_score" not in data:
            return False

        consistency_score = data["consistency_score"]
        if not (0 <= consistency_score <= 100):
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for style consistency check"""
        return "skip"  # Skip style check if it fails