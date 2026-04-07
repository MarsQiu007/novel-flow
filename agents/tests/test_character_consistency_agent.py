"""Tests for CharacterConsistencyAgent"""

import pytest
from conftest import make_fake_llm
from agents.character_consistency_agent import CharacterConsistencyAgent


def test_character_consistency_agent_initialization():
    """Test CharacterConsistencyAgent initialization"""
    agent = CharacterConsistencyAgent()

    assert agent.name == "CharacterConsistencyAgent"
    assert agent.role == "人物一致性检查师"
    assert agent.goal == "确保人物性格、行为和发展的一致性"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_character_consistency_agent_execute(monkeypatch):
    """Test CharacterConsistencyAgent execute method"""
    agent = CharacterConsistencyAgent()
    fake_llm = make_fake_llm(
        """{
  "consistency_report": {
    "personality_consistency": 84,
    "behavior_consistency": 80,
    "relationship_consistency": 79,
    "growth_coherence": 81,
    "overall_consistency": 81
  },
  "issues": [
    {
      "character": "配角",
      "type": "relationship_shift",
      "description": "配角对主角的态度转变略快，建议补充中间事件铺垫。",
      "severity": "medium"
    }
  ],
  "recommendations": [
    "补足配角态度转变前的关键互动场景。",
    "在主角重大决定前增加性格动机提示。"
  ]
}"""
    )
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    input_data = {
        "characters": [{"name": "主角"}, {"name": "配角"}],
        "content": "小说内容",
        "character_profiles": {},
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "consistency_report" in output.data
    assert "issues" in output.data
    assert "overall_score" in output.data
    assert output.quality_score == 81


@pytest.mark.asyncio
async def test_character_consistency_agent_execute_missing_characters():
    """Test CharacterConsistencyAgent execute with missing characters"""
    agent = CharacterConsistencyAgent()

    input_data = {"content": "小说内容"}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_character_consistency_agent_validate():
    """Test CharacterConsistencyAgent validate method"""
    agent = CharacterConsistencyAgent()

    from agents.base_agent import AgentOutput

    test_output = AgentOutput(
        success=True,
        data={
            "consistency_report": {"personality_consistency": 85},
            "overall_score": 81,
        },
    )

    assert agent.validate(test_output) is True

    # Invalid output
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False


def test_character_consistency_agent_fallback_strategy():
    """Test CharacterConsistencyAgent fallback strategy"""
    agent = CharacterConsistencyAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"
