"""Tests for BaseAgent"""

import pytest
from agents.base_agent import BaseAgent, AgentOutput


class DummyAgent(BaseAgent):
    """Test implementation of BaseAgent"""

    async def execute(self, input_data):
        return AgentOutput(success=True, data={"result": "test"}, quality_score=90)

    def validate(self, output):
        return output.success and output.quality_score >= 80

    def get_fallback_strategy(self):
        return "retry"


def test_base_agent_initialization():
    """Test BaseAgent initialization"""
    agent = DummyAgent(name="test_agent", role="test_role", goal="test_goal")

    assert agent.name == "test_agent"
    assert agent.role == "test_role"
    assert agent.goal == "test_goal"
    assert agent.model == "qwen-max"
    assert agent.max_iterations == 5


def test_iteration_tracking():
    """Test iteration tracking"""
    agent = DummyAgent(name="test", role="test", goal="test")

    assert agent.should_retry() is True

    for _ in range(5):
        agent.increment_iteration()

    assert agent.should_retry() is False

    agent.reset_iterations()
    assert agent.iteration_count == 0


@pytest.mark.asyncio
async def test_agent_output():
    """Test AgentOutput model"""
    output = AgentOutput(
        success=True, data={"key": "value"}, quality_score=85, token_usage=123
    )

    assert output.success is True
    assert output.data["key"] == "value"
    assert output.quality_score == 85
    assert output.token_usage == 123


def test_agent_output_token_usage_defaults_to_none():
    """Test AgentOutput token_usage remains backward compatible"""
    output = AgentOutput(success=True)

    assert output.token_usage is None
