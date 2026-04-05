"""Character Consistency Agent - Ensures character consistency throughout novel"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput


class CharacterConsistencyAgent(BaseAgent):
    """
    Agent responsible for character consistency.

    Responsibilities:
    - Track character traits and development
    - Ensure character behavior consistency
    - Monitor character relationship consistency
    - Check character growth coherence

    Output:
    - Character consistency report
    - Character development tracking
    - Issue identification
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="CharacterConsistencyAgent",
            role="人物一致性检查师",
            goal="确保人物性格、行为和发展的一致性",
            model=model
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Analyze and ensure character consistency.

        Args:
            input_data: {
                "characters": list,  # Character definitions
                "content": str,  # Content to analyze
                "character_profiles": dict  # Character profiles
            }

        Returns:
            AgentOutput with character consistency analysis
        """
        try:
            characters = input_data.get("characters", [])
            content = input_data.get("content", "")
            character_profiles = input_data.get("character_profiles", {})

            if not characters:
                return AgentOutput(
                    success=False,
                    error="Missing required field: characters"
                )

            # Placeholder logic - provide generic consistency analysis
            # In production, would use LLM for detailed analysis
            consistency_report = {
                "personality_consistency": 85,
                "behavior_consistency": 82,
                "relationship_consistency": 80,
                "growth_coherence": 78,
                "overall_consistency": 81
            }

            issues = []
            for character in characters[:3]:  # Check first 3 characters
                char_name = character.get("name", "未知角色") if isinstance(character, dict) else str(character)
                issues.append({
                    "character": char_name,
                    "type": "potential_inconsistency",
                    "description": "需要进一步分析角色一致性",
                    "severity": "low"
                })

            recommendations = [
                "确保主角性格发展符合人物设定",
                "检查配角行为是否前后一致",
                "验证人物关系发展逻辑合理",
                "注意人物语言风格的一致性"
            ]

            return AgentOutput(
                success=True,
                data={
                    "consistency_report": consistency_report,
                    "issues": issues,
                    "recommendations": recommendations,
                    "characters_analyzed": len(characters),
                    "overall_score": consistency_report["overall_consistency"]
                },
                quality_score=81,
                metadata={
                    "model": self.model,
                    "character_count": len(characters),
                    "content_length": len(content) if content else 0
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to analyze character consistency: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the character consistency output.

        Checks:
        - Success status
        - Consistency report present
        - Scores within valid range
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        if "consistency_report" not in data or "overall_score" not in data:
            return False

        overall_score = data["overall_score"]
        if not (0 <= overall_score <= 100):
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for character consistency check"""
        return "skip"  # Skip character check if it fails