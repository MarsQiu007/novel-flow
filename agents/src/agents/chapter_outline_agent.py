"""Chapter Outline Agent - Generates chapter-level planning for volumes"""

from typing import Dict, Any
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
            model=model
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
                    success=False,
                    error="Missing required field: volume_outline"
                )

            # Placeholder logic - divide into 20 chapters
            # In production, would use LLM for detailed planning
            chapter_count = 20
            words_per_chapter = word_count // chapter_count

            chapters = []
            for i in range(chapter_count):
                chapters.append({
                    "chapter_number": i + 1,
                    "title": f"第{i+1}章",
                    "word_count": words_per_chapter,
                    "summary": f"第{volume_number}卷第{i+1}章情节待详细规划",
                    "key_events": ["事件待规划"]
                })

            return AgentOutput(
                success=True,
                data={
                    "volume_number": volume_number,
                    "chapter_count": chapter_count,
                    "chapters": chapters,
                    "total_word_count": word_count
                },
                quality_score=75,
                metadata={
                    "model": self.model,
                    "words_per_chapter": words_per_chapter
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to generate chapter outline: {str(e)}"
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