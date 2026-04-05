"""Tests for ReaderAgent"""

import pytest
from agents.reader_agent import ReaderAgent


def test_reader_agent_initialization():
    """Test ReaderAgent initialization"""
    agent = ReaderAgent()

    assert agent.name == "ReaderAgent"
    assert agent.role == "读者视角评估师"
    assert agent.goal == "从读者角度评估小说的可读性、吸引力和情感共鸣"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_reader_agent_execute():
    """Test ReaderAgent execute method"""
    agent = ReaderAgent()

    input_data = {
        "content": "小说内容",
        "genre": "玄幻",
        "target_audience": "成年读者",
        "evaluation_aspects": ["engagement", "readability"]
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "evaluation" in output.data
    assert "strengths" in output.data
    assert "weaknesses" in output.data
    assert "overall_score" in output.data
    assert output.quality_score == 80


@pytest.mark.asyncio
async def test_reader_agent_execute_missing_content():
    """Test ReaderAgent execute with missing content"""
    agent = ReaderAgent()

    input_data = {
        "genre": "玄幻"
    }

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_reader_agent_validate():
    """Test ReaderAgent validate method"""
    agent = ReaderAgent()

    from agents.base_agent import AgentOutput
    test_output = AgentOutput(
        success=True,
        data={
            "evaluation": {"engagement": 80},
            "overall_score": 80
        }
    )

    assert agent.validate(test_output) is True

    # Invalid output
    invalid_output = AgentOutput(success=True, data=None)
    assert agent.validate(invalid_output) is False


def test_reader_agent_fallback_strategy():
    """Test ReaderAgent fallback strategy"""
    agent = ReaderAgent()

    strategy = agent.get_fallback_strategy()

    assert strategy == "skip"