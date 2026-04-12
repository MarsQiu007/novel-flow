"""Tests for run_agent module"""

import pytest

from agents.base_agent import AgentOutput
from agents.run_agent import execute_agent


@pytest.mark.asyncio
async def test_execute_agent_outputs_token_usage_from_agent_result(monkeypatch):
    """Test execute_agent forwards token usage into backend JSON output"""

    class FakeAgent:
        def set_model_config(self, config):
            self.model_config = config

        def set_stream_callback(self, callback):
            self.stream_callback = callback

        def set_runtime_context(self, **kwargs):
            self.runtime_context = kwargs

        def build_execution_metadata(self):
            return {}

        async def execute(self, input_data):
            return AgentOutput(
                success=True,
                data={"chapter_text": "内容"},
                quality_score=90,
                token_usage=456,
            )

    monkeypatch.setattr("agents.run_agent.get_agent", lambda agent_type: FakeAgent())

    result = await execute_agent({"agentType": "ContentGenerationAgent"})

    assert result["success"] is True
    assert result["tokenUsage"] == 456
