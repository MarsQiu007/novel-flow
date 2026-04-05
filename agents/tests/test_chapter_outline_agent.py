"""Tests for ChapterOutlineAgent"""

import pytest
from agents.chapter_outline_agent import ChapterOutlineAgent


def test_chapter_outline_agent_initialization():
    """Test ChapterOutlineAgent initialization"""
    agent = ChapterOutlineAgent()

    assert agent.name == "ChapterOutlineAgent"
    assert agent.role == "章节规划师"
    assert agent.goal == "将每卷划分为章节，规划章节情节和关键事件"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_chapter_outline_agent_execute():
    """Test ChapterOutlineAgent execute method"""
    agent = ChapterOutlineAgent()

    input_data = {
        "volume_outline": {"volume_number": 1, "title": "第一卷"},
        "volume_number": 1,
        "word_count": 300000
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "chapter_count" in output.data
    assert "chapters" in output.data
    assert output.data["chapter_count"] == 20
    assert output.quality_score == 75


@pytest.mark.asyncio
async def test_chapter_outline_agent_execute_missing_volume_outline():
    """Test ChapterOutlineAgent execute with missing volume outline"""
    agent = ChapterOutlineAgent()

    input_data = {
        "volume_number": 1,
        "word_count": 300000
    }

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_chapter_outline_agent_validate():
    """Test ChapterOutlineAgent validate method"""
    agent = ChapterOutlineAgent()

    from agents.base_agent import AgentOutput
    test_output = AgentOutput(
        success=True,
        data={
            "chapter_count": 20,
            "chapters": [{"chapter_number": 1}]
        }
    )

    assert agent.validate(test_output) is True

    # Invalid output
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False


def test_chapter_outline_agent_fallback_strategy():
    """Test ChapterOutlineAgent fallback strategy"""
    agent = ChapterOutlineAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "simplify"