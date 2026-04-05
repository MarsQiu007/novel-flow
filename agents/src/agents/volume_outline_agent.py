"""Volume Outline Agent - Generates volume-level planning for novels"""

from typing import Dict, Any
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
            model=model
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

            if not outline:
                return AgentOutput(
                    success=False,
                    error="Missing required field: outline"
                )

            # Placeholder logic - divide into 4 volumes
            # In production, would use LLM to analyze and plan
            volume_count = 4
            words_per_volume = target_word_count // volume_count

            volumes = []
            for i in range(volume_count):
                volumes.append({
                    "volume_number": i + 1,
                    "title": f"第{i+1}卷",
                    "word_count": words_per_volume,
                    "summary": f"第{i+1}卷的故事弧线待详细规划"
                })

            return AgentOutput(
                success=True,
                data={
                    "volume_count": volume_count,
                    "volumes": volumes,
                    "total_word_count": target_word_count
                },
                quality_score=75,
                metadata={
                    "model": self.model,
                    "words_per_volume": words_per_volume
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to generate volume outline: {str(e)}"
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