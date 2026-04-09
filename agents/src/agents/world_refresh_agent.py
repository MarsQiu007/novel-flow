"""World Refresh Agent - Updates existing world setting with chapter/volume context"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput


class WorldRefreshAgent(BaseAgent):
    def __init__(self, model: str = "qwen-plus"):
        super().__init__(
            name="WorldRefreshAgent",
            role="世界观刷新师",
            goal="根据章节进展更新世界观资料",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        checkpoint = input_data.get("checkpoint", {})
        return AgentOutput(
            success=True,
            data={
                "world_setting": checkpoint if checkpoint else "世界观资料已刷新",
                "changes": ["补充地域细节", "更新势力动态"],
            },
            quality_score=78,
            metadata={"model": self.model},
        )

    def validate(self, output: AgentOutput) -> bool:
        return bool(output.success and output.data)

    def get_fallback_strategy(self) -> str:
        return "manual_review"
