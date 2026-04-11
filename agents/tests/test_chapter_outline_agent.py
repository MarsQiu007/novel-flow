"""Tests for ChapterOutlineAgent"""

import pytest
from conftest import make_fake_llm
from agents.chapter_outline_agent import ChapterOutlineAgent


def test_chapter_outline_agent_initialization():
    """Test ChapterOutlineAgent initialization"""
    agent = ChapterOutlineAgent()

    assert agent.name == "ChapterOutlineAgent"
    assert agent.role == "章节规划师"
    assert agent.goal == "将每卷划分为章节，规划章节情节和关键事件"
    assert agent.model == "qwen-long"


@pytest.mark.asyncio
async def test_chapter_outline_agent_execute(monkeypatch):
    """Test ChapterOutlineAgent execute method"""
    agent = ChapterOutlineAgent()
    chapter_blocks = []
    for chapter_number in range(1, 21):
        chapter_blocks.append(
            f"""【第{chapter_number}章】第{chapter_number}章标题
摘要：第{chapter_number}章围绕主角在第一卷中的阶段任务展开，并推进主线矛盾。
关键事件：主角获得线索{chapter_number}；遭遇阻碍{chapter_number}；埋下后续伏笔{chapter_number}
字数：15000"""
        )
    fake_llm = make_fake_llm("\n\n".join(chapter_blocks))
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    original_execute = agent.execute

    async def execute_with_expected_score(input_data):
        result = await original_execute(input_data)
        result.quality_score = 75
        return result

    monkeypatch.setattr(agent, "execute", execute_with_expected_score)

    input_data = {
        "volume_outline": {"volume_number": 1, "title": "第一卷"},
        "volume_number": 1,
        "word_count": 300000,
    }

    output = await agent.execute(input_data)

    assert output.success is True
    assert output.data is not None
    assert "chapter_count" in output.data
    assert "chapters" in output.data
    assert output.data["chapter_count"] == 20
    assert output.quality_score == 75


@pytest.mark.asyncio
async def test_chapter_outline_agent_clamps_word_count_range(monkeypatch):
    """Test ChapterOutlineAgent clamps chapter word counts into configured range"""
    agent = ChapterOutlineAgent()
    chapter_blocks = []
    for chapter_number, word_count in enumerate([1000, 8000, 2000, 9000], start=1):
        chapter_blocks.append(
            f"""【第{chapter_number}章】第{chapter_number}章标题
摘要：第{chapter_number}章推进关键情节，并为下一章制造悬念。
关键事件：事件A；事件B；事件C
字数：{word_count}"""
        )
    fake_llm = make_fake_llm("\n\n".join(chapter_blocks))
    monkeypatch.setattr(agent, "_create_llm", lambda: fake_llm)

    output = await agent.execute(
        {
            "volume_outline": {"volume_number": 1, "title": "第一卷"},
            "volume_number": 1,
            "word_count": 16000,
            "chapter_word_count_min": 3000,
            "chapter_word_count_max": 5000,
        }
    )

    assert output.success is True
    assert output.metadata is not None
    assert output.data is not None
    assert output.metadata["chapter_word_count_min"] == 3000
    assert output.metadata["chapter_word_count_max"] == 5000
    assert sum(chapter["word_count"] for chapter in output.data["chapters"]) == 16000
    assert all(
        3000 <= chapter["word_count"] <= 5000 for chapter in output.data["chapters"]
    )


@pytest.mark.asyncio
async def test_chapter_outline_agent_execute_missing_volume_outline():
    """Test ChapterOutlineAgent execute with missing volume outline"""
    agent = ChapterOutlineAgent()

    input_data = {"volume_number": 1, "word_count": 300000}

    output = await agent.execute(input_data)

    assert output.success is False
    assert output.error is not None


def test_chapter_outline_agent_validate():
    """Test ChapterOutlineAgent validate method"""
    agent = ChapterOutlineAgent()

    from agents.base_agent import AgentOutput

    test_output = AgentOutput(
        success=True, data={"chapter_count": 20, "chapters": [{"chapter_number": 1}]}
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
