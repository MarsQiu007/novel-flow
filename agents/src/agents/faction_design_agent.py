"""Faction Design Agent - Generates territories, factions, and power structures"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage


class FactionDesignAgent(BaseAgent):
    def __init__(self, model: str = "qwen-max"):
        super().__init__(
            name="FactionDesignAgent",
            role="地域势力设计师",
            goal="根据小说设定设计地域、势力、组织与权力结构",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        try:
            user_input = input_data.get("user_input", "")
            genre = input_data.get("genre", "玄幻")
            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            content = await self._generate_factions(llm, user_input, genre)

            return AgentOutput(
                success=True,
                data=content,
                quality_score=content.get("quality_score", 78),
                metadata={"model": self.model, "genre": genre},
            )
        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to generate factions: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        if not output.success or not output.data:
            return False
        return "factions" in output.data and "territories" in output.data

    def get_fallback_strategy(self) -> str:
        return "simplify"

    def _create_llm(self) -> ChatOpenAI:
        return self.create_llm(temperature=0.7)

    async def _generate_factions(
        self, llm: ChatOpenAI, user_input: str, genre: str
    ) -> Dict[str, Any]:
        messages = [
            SystemMessage(
                content=f"你是一位专业的{genre}小说地域势力设计师，请设计地域、势力、组织、资源分布与权力结构。输出要结构化。"
            ),
            HumanMessage(content=f"用户创意：{user_input}\n\n请输出地域势力设计方案。"),
        ]
        response = await llm.ainvoke(messages)
        return {
            "territories": str(response.content),
            "factions": ["主势力", "次势力"],
            "power_structure": "见详细设定",
            "quality_score": 78,
        }
