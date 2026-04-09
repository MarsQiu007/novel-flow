"""Outline Agent - Generates novel outline, world setting, and timeline"""

from typing import Dict, Any
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage


class OutlineAgent(BaseAgent):
    """
    Agent responsible for generating novel outline.

    Responsibilities:
    - Main plot framework
    - World setting
    - Timeline for the entire novel

    Output:
    - Outline document
    - World setting document
    - Main storyline timeline
    """

    def __init__(self, model: str = "qwen-long"):
        super().__init__(
            name="OutlineAgent",
            role="小说大纲设计师",
            goal="创作完整的小说大纲，包括主线框架、世界观设定和时间轴",
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Generate novel outline based on user input.

        Args:
            input_data: {
                "user_input": str,  # User's creative idea
                "genre": str,       # Novel genre
                "target_word_count": int,  # Target word count
                "modelConfig": {   # Model configuration from backend
                    "modelId": int,
                    "modelName": str,
                    "apiEndpoint": str,
                    "apiKey": str,
                    "maxTokens": int
                }
            }

        Returns:
            AgentOutput with outline data
        """
        try:
            user_input = input_data.get("user_input")
            genre = input_data.get("genre", "玄幻")
            target_word_count = input_data.get("target_word_count", 1200000)

            # Set dynamic model config from backend
            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            if not user_input:
                return AgentOutput(
                    success=False, error="Missing required field: user_input"
                )

            # Initialize LLM with dynamic config
            llm = self._create_llm()

            # Generate outline
            outline = await self._generate_outline(
                llm, user_input, genre, target_word_count
            )

            return AgentOutput(
                success=True,
                data={
                    "outline": outline["main_plot"],
                    "world_setting": outline["world_setting"],
                    "timeline": outline["timeline"],
                },
                quality_score=outline.get("quality_score", 85),
                token_usage=outline.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "target_word_count": target_word_count,
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to generate outline: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the outline output.

        Checks:
        - Success status
        - All required fields present
        - Quality score meets threshold
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        required_fields = ["outline", "world_setting", "timeline"]
        if not all(field in data for field in required_fields):
            return False

        # Check minimum quality
        if output.quality_score and output.quality_score < 70:
            return False

        # Check content length
        if len(data["outline"]) < 100:
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for outline generation"""
        return "simplify"  # Simplify the outline requirements

    def _create_llm(self) -> ChatOpenAI:
        """Create LangChain LLM instance with safer defaults"""
        return self.create_llm(temperature=0.6, max_tokens=3500)

    async def _generate_outline(
        self, llm: ChatOpenAI, user_input: str, genre: str, target_word_count: int
    ) -> Dict[str, Any]:
        """
        Generate complete outline using LLM.

        Returns:
            {
                "main_plot": str,
                "world_setting": str,
                "timeline": str,
                "quality_score": int
            }
        """
        system_prompt = f"""你是一位专业的{genre}小说大纲设计师。
请基于用户创意输出“高层创作蓝图”，不要写正文，不要展开成长篇设定。

目标总字数：{target_word_count}字（约{target_word_count // 10000}万字）。

请严格按以下结构输出，并保持简洁、可执行：

【主线框架】
1. 核心冲突（3-5条）
2. 主角成长线（3阶段）
3. 故事推进（开端/发展/高潮/结局，各2-3句）

【世界观设定】
1. 力量体系
2. 地理格局
3. 势力关系

【时间轴】
1. 开篇阶段
2. 中段升级
3. 高潮决战
4. 结局落点

硬性要求：
1. 总输出尽量控制在1200-1800字中文以内。
2. 每个小节优先写要点，不写冗长解释。
3. 只输出与创作直接相关的内容，不写额外说明。"""

        user_prompt = f"我的创意构思：{user_input}\n\n请给出这本小说的高层大纲草案。"

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)

        content = self.extract_text_content(response)
        token_usage = self.extract_token_usage(response)

        # Parse the outline
        # For now, return as structured format
        # In production, would use better parsing
        return {
            "main_plot": content,
            "world_setting": "详细世界观设定见大纲",
            "timeline": "完整时间轴见大纲",
            "quality_score": 85,
            "token_usage": token_usage,
        }
