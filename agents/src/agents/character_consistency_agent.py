"""Character Consistency Agent - Ensures character consistency throughout novel"""

import json
import re
from typing import Any, Dict

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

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
            model=model,
        )

    def _create_llm(self) -> ChatOpenAI:
        config = self.get_model_config()
        if not config.get("api_key"):
            raise ValueError(
                "API key not configured. Please configure the model in Settings UI before starting workflow."
            )
        if not config.get("base_url"):
            raise ValueError(
                "API endpoint not configured. Please configure the model in Settings UI before starting workflow."
            )
        if not config.get("model"):
            raise ValueError(
                "Model name not configured. Please configure the model in Settings UI before starting workflow."
            )
        return ChatOpenAI(
            model=self.model,
            openai_api_key=config["api_key"],
            openai_api_base=config["base_url"],
            temperature=0.3,
        )

    async def _analyze_consistency(
        self,
        llm: ChatOpenAI,
        characters: list,
        content: str,
        character_profiles: Dict[str, Any],
    ) -> Dict[str, Any]:
        character_contexts = []
        fallback_names = []

        for index, character in enumerate(characters, start=1):
            if isinstance(character, dict):
                char_name = str(character.get("name") or f"角色{index}")
                fallback_names.append(char_name)
                details = []
                for key, value in character.items():
                    if key == "name" or value in (None, "", [], {}):
                        continue
                    details.append(f"{key}: {value}")
                character_contexts.append(
                    f"- {char_name}\n  "
                    + ("\n  ".join(details) if details else "暂无详细设定")
                )
            else:
                char_name = str(character)
                fallback_names.append(char_name)
                character_contexts.append(
                    f"- {char_name}\n  仅提供了角色名称，未提供更多设定"
                )

        profile_context = "未提供额外人物档案。"
        if character_profiles:
            profile_lines = []
            for key, value in character_profiles.items():
                profile_lines.append(f"- {key}: {value}")
            profile_context = "\n".join(profile_lines)

        truncated_content = (content or "")[:5000]

        system_prompt = """你是一位专业的人物一致性检查师，专门审查长篇小说中人物设定与正文表现是否一致。

你的任务：
1. 对照人物设定、人物档案和正文内容，分析角色在性格、行为、关系、成长轨迹上的一致性。
2. 给出以下五项评分（0-100整数）：personality_consistency、behavior_consistency、relationship_consistency、growth_coherence、overall_consistency。
3. 识别具体不一致问题，每个问题必须包含：character、type、description、severity（仅允许 low / medium / high）。
4. 给出可执行的修正建议 recommendations。

请严格使用 JSON 输出，不要添加 JSON 之外的解释文字。输出结构如下：
{
  "consistency_report": {
    "personality_consistency": 0,
    "behavior_consistency": 0,
    "relationship_consistency": 0,
    "growth_coherence": 0,
    "overall_consistency": 0
  },
  "issues": [
    {
      "character": "角色名",
      "type": "问题类型",
      "description": "具体问题描述",
      "severity": "low"
    }
  ],
  "recommendations": ["建议1", "建议2"]
}

如果正文信息不足，也要基于已有信息做谨慎判断，并给出保守评分与建议。"""

        user_prompt = f"""【人物列表】
{chr(10).join(character_contexts) if character_contexts else "未提供人物信息"}

【人物档案】
{profile_context}

【待分析正文】
{truncated_content if truncated_content else "未提供正文内容"}

请输出人物一致性分析 JSON。"""

        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]

        response = await llm.ainvoke(messages)

        token_usage = 0
        if hasattr(response, "response_metadata"):
            usage = response.response_metadata.get("token_usage", {})
            token_usage = usage.get("total_tokens", 0)

        response_content = response.content
        if isinstance(response_content, list):
            response_text = "\n".join(
                item.get("text", str(item)) if isinstance(item, dict) else str(item)
                for item in response_content
            )
        else:
            response_text = str(response_content)

        parsed_data = None
        json_match = re.search(r"```json\s*(\{.*?\})\s*```", response_text, re.DOTALL)
        candidate_json = json_match.group(1) if json_match else response_text.strip()

        try:
            parsed_data = json.loads(candidate_json)
        except json.JSONDecodeError:
            brace_match = re.search(r"(\{.*\})", response_text, re.DOTALL)
            if brace_match:
                try:
                    parsed_data = json.loads(brace_match.group(1))
                except json.JSONDecodeError:
                    parsed_data = None

        default_scores = {
            "personality_consistency": 75,
            "behavior_consistency": 75,
            "relationship_consistency": 75,
            "growth_coherence": 75,
            "overall_consistency": 75,
        }

        consistency_report = default_scores.copy()
        if isinstance(parsed_data, dict):
            report_data = parsed_data.get("consistency_report", parsed_data)
            if isinstance(report_data, dict):
                for key in default_scores:
                    value = report_data.get(key, default_scores[key])
                    try:
                        numeric_value = int(float(value))
                    except (TypeError, ValueError):
                        numeric_value = default_scores[key]
                    consistency_report[key] = max(0, min(100, numeric_value))

        issues = []
        raw_issues = (
            parsed_data.get("issues", []) if isinstance(parsed_data, dict) else []
        )
        if isinstance(raw_issues, list):
            for issue in raw_issues:
                if not isinstance(issue, dict):
                    continue
                severity = str(issue.get("severity", "medium")).lower()
                if severity not in {"low", "medium", "high"}:
                    severity = "medium"
                issues.append(
                    {
                        "character": str(issue.get("character", "未知角色")),
                        "type": str(issue.get("type", "consistency_issue")),
                        "description": str(
                            issue.get("description", "存在待确认的人物一致性问题")
                        ),
                        "severity": severity,
                    }
                )

        if not issues:
            for char_name in fallback_names:
                issues.append(
                    {
                        "character": char_name,
                        "type": "potential_inconsistency",
                        "description": "未能从模型响应中稳定提取详细问题，建议人工复核该角色在正文中的表现与设定是否一致。",
                        "severity": "low",
                    }
                )

        recommendations = []
        raw_recommendations = (
            parsed_data.get("recommendations", [])
            if isinstance(parsed_data, dict)
            else []
        )
        if isinstance(raw_recommendations, list):
            recommendations = [
                str(item).strip() for item in raw_recommendations if str(item).strip()
            ]
        elif isinstance(raw_recommendations, str):
            recommendations = [
                line.strip("-•  \t")
                for line in raw_recommendations.splitlines()
                if line.strip()
            ]

        if not recommendations:
            recommendations = [
                "回查人物初始设定，逐段核对关键情节中的性格与动机表现。",
                "统一人物关系变化的触发事件，避免情感和立场突变。",
                "补充角色成长转折的铺垫，使行为变化更具因果逻辑。",
            ]

        return {
            "consistency_report": consistency_report,
            "issues": issues,
            "recommendations": recommendations,
            "token_usage": token_usage,
        }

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
                    success=False, error="Missing required field: characters"
                )

            model_config = input_data.get("modelConfig")
            if model_config:
                self.set_model_config(model_config)

            llm = self._create_llm()
            result = await self._analyze_consistency(
                llm, characters, content, character_profiles
            )
            consistency_report = result["consistency_report"]
            issues = result["issues"]
            recommendations = result["recommendations"]

            return AgentOutput(
                success=True,
                data={
                    "consistency_report": consistency_report,
                    "issues": issues,
                    "recommendations": recommendations,
                    "characters_analyzed": len(characters),
                    "overall_score": consistency_report["overall_consistency"],
                },
                quality_score=consistency_report["overall_consistency"],
                token_usage=result.get("token_usage", 0),
                metadata={
                    "model": self.model,
                    "character_count": len(characters),
                    "content_length": len(content) if content else 0,
                },
            )

        except Exception as e:
            return AgentOutput(
                success=False,
                error=f"Failed to analyze character consistency: {str(e)}",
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
