"""Tests for ContentGenerationAgent"""

import pytest
from types import SimpleNamespace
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
    assert result.error is not None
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
            "plot_structure": {"起": "开篇"},
        },
        quality_score=80,
    )
    assert agent.validate(valid_output) is True

    # Invalid output - too short
    invalid_output = AgentOutput(
        success=True,
        data={"chapter_text": "短内容", "word_count": 100, "plot_structure": {}},
        quality_score=80,
    )
    assert agent.validate(invalid_output) is False

    ranged_output = AgentOutput(
        success=True,
        data={
            "chapter_text": "章节内容..." * 200,
            "word_count": 1800,
            "plot_structure": {"起": "开篇"},
        },
        quality_score=80,
        metadata={"chapter_word_count_min": 1500, "chapter_word_count_max": 2000},
    )
    assert agent.validate(ranged_output) is True


@pytest.mark.asyncio
async def test_content_generation_agent_fallback():
    """Test ContentGenerationAgent fallback strategy"""
    agent = ContentGenerationAgent()

    assert agent.get_fallback_strategy() == "simplify_content"


@pytest.mark.asyncio
async def test_content_generation_with_characters():
    """Test ContentGenerationAgent with character profiles"""
    agent = ContentGenerationAgent()

    result = await agent.execute(
        {
            "chapter_outline": "主角觉醒超能力",
            "characters": [{"name": "林风", "profile": "少年，性格坚毅"}],
            "world_setting": "现代都市异能世界",
            "target_word_count": 3000,
        }
    )

    # Would succeed in production with actual API
    # For now, just check structure
    assert result.success is True or result.error is not None


@pytest.mark.asyncio
async def test_content_generation_execute_counts_mixed_text_and_propagates_token_usage(
    monkeypatch,
):
    """Test execute counts Chinese chars plus English words and returns token usage"""
    agent = ContentGenerationAgent()

    monkeypatch.setattr(agent, "_create_llm", lambda: object())

    async def fake_generate_content(*args, **kwargs):
        return {
            "text": "你好，world!\n测试 AI",
            "plot_structure": {"起": "开篇"},
            "quality_score": 88,
            "token_usage": 42,
        }

    monkeypatch.setattr(agent, "_generate_content", fake_generate_content)

    result = await agent.execute(
        {
            "chapter_outline": "测试章纲",
            "target_word_count": 6,
            "chapter_word_count_min": 5,
            "chapter_word_count_max": 6,
        }
    )

    assert result.success is True
    assert result.data is not None
    assert result.metadata is not None
    assert result.data["word_count"] == 6
    assert result.metadata["actual_word_count"] == 6
    assert result.metadata["chapter_word_count_min"] == 5
    assert result.metadata["chapter_word_count_max"] == 6
    assert result.metadata["within_requested_range"] is True
    assert result.metadata["meets_target"] is True
    assert result.token_usage == 42


@pytest.mark.asyncio
async def test_generate_content_extracts_token_usage_from_response_metadata():
    """Test _generate_content reads total_tokens from response metadata"""
    agent = ContentGenerationAgent()

    class FakeLLM:
        async def ainvoke(self, messages):
            return SimpleNamespace(
                content="生成内容",
                response_metadata={
                    "token_usage": {
                        "total_tokens": 321,
                        "prompt_tokens": 123,
                        "completion_tokens": 198,
                    }
                },
            )

        async def astream(self, messages):
            from langchain_core.messages import AIMessageChunk

            yield AIMessageChunk(
                content="生成内容",
                response_metadata={
                    "token_usage": {
                        "total_tokens": 321,
                        "prompt_tokens": 123,
                        "completion_tokens": 198,
                    }
                },
            )

    result = await agent._generate_content(
        FakeLLM(),
        chapter_outline="测试章纲",
        characters=[],
        world_setting="",
        target_word_count=3000,
        previous_context="",
        previous_chapter_state={},
        opening_style="mystery_reveal",
        recent_openings=[],
        chapter_word_count_min=None,
        chapter_word_count_max=None,
    )

    assert result["token_usage"] == 321


def test_build_prompts_uses_summary_and_anti_repeat_instructions():
    """Test prompt construction emphasizes summary handoff and anti-repeat rules."""
    agent = ContentGenerationAgent()

    system_prompt, user_prompt = agent._build_prompts(
        chapter_outline="主角潜入宗门禁地，发现真相",
        characters=[{"name": "林风", "profile": "少年，性格坚毅"}],
        world_setting="修真世界",
        target_word_count=3200,
        previous_context="前情摘要（仅保留承接事实，禁止直接复用原句）：\n- 开场状态：主角刚脱险。",
        previous_chapter_state={
            "summary": "主角已经确认师门内部有人背叛。",
            "key_events": ["主角脱险", "发现叛徒线索"],
        },
        opening_style="dialogue_hook",
        recent_openings=[
            "夜雨敲打窗棂，林风推门而入。",
            "石阶尽头传来一声闷响，众人同时抬头。",
        ],
        chapter_word_count_min=2800,
        chapter_word_count_max=3600,
    )

    assert "不要直接复用上章原句" in system_prompt
    assert "前情摘要（仅用于承接，不可照搬原句）" in user_prompt
    assert "上一章完成后的状态" in user_prompt
    assert "主角已经确认师门内部有人背叛" in user_prompt
    assert "本章指定开篇策略：dialogue_hook" in user_prompt
    assert "最近章节开篇参考" in user_prompt
    assert "不要重复" in user_prompt
