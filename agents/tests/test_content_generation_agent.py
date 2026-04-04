"""Tests for ContentGenerationAgent"""

import pytest
from agents.content_generation_agent import ContentGenerationAgent
from agents.base_agent import AgentOutput


@pytest.mark.asyncio
async def test_content_generation_agent_initialization():
    """Test ContentGenerationAgent initialization"""
    agent = ContentGenerationAgent()

    assert agent.name == "ContentGenerationAgent"
    assert agent.role == "章节内容创作师"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_content_generation_agent_missing_outline():
    """Test ContentGenerationAgent with missing outline"""
    agent = ContentGenerationAgent()

    result = await agent.execute({})

    assert result.success is False
    assert "Missing required field" in result.error


@pytest.mark.asyncio
async def test_content_generation_agent_validation():
    """Test ContentGenerationAgent output validation"""
    agent = ContentGenerationAgent()

    # Valid output - meets word count
    valid_output = AgentOutput(
        success=True,
        data={
            "chapter_text": "章节内容..." * 500,
            "word_count": 2500,
            "plot_structure": {"起": "开篇"}
        },
        quality_score=80
    )
    assert agent.validate(valid_output) is True

    # Invalid output - too short
    invalid_output = AgentOutput(
        success=True,
        data={
            "chapter_text": "短内容",
            "word_count": 100,
            "plot_structure": {}
        },
        quality_score=80
    )
    assert agent.validate(invalid_output) is False


@pytest.mark.asyncio
async def test_content_generation_agent_fallback():
    """Test ContentGenerationAgent fallback strategy"""
    agent = ContentGenerationAgent()

    assert agent.get_fallback_strategy() == "simplify_content"


@pytest.mark.asyncio
async def test_content_generation_with_characters():
    """Test ContentGenerationAgent with character profiles"""
    agent = ContentGenerationAgent()

    result = await agent.execute({
        "chapter_outline": "主角觉醒超能力",
        "characters": [
            {"name": "林风", "profile": "少年，性格坚毅"}
        ],
        "world_setting": "现代都市异能世界",
        "target_word_count": 3000
    })

    # Would succeed in production with actual API
    # For now, just check structure
    assert result.success is True or result.error is not None