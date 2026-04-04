"""Tests for OutlineAgent"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from agents.outline_agent import OutlineAgent
from agents.base_agent import AgentOutput


@pytest.mark.asyncio
async def test_outline_agent_initialization():
    """Test OutlineAgent initialization"""
    agent = OutlineAgent()

    assert agent.name == "OutlineAgent"
    assert agent.role == "小说大纲设计师"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_outline_agent_missing_input():
    """Test OutlineAgent with missing input"""
    agent = OutlineAgent()

    result = await agent.execute({})

    assert result.success is False
    assert "Missing required field" in result.error


@pytest.mark.asyncio
async def test_outline_agent_validation():
    """Test OutlineAgent output validation"""
    agent = OutlineAgent()

    # Valid output
    valid_output = AgentOutput(
        success=True,
        data={
            "outline": "主角从凡人成长为至强者..." * 10,
            "world_setting": "修仙世界...",
            "timeline": "开篇：少年觉醒..."
        },
        quality_score=85
    )
    assert agent.validate(valid_output) is True

    # Invalid output - missing field
    invalid_output = AgentOutput(
        success=True,
        data={"outline": "test"},
        quality_score=85
    )
    assert agent.validate(invalid_output) is False

    # Invalid output - low quality
    low_quality = AgentOutput(
        success=True,
        data={
            "outline": "test",
            "world_setting": "test",
            "timeline": "test"
        },
        quality_score=50
    )
    assert agent.validate(low_quality) is False


@pytest.mark.asyncio
async def test_outline_agent_fallback():
    """Test OutlineAgent fallback strategy"""
    agent = OutlineAgent()

    assert agent.get_fallback_strategy() == "simplify"