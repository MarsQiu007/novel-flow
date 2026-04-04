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

    # Valid output
    valid_output = AgentOutput(
        success=True,
        data={
            "main_characters": [
                {"name": "主角", "profile": "详细设定..."}
            ],
            "supporting_characters": [],
            "relationships": "人物关系..."
        },
        quality_score=85
    )
    assert agent.validate(valid_output) is True

    # Invalid output - no main characters
    invalid_output = AgentOutput(
        success=True,
        data={
            "main_characters": [],
            "supporting_characters": [],
            "relationships": "test"
        },
        quality_score=85
    )
    assert agent.validate(invalid_output) is False


@pytest.mark.asyncio
async def test_character_agent_fallback():
    """Test CharacterAgent fallback strategy"""
    agent = CharacterAgent()

    assert agent.get_fallback_strategy() == "reduce_characters"