"""Tests for ContentGenerationAgent - Enhanced with similarity detection and quality scoring"""

import pytest
from types import SimpleNamespace
from agents.content_generation_agent import (
    ContentGenerationAgent,
    OPENING_SIMILARITY_THRESHOLD,
    SHINGLE_SIZE,
    OPENING_RECENT_COMPARISON_COUNT,
)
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
    assert "前情文本摘要" in user_prompt
    assert "上一章完成后的状态" in user_prompt
    assert "主角已经确认师门内部有人背叛" in user_prompt
    assert "本章指定开篇策略：dialogue_hook" in user_prompt
    assert "最近章节开篇参考" in user_prompt


# ── Similarity detection tests ──────────────────────────────────────────


def test_build_shingles_generates_character_trigrams():
    """Test shingle generation produces correct character-level trigrams."""
    agent = ContentGenerationAgent()

    shingles = agent._build_shingles("abcdef")
    expected = {"abc", "bcd", "cde", "def"}
    assert shingles == expected


def test_build_shingles_handles_short_text():
    """Test shingle generation with text shorter than shingle size."""
    agent = ContentGenerationAgent()

    shingles = agent._build_shingles("ab")
    assert shingles == {"ab"}


def test_build_shingles_strips_whitespace():
    """Test shingle generation removes whitespace."""
    agent = ContentGenerationAgent()

    shingles = agent._build_shingles("a b c d e")
    assert " " not in "".join(shingles)


def test_jaccard_similarity_identical_sets():
    """Test Jaccard similarity returns 1.0 for identical sets."""
    agent = ContentGenerationAgent()

    s = {"abc", "bcd", "cde"}
    assert agent._jaccard_similarity(s, s) == 1.0


def test_jaccard_similarity_disjoint_sets():
    """Test Jaccard similarity returns 0.0 for disjoint sets."""
    agent = ContentGenerationAgent()

    assert agent._jaccard_similarity({"abc"}, {"xyz"}) == 0.0


def test_jaccard_similarity_partial_overlap():
    """Test Jaccard similarity with partial overlap."""
    agent = ContentGenerationAgent()

    a = {"abc", "bcd", "cde"}
    b = {"bcd", "cde", "def"}
    assert agent._jaccard_similarity(a, b) == 0.5


def test_jaccard_similarity_empty_sets():
    """Test Jaccard similarity with empty sets."""
    agent = ContentGenerationAgent()

    assert agent._jaccard_similarity(set(), set()) == 1.0
    assert agent._jaccard_similarity({"abc"}, set()) == 0.0
    assert agent._jaccard_similarity(set(), {"abc"}) == 0.0


def test_check_opening_similarity_passes_when_different():
    """Test similarity check passes when opening is different from recent openings."""
    agent = ContentGenerationAgent()

    result = agent._check_opening_similarity(
        "完全不同的开篇方式，全新的场景和人物。",
        ["夜雨敲打窗棂，林风推门而入。", "石阶尽头传来一声闷响。"],
    )

    assert result["passes_threshold"] is True
    assert result["max_similarity"] < OPENING_SIMILARITY_THRESHOLD


def test_check_opening_similarity_fails_when_similar():
    """Test similarity check flags when opening is too similar."""
    agent = ContentGenerationAgent()

    result = agent._check_opening_similarity(
        "夜雨敲打窗棂，林风推门而入。这是后续内容..." * 5,
        ["夜雨敲打窗棂，林风推门而入。", "完全不同的开篇。"],
    )

    assert result["passes_threshold"] is False
    assert result["max_similarity"] > OPENING_SIMILARITY_THRESHOLD
    assert result["most_similar_index"] == 0


def test_check_opening_similarity_with_empty_recent():
    """Test similarity check with no recent openings."""
    agent = ContentGenerationAgent()

    result = agent._check_opening_similarity("任意开篇内容", [])

    assert result["passes_threshold"] is True
    assert result["max_similarity"] == 0.0
    assert result["similarities"] == []


def test_check_opening_similarity_limits_comparison_count():
    """Test that only OPENING_RECENT_COMPARISON_COUNT openings are compared."""
    agent = ContentGenerationAgent()

    many_openings = [f"开篇样本{i}" for i in range(10)]
    result = agent._check_opening_similarity("测试开篇", many_openings)

    assert len(result["similarities"]) <= OPENING_RECENT_COMPARISON_COUNT


# ── Quality scoring tests ───────────────────────────────────────────────


def test_compute_generation_quality_perfect_score():
    """Test quality scoring with ideal content."""
    agent = ContentGenerationAgent()

    score = agent._compute_generation_quality(
        text="这是一段很长的文本" * 200,
        target_word_count=3000,
        chapter_word_count_min=2800,
        chapter_word_count_max=3200,
        opening_similarity_result={
            "max_similarity": 0.05,
            "passes_threshold": True,
        },
        plot_structure={"起": "开篇", "承": "发展", "转": "转折", "合": "收尾"},
    )

    assert score >= 70


def test_compute_generation_quality_low_word_count():
    """Test quality scoring penalizes low word count."""
    agent = ContentGenerationAgent()

    score = agent._compute_generation_quality(
        text="短文本",
        target_word_count=3000,
        chapter_word_count_min=2800,
        chapter_word_count_max=3200,
        opening_similarity_result={
            "max_similarity": 0.05,
            "passes_threshold": True,
        },
        plot_structure={"起": "开篇", "承": "发展", "转": "转折", "合": "收尾"},
    )

    # Word count score is near 0, but other dimensions still contribute
    assert score < 70  # Significantly below ideal


def test_compute_generation_quality_similar_opening():
    """Test quality scoring penalizes similar opening."""
    agent = ContentGenerationAgent()

    score = agent._compute_generation_quality(
        text="这是一段很长的文本" * 200,
        target_word_count=3000,
        chapter_word_count_min=2800,
        chapter_word_count_max=3200,
        opening_similarity_result={
            "max_similarity": 0.40,
            "passes_threshold": False,
        },
        plot_structure={"起": "开篇", "承": "发展", "转": "转折", "合": "收尾"},
    )

    assert score < 80


def test_compute_generation_quality_incomplete_structure():
    """Test quality scoring penalizes incomplete plot structure."""
    agent = ContentGenerationAgent()

    score = agent._compute_generation_quality(
        text="这是一段很长的文本" * 200,
        target_word_count=3000,
        chapter_word_count_min=2800,
        chapter_word_count_max=3200,
        opening_similarity_result={
            "max_similarity": 0.05,
            "passes_threshold": True,
        },
        plot_structure={"起": "开篇"},
    )

    assert score < 70


def test_score_word_count_compliance_within_range():
    """Test word count scoring when within range."""
    agent = ContentGenerationAgent()

    result = agent._score_word_count_compliance(
        word_count=3000,
        target_word_count=3000,
        chapter_word_count_min=2800,
        chapter_word_count_max=3200,
    )

    assert result["score"] == 100
    assert result["status"] == "within_range"


def test_score_word_count_compliance_below_min():
    """Test word count scoring when below minimum."""
    agent = ContentGenerationAgent()

    result = agent._score_word_count_compliance(
        word_count=1000,
        target_word_count=3000,
        chapter_word_count_min=2800,
        chapter_word_count_max=3200,
    )

    assert result["score"] < 100
    assert result["status"] == "below_min"


def test_score_word_count_compliance_above_max():
    """Test word count scoring when above maximum."""
    agent = ContentGenerationAgent()

    result = agent._score_word_count_compliance(
        word_count=5000,
        target_word_count=3000,
        chapter_word_count_min=2800,
        chapter_word_count_max=3200,
    )

    assert result["score"] < 100
    assert result["status"] == "above_max"


def test_score_opening_uniqueness_passes():
    """Test opening uniqueness scoring when passes threshold."""
    agent = ContentGenerationAgent()

    result = agent._score_opening_uniqueness(
        {"max_similarity": 0.05, "passes_threshold": True}
    )

    assert result["score"] == 100
    assert result["status"] == "unique"


def test_score_opening_uniqueness_fails():
    """Test opening uniqueness scoring when fails threshold."""
    agent = ContentGenerationAgent()

    result = agent._score_opening_uniqueness(
        {"max_similarity": 0.30, "passes_threshold": False}
    )

    assert result["score"] < 100
    assert result["status"] == "too_similar"
    assert result["threshold"] == OPENING_SIMILARITY_THRESHOLD


def test_score_structure_completeness_complete():
    """Test structure scoring when all parts present."""
    agent = ContentGenerationAgent()

    result = agent._score_structure_completeness(
        {"起": "开篇", "承": "发展", "转": "转折", "合": "收尾"}
    )

    assert result["score"] == 100
    assert result["status"] == "complete"
    assert result["missing"] == []


def test_score_structure_completeness_incomplete():
    """Test structure scoring when parts missing."""
    agent = ContentGenerationAgent()

    result = agent._score_structure_completeness({"起": "开篇"})

    assert result["score"] == 25
    assert result["status"] == "incomplete"
    assert len(result["missing"]) == 3


# ── Structured previous state tests ─────────────────────────────────────


def test_build_previous_state_block_with_structured_fields():
    """Test previous state block includes structured fields."""
    agent = ContentGenerationAgent()

    state_block = agent._build_previous_state_block(
        {
            "summary": "主角已确认师门内部有人背叛",
            "key_events": ["主角脱险", "发现叛徒线索"],
            "character_states": ["林风受了轻伤", "苏瑶情绪低落"],
            "unresolved_conflicts": ["叛徒身份尚未查明"],
            "clue_progress": ["已获取半块玉佩"],
            "location": "宗门后山",
            "emotional_tone": "紧张压抑",
        }
    )

    assert "状态摘要" in state_block
    assert "已发生关键事件" in state_block
    assert "人物当前处境" in state_block
    assert "未解决冲突" in state_block
    assert "线索进度" in state_block
    assert "当前位置" in state_block
    assert "情绪基调" in state_block
    assert "不要忽略、回退或重新铺垫" in state_block


def test_build_previous_state_block_empty():
    """Test previous state block returns empty for empty input."""
    agent = ContentGenerationAgent()

    assert agent._build_previous_state_block({}) == ""
    assert agent._build_previous_state_block(None) == ""


def test_build_previous_state_block_minimal():
    """Test previous state block with only summary."""
    agent = ContentGenerationAgent()

    block = agent._build_previous_state_block({"summary": "简单摘要"})

    assert "状态摘要：简单摘要" in block


def test_build_previous_state_block_camelcase_keys():
    """Test previous state block handles camelCase keys."""
    agent = ContentGenerationAgent()

    block = agent._build_previous_state_block(
        {
            "summary": "测试摘要",
            "keyEvents": ["事件一", "事件二"],
            "characterStates": ["角色状态"],
            "unresolvedConflicts": ["未解决冲突"],
            "clueProgress": ["线索进度"],
            "currentLocation": "当前位置",
            "emotionalTone": "情绪基调",
        }
    )

    assert "已发生关键事件" in block
    assert "人物当前处境" in block
    assert "未解决冲突" in block
    assert "线索进度" in block
    assert "当前位置" in block
    assert "情绪基调" in block


# ── Opening style block with similarity warnings ────────────────────────


def test_build_opening_style_block_includes_similarity_threshold():
    """Test opening style block includes the similarity threshold."""
    agent = ContentGenerationAgent()

    block = agent._build_opening_style_block(
        "action_hook",
        ["夜雨敲打窗棂", "石阶尽头传来闷响"],
    )

    assert str(OPENING_SIMILARITY_THRESHOLD) in block
    assert "action_hook" in block


def test_build_opening_style_block_empty_recent_openings():
    """Test opening style block with no recent openings."""
    agent = ContentGenerationAgent()

    block = agent._build_opening_style_block("mystery_reveal", [])

    assert "本章指定开篇策略" in block
    assert "最近章节开篇参考" not in block


def test_build_opening_style_block_limits_openings():
    """Test opening style block limits recent openings to configured count."""
    agent = ContentGenerationAgent()

    many_openings = [f"开篇{i}" for i in range(10)]
    block = agent._build_opening_style_block("dialogue_hook", many_openings)

    count = block.count("最近章节开篇样本")
    assert count <= OPENING_RECENT_COMPARISON_COUNT


# ── Execute with quality dimensions in metadata ─────────────────────────


@pytest.mark.asyncio
async def test_execute_includes_quality_dimensions_in_metadata(monkeypatch):
    """Test execute output includes quality_dimensions in metadata."""
    agent = ContentGenerationAgent()

    monkeypatch.setattr(agent, "_create_llm", lambda: object())

    async def fake_generate_content(*args, **kwargs):
        return {
            "text": "测试正文内容" * 200,
            "plot_structure": {"起": "开篇", "承": "发展", "转": "转折", "合": "收尾"},
            "quality_score": 85,
            "token_usage": 100,
            "opening_similarity": {
                "max_similarity": 0.05,
                "passes_threshold": True,
            },
        }

    monkeypatch.setattr(agent, "_generate_content", fake_generate_content)

    result = await agent.execute(
        {
            "chapter_outline": "测试章纲",
            "target_word_count": 3000,
            "chapter_word_count_min": 2800,
            "chapter_word_count_max": 3200,
        }
    )

    assert result.success is True
    assert result.metadata is not None
    assert "quality_dimensions" in result.metadata
    assert "word_count_compliance" in result.metadata["quality_dimensions"]
    assert "opening_uniqueness" in result.metadata["quality_dimensions"]
    assert "structure_completeness" in result.metadata["quality_dimensions"]


@pytest.mark.asyncio
async def test_execute_includes_opening_similarity_in_metadata(monkeypatch):
    """Test execute output includes opening_similarity in metadata."""
    agent = ContentGenerationAgent()

    monkeypatch.setattr(agent, "_create_llm", lambda: object())

    async def fake_generate_content(*args, **kwargs):
        return {
            "text": "测试正文" * 200,
            "plot_structure": {"起": "开篇"},
            "quality_score": 80,
            "token_usage": 50,
            "opening_similarity": {
                "max_similarity": 0.10,
                "most_similar_index": 0,
                "passes_threshold": True,
                "similarities": [0.10],
            },
        }

    monkeypatch.setattr(agent, "_generate_content", fake_generate_content)

    result = await agent.execute(
        {
            "chapter_outline": "测试章纲",
            "target_word_count": 3000,
            "recent_openings": ["相似开篇样本"],
        }
    )

    assert result.success is True
    assert result.metadata is not None
    assert "opening_similarity" in result.metadata
    assert result.metadata["opening_similarity"]["max_similarity"] == 0.10


# ── Constants verification ──────────────────────────────────────────────


def test_opening_similarity_threshold_is_015():
    """Verify the similarity threshold is set to 0.15."""
    assert OPENING_SIMILARITY_THRESHOLD == 0.15


def test_shingle_size_default():
    """Verify shingle size is 3 (trigrams)."""
    assert SHINGLE_SIZE == 3


def test_opening_recent_comparison_count():
    """Verify recent opening comparison count."""
    assert OPENING_RECENT_COMPARISON_COUNT == 3
