"""Tests for CharacterAgent"""

import pytest
from agents.character_agent import CharacterAgent
from agents.base_agent import AgentOutput


@pytest.mark.asyncio
async def test_character_agent_initialization():
    """Test CharacterAgent initialization"""
    agent = CharacterAgent()

    assert agent.name == "CharacterAgent"
    assert agent.role == "小说人物设计师"
    assert agent.model == "qwen-max"


@pytest.mark.asyncio
async def test_character_agent_missing_outline():
    """Test CharacterAgent with missing outline"""
    agent = CharacterAgent()

    result = await agent.execute({})

    assert result.success is False
    assert "Missing required field" in result.error


@pytest.mark.asyncio
async def test_character_agent_validation():
    """Test CharacterAgent output validation"""
    agent = CharacterAgent()

    valid_output = AgentOutput(
        success=True,
        data={
            "protagonists": [{"name": "主角", "profile": "详细设定..."}],
            "main_characters": [],
            "supporting_characters": [],
            "antagonists": [],
            "relationships": [],
        },
        quality_score=85,
    )
    assert agent.validate(valid_output) is True

    invalid_output = AgentOutput(
        success=True,
        data={
            "protagonists": [],
            "main_characters": [],
            "supporting_characters": [],
            "antagonists": [],
            "relationships": [],
        },
        quality_score=85,
    )
    assert agent.validate(invalid_output) is False


@pytest.mark.asyncio
async def test_character_agent_fallback():
    """Test CharacterAgent fallback strategy"""
    agent = CharacterAgent()

    assert agent.get_fallback_strategy() == "reduce_characters"


class TestParseCharacterContent:
    """Tests for _parse_character_content method"""

    def test_parse_json_format(self):
        """Test parsing JSON format output"""
        agent = CharacterAgent()
        content = """```json
{
  "protagonists": [{"name": "林枫", "profile": "天赋异禀的少年"}],
  "main_characters": [{"name": "师尊", "profile": "导师"}],
  "supporting_characters": [{"name": "小师妹", "profile": "配角"}],
  "antagonists": [{"name": "反派", "profile": "反派头目"}],
  "relationships": [{"from": "林枫", "to": "师尊", "type": "师徒"}]
}
```"""

        result = agent._parse_character_content(content)

        assert len(result["protagonists"]) == 1
        assert result["protagonists"][0]["name"] == "林枫"
        assert len(result["main_characters"]) == 1
        assert len(result["supporting_characters"]) == 1
        assert len(result["antagonists"]) == 1

    def test_parse_chinese_markers(self):
        """Test parsing Chinese bracket markers"""
        agent = CharacterAgent()
        content = """【主角】
1. 林枫 - 天赋异禀的少年

【核心角色】
1. 师尊 - 导师角色

【反派】
1. 血无痕 - 宗主"""

        result = agent._parse_character_content(content)

        assert len(result["protagonists"]) >= 1 or len(result["main_characters"]) >= 1

    def test_parse_empty_content(self):
        """Test handling empty content"""
        agent = CharacterAgent()

        result = agent._parse_character_content("")

        assert result["protagonists"] == []
        assert result["main_characters"] == []
        assert result["supporting_characters"] == []
        assert result["antagonists"] == []

    def test_extract_json_from_code_block(self):
        """Test extracting JSON from markdown code block"""
        agent = CharacterAgent()
        content = """一些文字
```json
{"protagonists": [{"name": "测试角色"}]}
```
其他文字"""

        json_str = agent._extract_json(content)

        assert "protagonists" in json_str
        assert "测试角色" in json_str

    def test_extract_json_from_braces(self):
        """Test extracting JSON from raw braces"""
        agent = CharacterAgent()
        content = '一些文字 {"protagonists": [{"name": "角色"}]} 其他文字'

        json_str = agent._extract_json(content)

        assert "protagonists" in json_str
