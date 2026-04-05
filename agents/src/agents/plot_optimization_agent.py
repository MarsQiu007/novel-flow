"""Plot Optimization Agent - Optimizes plot coherence and pacing"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput


class PlotOptimizationAgent(BaseAgent):
    """
    Agent responsible for plot optimization.

    Responsibilities:
    - Analyze plot coherence
    - Improve pacing and rhythm
    - Ensure logical flow
    - Enhance dramatic tension

    Output:
    - Optimization suggestions
    - Improved plot structure
    - Quality metrics
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="PlotOptimizationAgent",
            role="情节优化师",
            goal="优化情节连贯性、节奏感和戏剧张力",
            model=model
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Optimize plot structure and pacing.

        Args:
            input_data: {
                "outline": str,  # Novel outline or chapter outline
                "genre": str,  # Novel genre
                "optimization_focus": str  # "coherence", "pacing", "tension"
            }

        Returns:
            AgentOutput with optimization suggestions
        """
        try:
            outline = input_data.get("outline")
            genre = input_data.get("genre", "玄幻")
            optimization_focus = input_data.get("optimization_focus", "all")

            if not outline:
                return AgentOutput(
                    success=False,
                    error="Missing required field: outline"
                )

            # Placeholder logic - provide generic optimization suggestions
            # In production, would use LLM for detailed analysis
            suggestions = [
                "增强开篇冲突吸引力",
                "优化中段节奏，避免拖沓",
                "强化高潮部分的戏剧张力",
                "确保情节转折合理自然"
            ]

            improvements = {
                "coherence_score": 80,
                "pacing_score": 75,
                "tension_score": 78,
                "overall_score": 77
            }

            return AgentOutput(
                success=True,
                data={
                    "optimized_outline": outline,  # Would contain optimized version
                    "suggestions": suggestions,
                    "improvements": improvements,
                    "focus": optimization_focus
                },
                quality_score=77,
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "optimization_focus": optimization_focus
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to optimize plot: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the plot optimization output.

        Checks:
        - Success status
        - Optimization data present
        - Quality scores within valid range
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "suggestions" not in data or "improvements" not in data:
            return False

        improvements = data["improvements"]
        for score in improvements.values():
            if not (0 <= score <= 100):
                return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for plot optimization"""
        return "skip"  # Skip optimization step if it fails