"""Character Agent - Generates character profiles and relationships"""

import json
import re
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
            model=model,
        )

    async def execute(self, input_data: Dict[str, Any]) -> AgentOutput:
        try:
            outline = input_data.get("outline")
            world_setting = str(input_data.get("world_setting") or "")
            genre = str(input_data.get("genre", "玄幻") or "玄幻")

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            if not outline:
                return AgentOutput(
                    success=False, error="Missing required field: outline"
                )

            llm = self._create_llm()

            characters = await self._generate_characters(
                llm, outline, world_setting, genre
            )

            return AgentOutput(
                success=True,
                data={
                    "protagonists": characters["protagonists"],
                    "main_characters": characters["main_characters"],
                    "supporting_characters": characters["supporting_characters"],
                    "antagonists": characters["antagonists"],
                    "relationships": characters["relationships"],
                },
                quality_score=characters.get("quality_score", 85),
                metadata={
                    "model": self.model,
                    "genre": genre,
                    "character_count": sum(
                        [
                            len(characters["protagonists"]),
                            len(characters["main_characters"]),
                            len(characters["supporting_characters"]),
                            len(characters["antagonists"]),
                        ]
                    ),
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False, error=f"Failed to generate characters: {str(e)}"
            )

    def validate(self, output: AgentOutput) -> bool:
        if not output.success:
            return False

        data = output.data
        if not data:
            return False

        protagonists = data.get("protagonists", [])
        main_characters = data.get("main_characters", [])

        if not protagonists and not main_characters:
            return False

        if output.quality_score and output.quality_score < 70:
            return False

        return True

    def get_fallback_strategy(self) -> str:
        return "reduce_characters"

    def _create_llm(self) -> ChatOpenAI:
        return self.create_llm(temperature=0.8)

    async def _generate_characters(
        self, llm: ChatOpenAI, outline: str, world_setting: str, genre: str
    ) -> Dict[str, Any]:
        system_prompt = f"""你是一位专业的{genre}小说人物设计师。
你的任务是根据小说大纲和世界观设定，设计完整的人物体系。

请严格按照以下 JSON 格式输出：

```json
{{
  "protagonists": [
    {{
      "name": "角色姓名",
      "profile": "角色简介，包括年龄、性格、外貌、能力、目标、成长轨迹等",
      "growth_trajectory": "成长路线"
    }}
  ],
  "main_characters": [
    {{
      "name": "角色姓名",
      "profile": "角色简介",
      "character_type": "mentor|rival|love_interest|friend"
    }}
  ],
  "supporting_characters": [
    {{
      "name": "角色姓名",
      "profile": "简化的角色信息"
    }}
  ],
  "antagonists": [
    {{
      "name": "角色姓名",
      "profile": "反派角色简介"
    }}
  ],
  "relationships": [
    {{
      "from": "角色A",
      "to": "角色B",
      "type": "师徒|朋友|敌对|恋人|对手"
    }}
  ]
}}
```

要求：
1. 主角(protagonists): 1位核心主角
2. 核心角色(main_characters): 3-5位，包括导师、对手、感情线角色等
3. 配角(supporting_characters): 5-10位
4. 反派(antagonists): 1-3位主要反派
5. 性格鲜明，避免脸谱化
6. 符合{genre}类型特点
7. 与大纲情节紧密配合

只输出 JSON，不要有其他文字。"""

        user_prompt = f"""小说大纲：
{outline}

世界观设定：
{world_setting}

请设计这本小说的完整人物体系。"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)

        content = self.extract_text_content(response)
        token_usage = self.extract_token_usage(response)

        parsed = self._parse_character_content(content)

        return {
            "protagonists": parsed["protagonists"],
            "main_characters": parsed["main_characters"],
            "supporting_characters": parsed["supporting_characters"],
            "antagonists": parsed["antagonists"],
            "relationships": parsed["relationships"],
            "quality_score": 85,
            "token_usage": token_usage,
        }

    def _parse_character_content(self, content: str) -> Dict[str, Any]:
        result = {
            "protagonists": [],
            "main_characters": [],
            "supporting_characters": [],
            "antagonists": [],
            "relationships": [],
        }

        if not content:
            return result

        json_str = self._extract_json(content)
        if json_str:
            try:
                data = json.loads(json_str)
                result["protagonists"] = data.get("protagonists", []) or []
                result["main_characters"] = data.get("main_characters", []) or []
                result["supporting_characters"] = (
                    data.get("supporting_characters", []) or []
                )
                result["antagonists"] = data.get("antagonists", []) or []
                result["relationships"] = data.get("relationships", []) or []
                return result
            except (json.JSONDecodeError, ValueError):
                pass

        result["protagonists"] = self._extract_characters_by_marker(
            content,
            ["【主角】", "【主要角色】", "## 主角", "## 主要角色"],
            "protagonist",
        )
        result["main_characters"] = self._extract_characters_by_marker(
            content, ["【核心角色】", "## 核心角色"], "main"
        )
        result["supporting_characters"] = self._extract_characters_by_marker(
            content,
            ["【次要角色】", "【配角】", "## 次要角色", "## 配角"],
            "supporting",
        )
        result["antagonists"] = self._extract_characters_by_marker(
            content, ["【反派】", "【反派角色】", "## 反派"], "antagonist"
        )

        if not result["protagonists"] and not result["main_characters"]:
            lines = content.split("\n")
            for line in lines:
                line = line.strip()
                if line and (
                    line.startswith("1.")
                    or line.startswith("-")
                    or line.startswith("·")
                ):
                    name_match = re.search(
                        r'(?:姓名[：:]\s*)?["\']?([^"\'\n,，:：]{2,10})["\']?', line
                    )
                    if name_match:
                        result["protagonists"].append(
                            {"name": name_match.group(1).strip(), "profile": line}
                        )

        return result

    def _extract_json(self, content: str) -> str:
        json_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", content)
        if json_match:
            return json_match.group(1).strip()

        brace_start = content.find("{")
        brace_end = content.rfind("}")
        if brace_start != -1 and brace_end != -1 and brace_end > brace_start:
            return content[brace_start : brace_end + 1]

        return ""

    def _extract_characters_by_marker(
        self, content: str, markers: List[str], char_type: str
    ) -> List[Dict[str, Any]]:
        for marker in markers:
            pos = content.find(marker)
            if pos == -1:
                continue

            end_markers = ["【", "##"]
            end_pos = len(content)

            for em in end_markers:
                ep = content.find(em, pos + len(marker))
                if ep != -1 and ep < end_pos:
                    end_pos = ep

            section = content[pos:end_pos]
            characters = []
            lines = section.split("\n")

            current_char = None
            for line in lines:
                line = line.strip()
                if not line or line in markers:
                    continue

                if (
                    re.match(r"^\d+[\.\、]", line)
                    or line.startswith("-")
                    or line.startswith("·")
                ):
                    if current_char:
                        characters.append(current_char)

                    name_match = re.search(
                        r'(?:姓名[：:]\s*)?["\']?([^\s\n,，:：]{2,10})["\']?', line
                    )
                    if name_match:
                        current_char = {
                            "name": name_match.group(1).strip(),
                            "profile": line,
                            "character_type": char_type,
                        }
                    else:
                        current_char = None
                elif current_char:
                    current_char["profile"] = (
                        current_char.get("profile", "") + " " + line
                    ).strip()

            if current_char:
                characters.append(current_char)

            if characters:
                return characters

        return []
