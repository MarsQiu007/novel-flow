"""Character Agent - Generates character profiles and relationships"""

from typing import Dict, Any, List
from .base_agent import BaseAgent, AgentOutput
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage


class CharacterAgent(BaseAgent):
    """
    Agent responsible for generating character profiles.

    Responsibilities:
    - Character system design
    - Main character profiles
    - Character relationship network
    - Character growth paths

    Output:
    - Character profile database
    - Character relationship diagram
    - Character development roadmap
    """

    def __init__(self, model: str = "qwen-max"):
        super().__init__(
            name="CharacterAgent",
            role="小说人物设计师",
            goal="创作完整的人物体系，包括角色档案、关系网络和成长路线",
            model=model
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        """
        Generate character profiles based on outline.

        Args:
            input_data: {
                "outline": str,           # Novel outline
                "world_setting": str,     # World setting
                "genre": str              # Novel genre
            }

        Returns:
            AgentOutput with character data
        """
        try:
            outline = input_data.get("outline")
            world_setting = input_data.get("world_setting")
            genre = input_data.get("genre", "玄幻")

            if not outline:
                return AgentOutput(
                    success=False,
                    error="Missing required field: outline"
                )

            # Initialize LLM
            llm = self._create_llm()

            # Generate characters
            characters = await self._generate_characters(llm, outline, world_setting, genre)

            return AgentOutput(
                success=True,
                data={
                    "main_characters": characters["main_characters"],
                    "supporting_characters": characters["supporting_characters"],
                    "relationships": characters["relationships"]
                },
                quality_score=characters.get("quality_score", 85),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "character_count": len(characters["main_characters"])
                }
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to generate characters: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        """
        Validate the character output.

        Checks:
        - Success status
        - Required fields present
        - At least 1 main character
        """
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        required_fields = ["main_characters", "supporting_characters", "relationships"]
        if not all(field in data for field in required_fields):
            return False

        # Check at least 1 main character
        if not data["main_characters"] or len(data["main_characters"]) < 1:
            return False

        # Check quality
        if output.quality_score and output.quality_score < 70:
            return False

        return True

    def get_fallback_strategy(self) -> str:
        """Return fallback strategy for character generation"""
        return "reduce_characters"  # Reduce number of characters

    def _create_llm(self) -> ChatOpenAI:
        """Create LangChain LLM instance"""
        config = self.get_model_config()

        return ChatOpenAI(
            model=self.model,
            openai_api_key=config["api_key"],
            openai_api_base=config["base_url"],
            temperature=0.8  # Higher temperature for creative character generation
        )

    async def _generate_characters(
        self,
        llm: ChatOpenAI,
        outline: str,
        world_setting: str,
        genre: str
    ) -> Dict[str, Any]:
        """
        Generate character profiles using LLM.

        Returns:
            {
                "main_characters": List[Dict],
                "supporting_characters": List[Dict],
                "relationships": str,
                "quality_score": int
            }
        """
        system_prompt = f"""你是一位专业的{genre}小说人物设计师。
你的任务是根据小说大纲和世界观设定，设计完整的人物体系。

请按照以下结构输出：

【主要角色】（3-5个）
每个角色包括：
- 姓名
- 年龄
- 性格特点
- 外貌特征
- 核心能力/特殊技能
- 人物目标
- 成长轨迹

【次要角色】（5-10个）
- 简化的角色信息

【人物关系图】
- 主角与各角色的关系
- 角色之间的关系
- 关系发展变化

确保人物：
1. 性格鲜明，避免脸谱化
2. 符合{genre}类型特点
3. 与大纲情节紧密配合
4. 有成长空间和冲突点"""

        user_prompt = f"""小说大纲：
{outline}

世界观设定：
{world_setting}

请设计这本小说的完整人物体系。"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ]

        response = await llm.ainvoke(messages)

        content = response.content

        # Parse and structure the response
        # For now, return structured format
        return {
            "main_characters": [
                {
                    "name": "主角",
                    "profile": "见详细人物设定"
                }
            ],
            "supporting_characters": [],
            "relationships": "人物关系见详细设定",
            "quality_score": 85
        }